/* The bottom sheets of the two journeys, as in the design canvas:
   hiring: get prices, book, after a call, rate, a problem, cancel;
   working: send your price;
   both: your area, help, notifications, saved workers, and the chat's menus. */
import React, { useEffect, useState } from 'react';
import { Keyboard, Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { db } from '../data/db';
import { countryByIso, countryName } from '../data/countries';
import { supabase } from '../lib/supabase';
import { bump, useLive } from '../logic/live';
import { P, THREADS, cityLabel, dayText, fname, postById } from '../logic/core';
import { Place, gpsCity, searchCities, setCityManually } from '../logic/here';
import { NCAT_PREF } from '../logic/notify';
import { pickImage, pickDocument } from '../logic/media';
import { friendly } from '../logic/remote';
import {
  JobForm,
  REPORT_REASONS,
  acceptOffer,
  blockPerson,
  cancelBooking,
  bk,
  deleteChat,
  deleteMsg,
  muteChat,
  postJob,
  report,
  reportIssue,
  sendFile,
  sendHireRequest,
  sendLocation,
  sendOffer,
  sendPhoto,
  sendQuote,
  sendText,
  submitReview,
  toggleSave,
  trOther,
  updateJob,
} from '../logic/work';
import { WHENS, WHERES, Where, amount, areaLabel, hasArea, money, plural, titleOf, low, whenKey, whenText, whereFor, wheresOf } from './data';
import { myServices, priceFor, serviceFor, servicesOf } from './services';
import { WANT_OF, Want, agentLeft, agentRequest, agentStart } from './agent';
import { GIcon, GIconName } from './icons';
import { openChat } from './nav';
import { confirm, toast } from './notice';
import { Details, Hint, RadioRow, SwitchCard } from './parts';
import { withAccount } from './signin';
import { RED, STAR, ft, useG } from './theme';
import { tap } from './touch';
import { Big, Face, Ghost, Input, Label, Link, MenuRow, Pill, Round, SheetFoot, T, gsheet } from './ui';
import { said, tr } from '../logic/lang';
import { curOf, homeExample, keep, known, leastOf, myCountry, myCur, num, phoneMoney, sign, townExample, usual } from '../logic/money';

/** Close the sheet, then do something once it has slid away. */
const then = (f: () => void) => {
  gsheet.close();
  setTimeout(f, 240);
};
const H = ({ children }: { children: React.ReactNode }) => (
  <T s={24} w={8} lh={1.2} ls={-0.5}>
    {children}
  </T>
);
const Sub = ({ children, mb = 16 }: { children: React.ReactNode; mb?: number }) => (
  <T s={14} lh={1.5} c="muted" style={{ marginTop: 6, marginBottom: mb }}>
    {children}
  </T>
);
const Small = ({ children, mt = 16 }: { children: React.ReactNode; mt?: number }) => (
  <T s={13} w={7} c="muted" style={{ marginTop: mt, marginBottom: 8 }}>
    {children}
  </T>
);
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
/** A 40-high choice chip, as on the sheets of the design. */
function Opt({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID?: string }) {
  const t = useG();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => (tap(), onPress())} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: on ? RED : t.line, backgroundColor: on ? RED : t.card, justifyContent: 'center' }}>
      <T s={14} w={7} c={on ? '#ffffff' : t.text}>
        {tr(label)}
      </T>
    </Pressable>
  );
}

/** "What kind of job?": the services under a skill, as chips. None chosen = any work of the skill. */
function ServiceChips({ list, value, onChange, ids }: { list: string[]; value: string | null; onChange: (v: string | null) => void; ids: string }) {
  if (!list.length) return null;
  return (
    <Wrap>
      {list.map((name, i) => (
        <Opt key={name} testID={`${ids}-${i}`} label={name} on={value === name} onPress={() => onChange(value === name ? null : name)} />
      ))}
    </Wrap>
  );
}

/* ====================================================================== get prices from several workers */
export type RequestFor = {
  trade: string;
  need: string;
  /** the service under the skill, when the words said one */
  service?: string | null;
  /** change a request already sent */
  postId?: string;
  /** hand it to the getit agent: it asks, compares and comes back with the best offer */
  agent?: boolean;
  /** what the words said about when and how much ("today", "5000") */
  when?: Want | null;
  budget?: number | null;
  /** telling the agent again: whether it was booking the best offer by itself */
  auto?: boolean;
};
const WHEN_OF: Record<Want, string> = { now: 'As soon as possible', today: 'Today', tomorrow: 'Tomorrow', week: 'This week' };
/** "Get prices from plumbers near you": what, details, a photo, when and where. Sending needs an account. */
export function openRequest(o: RequestFor) {
  gsheet.show(() => <RequestSheet o={o} />);
}
function RequestSheet({ o }: { o: RequestFor }) {
  useLive();
  const t = useG();
  const old = o.postId ? postById(o.postId) : undefined;
  const [need, setNeed] = useState(old?.title || o.need);
  const [details, setDetails] = useState(old?.text || '');
  const [photo, setPhoto] = useState<string | null>(old?.photos?.[0] || null);
  const [when, setWhen] = useState(o.when ? WHEN_OF[o.when] : old ? WHENS.find(([k]) => whenKey(old.when) === k || old.when === k)?.[0] || '' : 'As soon as possible');
  const [budget, setBudget] = useState(o.budget ? String(o.budget) : '');
  const [auto, setAuto] = useState(!!o.auto);
  const cap = +budget.replace(/[^\d]/g, '') || 0;
  const cur = old ? curOf(old) : myCur();
  const least = leastOf(cur);
  const [where, setWhere] = useState<Where>((old?.type as Where) && WHERES.some(([k]) => k === old?.type) ? (old!.type as Where) : whereFor(o.trade));
  const [busy, setBusy] = useState(false);
  // the service under the skill: read from the words, changed with a tap; none = any work of the skill
  const [service, setService] = useState<string | null>(old ? old.service || null : o.service ?? serviceFor(o.trade, o.need));
  const many = plural(o.trade);
  const place = hasArea() ? areaLabel() : '';
  const ok = need.trim().length >= 3 && (where === 'online' || !!place) && (!o.agent || !budget.trim() || cap >= least);
  const form = (): JobForm => ({
    title: titleOf(need),
    text: details.trim(),
    cat: o.trade,
    budget: '',
    neg: false,
    type: where,
    openings: 1,
    when: when || 'Flexible',
    time: '',
    area: where === 'online' ? 'Online' : place,
    urgent: when === 'As soon as possible',
    photos: photo ? [photo] : [],
    service,
    at: where === 'online' ? null : undefined,
  });
  const send = () => {
    if (!ok || busy) return;
    Keyboard.dismiss();
    const brief = { budget: cap || null, want: WANT_OF[when] || ('week' as Want), auto: auto && cap > 0 };
    if (old) {
      updateJob(old.id, form(), !when);
      // told again (a new budget, a new time): the agent looks at the offers afresh
      if (o.agent)
        void agentStart(old.id, brief).then((r) => {
          if (r === 'pro') openAgentPro();
          else if (typeof r === 'string') toast(r);
          else bump();
        });
      return gsheet.close();
    }
    if (o.agent) {
      const f = form();
      gsheet.close();
      return void setTimeout(
        () =>
          withAccount(tr('let getit handle it'), async () => {
            // (someone who just signed in may have used their free tries on this account)
            const left = await agentLeft();
            if (left && !left.pro && left.used >= left.free) return openAgentPro();
            // the agent's screen opens at once and waits there while the request is sent
            router.push(`/agent/${agentRequest(f, brief)}` as any);
          }),
        240,
      );
    }
    setBusy(true);
    gsheet.close();
    setTimeout(
      () =>
        withAccount(tr('get prices'), () => {
          const job = postJob(form());
          router.push(`/asked/${job.id}` as any);
        }),
      240,
    );
  };
  return (
    <View>
      <H>{old ? tr('Change your request') : o.agent ? tr('Let getit find your {trade}', { trade: o.trade.toLowerCase() }) : tr('Get prices from {many}', { many })}</H>
      <Sub>{old ? tr('Workers who already have it see the new details.') : o.agent ? tr('getit asks the best-fitting ones a few at a time, checks each price against your budget, and comes back with the best offer. You can take over at any moment.') : tr('getit asks the closest ones first, then more if needed, and keeps you posted. You choose who to book.')}</Sub>
      <Label>{tr('What you need')}</Label>
      <Input testID="req-need" value={need} onChangeText={setNeed} maxLength={60} style={ft(16, 7, t.text)} />
      <View style={{ height: 14 }} />
      <Label>{tr('Details (optional)')}</Label>
      <Input testID="req-details" value={details} onChangeText={setDetails} placeholder={tr('For example: water drips under the sink')} maxLength={300} style={ft(15, 5, t.text)} />
      <Pressable
        testID="req-photo"
        accessibilityRole="button"
        onPress={async () => {
          tap();
          if (photo) return setPhoto(null);
          const p = await pickImage();
          if (p) setPhoto(p);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: photo ? RED : t.line }}
      >
        {photo ? (
          <Image source={{ uri: photo.replace(/^uri:/, '') }} style={{ width: 40, height: 40, borderRadius: 12 }} contentFit="cover" />
        ) : (
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.tabOn, alignItems: 'center', justifyContent: 'center' }}>
            <GIcon name="camera" size={20} color={t.accent} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <T s={15} w={8}>
            {photo ? tr('Photo added · tap to remove') : tr('Add a photo')}
          </T>
          <T s={13} c="muted">{tr('A photo helps workers give the right price')}</T>
        </View>
      </Pressable>
      {servicesOf(o.trade).length ? (
        <>
          <Small>{tr('What kind of job? (optional)')}</Small>
          <ServiceChips ids="req-svc" list={servicesOf(o.trade)} value={service} onChange={setService} />
          <T s={13} lh={1.45} c="muted" style={{ marginTop: 8 }}>
            {service ? tr('{x} who do {service} are asked first.', { x: many.charAt(0).toUpperCase() + many.slice(1), service: service.toLowerCase() }) : tr('Not sure? Leave it: any {trade} can answer.', { trade: o.trade.toLowerCase() })}
          </T>
        </>
      ) : null}
      <Small>{tr('When?')}</Small>
      <Wrap>
        {WHENS.map(([k]) => (
          <Opt key={k} testID={`req-when-${k}`} label={k} on={when === k} onPress={() => setWhen(k)} />
        ))}
      </Wrap>
      {when ? (
        <T s={13} lh={1.45} c="muted" style={{ marginTop: 8 }}>
          {tr(WHENS.find(([k]) => k === when)?.[1] || '')}
        </T>
      ) : null}
      {o.agent ? (
        <>
          <Small>{tr('Your budget (optional)')}</Small>
          <Input testID="req-budget" value={budget} onChangeText={(v) => setBudget(v.replace(/[^\d]/g, '').slice(0, 9))} placeholder={tr('For example: {price}', { price: money(usual(cur).base, cur) })} keyboardType="number-pad" style={ft(16, 7, t.text)} />
          <T s={13} lh={1.45} c="muted" style={{ marginTop: 8 }}>
            {budget.trim() && cap < least
              ? tr('That looks too low to be a budget.')
              : cap
                ? tr('Workers don’t see your budget. If an offer is higher, getit asks once if they can match it.')
                : tr('With no budget, getit picks on who can come in time, their record for this kind of job, then price. It always asks you before booking.')}
          </T>
          {cap >= least ? <SwitchCard testID="req-auto" title={tr('Book the best offer for me')} sub={tr('Only if it is within budget and on time. Otherwise you decide.')} on={auto} onChange={setAuto} style={{ marginTop: 12 }} /> : null}
        </>
      ) : null}
      <Small>{tr('Where should it happen?')}</Small>
      <Wrap>
        {WHERES.map(([k, label]) => (
          <Opt key={k} testID={`req-where-${k}`} label={label} on={where === k} onPress={() => setWhere(k)} />
        ))}
      </Wrap>
      {where !== 'online' && !place ? (
        <Pressable testID="req-area" accessibilityRole="button" onPress={() => openArea(() => openRequest({ ...o, need, service }))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: t.tabOn }}>
          <GIcon name="pin" size={18} color={t.accent} />
          <T s={14} w={7} style={{ flex: 1 }}>{tr('Choose your area first, so we ask people near you')}</T>
          <GIcon name="chev" size={16} color={t.accent} />
        </Pressable>
      ) : (
        <Hint icon="pin" style={{ marginTop: 14 }}>
          {where === 'online' ? tr('You work together by chat and calls on getit. Agree the price before any work starts.') : tr('Workers only see “{place}” until you book one of them. You give the exact place by chat or call.', { place })}
        </Hint>
      )}
      <SheetFoot>
        {/* no area yet: the button says so and opens the area picker (the reason may be out of sight) */}
        {where !== 'online' && !place ? (
          <Big testID="req-send" title={tr('Choose your area to continue')} quiet={need.trim().length < 3} onPress={() => need.trim().length >= 3 && openArea(() => openRequest({ ...o, need, service }))} />
        ) : (
          <Big testID="req-send" title={old ? tr('Save changes') : o.agent ? tr('Start') : tr('Ask {many} near you', { many })} loading={busy} quiet={!ok} onPress={send} />
        )}
      </SheetFoot>
    </View>
  );
}

/* ====================================================================== the agent: free tries used */
/** "You've used your 3 free tries": Pro isn't sold in the app yet, so asking for it goes to the team. */
export function openAgentPro() {
  gsheet.show(() => <AgentProSheet />);
}
function AgentProSheet() {
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.from('feedback').insert({ topic: 'account', body: tr('I’d like getit Pro, to keep using the agent that finds and compares offers for me.'), app_version: `${process.env.EXPO_PUBLIC_BUILD || 'dev'}` });
    setBusy(false);
    if (error) return toast(friendly(error));
    gsheet.close();
    toast(tr('Sent. We answer in your Inbox, under Updates'));
  };
  return (
    <View>
      <H>{tr('You’ve used your 3 free tries')}</H>
      <Sub mb={12}>{tr('The agent that asks, compares and comes back with the best offer is part of getit Pro.')}</Sub>
      <Hint icon="shield">{tr('Pro can’t be bought in the app yet. Tell us you want it and a person at getit answers you. Asking for prices yourself stays free, as always.')}</Hint>
      <Big testID="pro-ask" title={tr('Tell getit I want Pro')} loading={busy} onPress={ask} style={{ marginTop: 18 }} />
      <Link testID="pro-later" title={tr('Not now')} color="text" onPress={() => gsheet.close()} style={{ alignSelf: 'center', marginTop: 4 }} />
    </View>
  );
}

/* ====================================================================== book someone */
export type BookFor = {
  worker: string;
  /** what the job is */
  need: string;
  /** the service the job is for, when known */
  service?: string | null;
  /** booking an offer they sent on my request: the request and the offer's place in its list */
  postId?: string;
  offer?: number;
};
/** "Book Emmanuel?": what, when and the price, then one button. An offer is booked at once;
    someone you agreed with by call or chat gets the booking to accept. */
export function openBook(o: BookFor) {
  withAccount(tr('book {name}', { name: fname(P(o.worker).name) }), () => gsheet.show(() => <BookSheet o={o} />));
}
function BookSheet({ o }: { o: BookFor }) {
  const t = useG();
  const p = P(o.worker);
  const f = fname(p.name);
  const po = o.postId ? postById(o.postId) : undefined;
  const off = po && o.offer != null ? po.offerList?.[o.offer] : undefined;
  const [need, setNeed] = useState(po?.title || o.need || '');
  const [when, setWhen] = useState('Today');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  // someone with several services: which one this job is for (their rating is kept per service)
  const theirs = p.services || [];
  const [service, setService] = useState<string | null>(o.service && theirs.includes(o.service) ? o.service : theirs.length === 1 ? theirs[0] : theirs.find((x) => x === serviceFor(p.role, o.need || '')) || null);
  // how the work is done, when this worker does it in more than one way
  const ways = wheresOf(o.worker, p.role);
  const [where, setWhere] = useState<Where>(ways[0]);
  const book = () => {
    if (busy) return;
    if (off && po) {
      setBusy(true);
      acceptOffer(po.id, o.offer!);
      // the job opens as soon as the booking is back from the server
      let n = 0;
      const wait = setInterval(() => {
        // this request's booking (not an older one with the same worker)
        const b = db.BOOKINGS.find((x) => x.worker === o.worker && x.client === 'me' && x.state === 'booked' && (!x.post || x.post === po.id));
        if (b || ++n > 24) {
          clearInterval(wait);
          gsheet.close();
          setTimeout(() => (b ? router.replace(`/track/${b.id}` as any) : router.replace('/jobs' as any)), 240);
        }
      }, 250);
      return;
    }
    if (need.trim().length < 3) return toast(tr('Say what the job is, in a few words'));
    Keyboard.dismiss();
    sendHireRequest(o.worker, titleOf(need), price ? keep(+price, myCur()) : 'Agreed by call', when, service, where);
    then(() => openChat(o.worker));
  };
  return (
    <View>
      <H>{tr('Book {f}?', { f })}</H>
      {off ? (
        <Details sheet style={{ marginTop: 14 }} rows={[[tr('What'), po?.title], ...(po?.service ? ([[tr('Service'), tr(po.service)]] as [string, string][]) : []), [tr('When'), whenText(off.when)], [tr('Price'), money(off.price)]]} />
      ) : (
        <>
          <Sub>{tr('{f} gets the booking and accepts it. Then you can follow the job, chat and rate it.', { f })}</Sub>
          <Label>{tr('What')}</Label>
          <Input testID="book-need" value={need} onChangeText={setNeed} placeholder={tr('For example: fix a leaking sink')} maxLength={60} />
          {theirs.length > 1 ? (
            <>
              <Small>{tr('Which of {f}’s services is it?', { f })}</Small>
              <ServiceChips ids="book-svc" list={theirs} value={service} onChange={setService} />
              <T s={13} lh={1.45} c="muted" style={{ marginTop: 8 }}>{tr('Your rating afterwards counts for this service.')}</T>
            </>
          ) : null}
          <Small>{tr('When')}</Small>
          <Wrap>
            {['Today', 'Tomorrow', 'This week'].map((k) => (
              <Opt key={k} testID={`book-when-${k}`} label={k} on={when === k} onPress={() => setWhen(k)} />
            ))}
          </Wrap>
          {ways.length > 1 ? (
            <>
              <Small>{tr('Where should it happen?')}</Small>
              <Wrap>
                {ways.map((k) => (
                  <Opt key={k} testID={`book-where-${k}`} label={WHERES.find(([x]) => x === k)![1]} on={where === k} onPress={() => setWhere(k)} />
                ))}
              </Wrap>
            </>
          ) : null}
          <Small>{tr('The price you agreed (optional)')}</Small>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Input testID="book-price" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d]/g, ''))} placeholder="0" keyboardType="number-pad" maxLength={8} style={{ flex: 1 }} />
            <T s={14} w={7} c="muted">{sign(myCur())}</T>
          </View>
        </>
      )}
      <Hint icon="wallet" style={{ marginTop: 14 }}>{phoneMoney() ? tr('You pay {f} directly when the job is done, in cash or by Mobile Money. getit takes nothing.', { f }) : tr('You pay {f} directly when the job is done, in cash or by bank transfer. getit takes nothing.', { f })}</Hint>
      <Big testID="book-ok" title={tr('Book {f}', { f })} loading={busy} onPress={book} style={{ marginTop: 18 }} />
      <Link testID="book-no" title={tr('Not yet')} color="text" h={48} style={{ marginTop: 6 }} onPress={() => gsheet.close()} />
    </View>
  );
}

/** After a call ends: "How did the call go?" If they agreed, booking is one tap away. */
export function openAfterCall(worker: string, need = '') {
  const p = P(worker);
  if (!p?.name) return;
  const f = fname(p.name);
  gsheet.show(() => (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Face name={p.name} photo={p.photo} size={52} />
        <T s={22} w={8} lh={1.25} ls={-0.4} style={{ flex: 1 }}>{tr('How did the call with {f} go?', { f })}</T>
      </View>
      <T s={14} lh={1.5} c="muted" style={{ marginTop: 10, marginBottom: 18 }}>{tr('If you agreed on the job, book it here. You can follow it, chat and rate it afterwards.')}</T>
      <Big testID="aftercall-book" title={tr('We agreed · book {f}', { f })} onPress={() => then(() => openBook({ worker, need }))} />
      <Ghost testID="aftercall-no" title={tr('Not this time')} style={{ marginTop: 10 }} onPress={() => gsheet.close()} />
    </View>
  ));
}

/* ====================================================================== when the job is over */
const TAGS_WORKER = ['On time', 'Great quality', 'Friendly', 'Fair price', 'Clean work', 'Good communication'];
const TAGS_CLIENT = ['Clear instructions', 'Paid on time', 'Friendly', 'Easy to reach', 'Respectful'];
const WORDS = ['Tap a star', 'Bad', 'Not good', 'Okay', 'Good', 'Excellent'];
/** Rate the other person of a finished job. `after` runs once it is sent (the thank-you screen). */
export function openRate(bookingId: string, after?: (stars: number) => void) {
  gsheet.show(() => <RateSheet id={bookingId} after={after} />);
}
function RateSheet({ id, after }: { id: string; after?: (stars: number) => void }) {
  const t = useG();
  const b = bk(id);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  // a job that named no service, with a worker who lists some: the client can say which one it was
  const [svc, setSvc] = useState<string | null>(null);
  if (!b) return <H>{tr('This job is no longer here')}</H>;
  const other = trOther(b);
  const p = P(other);
  const f = fname(p.name);
  const iWork = b.worker === 'me';
  const theirs = !iWork && !b.service ? p.services || [] : [];
  return (
    <View>
      <View style={{ alignItems: 'center' }}>
        <Face name={p.name} photo={p.photo} size={64} />
        <T s={24} w={8} ls={-0.5} center style={{ marginTop: 12 }}>
          {iWork ? tr('How was {f} as a client?', { f }) : tr('How did {f} do?', { f })}
        </T>
        {/* what the stars are for: this job, and (for a worker) this service only */}
        <T testID="rate-for" s={14} lh={1.45} c="muted" center style={{ marginTop: 6, maxWidth: 300 }}>
          {iWork ? tr('For “{title}”. It shows on {f}’s profile as a client.', { title: b.title, f }) : b.service || svc ? tr('For “{title}”. Your stars count for {f}’s {x} rating.', { title: b.title, f, x: (b.service || svc)!.toLowerCase() }) : theirs.length ? tr('For “{title}”. With no service chosen, your stars count for {f}’s other jobs.', { title: b.title, f }) : tr('For “{title}”.', { title: b.title })}
        </T>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 14 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} testID={`rate-${n}`} accessibilityRole="button" accessibilityLabel={tr('{n} {stars}', { n, stars: n === 1 ? 'star' : 'stars' })} accessibilityState={{ selected: n <= stars }} onPress={() => (tap(), setStars(n))} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <GIcon name="star" size={40} color={n <= stars ? STAR : t.line} />
            </Pressable>
          ))}
        </View>
        <T s={15} w={8} c="accent" style={{ marginTop: 4 }}>
          {tr(WORDS[stars])}
        </T>
      </View>
      {theirs.length ? (
        <>
          <Small mt={18}>{tr('Which of {f}’s services was it? (optional)', { f })}</Small>
          <ServiceChips ids="rate-svc" list={theirs} value={svc} onChange={setSvc} />
        </>
      ) : null}
      <Small mt={18}>{stars && stars < 3 ? tr('What went wrong?') : tr('What went well?')}</Small>
      <Wrap>
        {(iWork ? TAGS_CLIENT : TAGS_WORKER).map((n) => (
          <Opt key={n} label={n} on={tags.includes(n)} onPress={() => setTags(tags.includes(n) ? tags.filter((x) => x !== n) : [...tags, n])} />
        ))}
      </Wrap>
      <View style={{ height: 16 }} />
      <Label>{tr('Anything else? (optional)')}</Label>
      <Input testID="rate-text" value={text} onChangeText={setText} placeholder={tr('A few words for others')} maxLength={300} style={ft(15, 5, t.text)} />
      <Big
        testID="rate-send"
        title={tr('Send')}
        quiet={!stars}
        style={{ marginTop: 18 }}
        onPress={() => {
          Keyboard.dismiss();
          submitReview(other, b.id, stars, tags, text, svc);
          then(() => after?.(stars));
        }}
      />
    </View>
  );
}

const PROBLEMS = ['It’s still not fixed', 'The job isn’t finished', 'Something else got damaged', 'Something else'];
/** "Not yet, something's wrong": the worker is told at once and the job goes back to working. */
export function openProblem(bookingId: string) {
  gsheet.show(() => <ProblemSheet id={bookingId} />);
}
function ProblemSheet({ id }: { id: string }) {
  const b = bk(id);
  const [pick, setPick] = useState(PROBLEMS[0]);
  if (!b) return <H>{tr('This job is no longer here')}</H>;
  const f = fname(P(b.worker).name);
  return (
    <View>
      <H>{tr('What’s wrong?')}</H>
      <Sub mb={12}>{tr('{f} sees this straight away. Don’t pay until it’s sorted.', { f })}</Sub>
      {PROBLEMS.map((n) => (
        <RadioRow key={n} testID={`problem-${n}`} label={n} on={pick === n} onPress={() => setPick(n)} />
      ))}
      <Big
        testID="problem-send"
        title={tr('Tell {f}', { f })}
        style={{ marginTop: 18 }}
        onPress={() => {
          reportIssue(b.id);
          void sendText(b.worker, tr('There’s a problem with the job: {x}.', { x: low(tr(pick)) }));
          gsheet.close();
        }}
      />
    </View>
  );
}

const WHY_CLIENT = ['I found someone else', 'I don’t need it any more', 'It’s taking too long', 'Something else'];
/** Reasons that mean the request is settled: it closes with the booking. For any other, it opens again. */
const SETTLED = ['I found someone else', 'I don’t need it any more'];
const WHY_WORKER = ['I can’t make it', 'It’s too far', 'An emergency', 'Something else'];
/** Cancel a booked job, with the reason. Free before the worker sets off. */
export function openCancel(bookingId: string) {
  gsheet.show(() => <CancelSheet id={bookingId} />);
}
function CancelSheet({ id }: { id: string }) {
  const b = bk(id);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  if (!b) return <H>{tr('This job is no longer here')}</H>;
  const iWork = b.worker === 'me';
  const other = trOther(b);
  const f = fname(P(other).name);
  const reopen = iWork || !SETTLED.includes(why);
  return (
    <View>
      <H>{tr('Cancel this job?')}</H>
      <Sub mb={14}>{tr('{f} is told straight away. Why are you cancelling?', { f })}</Sub>
      <Wrap>
        {(iWork ? WHY_WORKER : WHY_CLIENT).map((n) => (
          <Pill key={n} testID={`cancel-${n}`} label={n} on={why === n} onPress={() => setWhy(n)} />
        ))}
      </Wrap>
      {!iWork && b.post ? (
        <T testID="cancel-request" s={13} lh={1.45} c="muted" style={{ marginTop: 14 }}>
          {reopen ? tr('Your request opens again, so you can choose another offer.') : tr('Your request closes too: workers stop seeing it.')}
        </T>
      ) : null}
      <Big
        testID="cancel-ok"
        title={tr('Cancel the job')}
        danger
        loading={busy}
        style={{ marginTop: 20 }}
        onPress={async () => {
          setBusy(true);
          const ok = await cancelBooking(b.id, reopen);
          setBusy(false);
          // (not cancelled: the message on screen says why, and the job stays)
          if (!ok) return;
          if (why) void sendText(other, tr('I had to cancel the job ({x}).', { x: low(tr(why)) }));
          gsheet.close();
          setTimeout(() => router.replace(`/cancelled?who=${encodeURIComponent(other)}&need=${encodeURIComponent(b.title)}&work=${iWork ? 1 : ''}&post=${!iWork && reopen && b.post ? encodeURIComponent(b.post) : ''}` as any), 240);
        }}
      />
      <Link testID="cancel-keep" title={tr('Keep the job')} color="text" h={48} style={{ marginTop: 6 }} onPress={() => gsheet.close()} />
    </View>
  );
}

/* ====================================================================== the worker's price */
/** "Your price for Grace": a number, when you can come, a short note. For a request, or as a quote in a chat. */
export function openOffer(o: { postId?: string; chat?: string }) {
  gsheet.show(() => <OfferSheet o={o} />);
}
function OfferSheet({ o }: { o: { postId?: string; chat?: string } }) {
  const t = useG();
  const po = o.postId ? postById(o.postId) : undefined;
  const who = po?.client || o.chat || '';
  const f = fname(P(who)?.name || '');
  // my own price for this kind of job, when I gave one
  const cur = po ? curOf(po) : myCur();
  const forSvc = po?.service ? priceFor(db.PR.services, po.service, cur) : 0;
  const mine = forSvc ? { price: forSvc } : (db.PR.services || []).find((s) => s && +s.price > 0 && known(s.cur) === cur);
  // the field starts empty, so what is typed is exactly the price; the usual price is one of the chips below
  const [price, setPrice] = useState('');
  const [when, setWhen] = useState(po?.urgent ? 'Now' : 'Today');
  const [note, setNote] = useState('');
  const [job, setJob] = useState(po?.title || THREADS()[who]?.job || '');
  // a price sent in chat: which of my services it is for (a request already says its own)
  const mineNames = myServices().map((x) => x.skill);
  const [svc, setSvc] = useState<string | null>(mineNames.length === 1 ? mineNames[0] : null);
  const ways = wheresOf('me', db.user.skills[0] || '');
  const [where, setWhere] = useState<Where>(ways[0]);
  const { base: common, step } = usual(cur);
  const base = amount(mine?.price) || amount(price) || common;
  const chips = [...new Set([0.8, 1, 1.25, 1.5].map((k) => Math.max(step, Math.round((base * k) / step) * step)))];
  const n = amount(price);
  const send = () => {
    if (!n) return;
    Keyboard.dismiss();
    const key = when === 'Now' || when === 'In 1 hour' ? 'Today' : when;
    const time = when === 'Now' ? 'now' : when === 'In 1 hour' ? 'in 1 hour' : '';
    if (po) {
      // saved as a day ("Sun 22 Nov, now"), so it still reads right tomorrow
      sendOffer(po.id, String(n), time ? dayText('Today', time) : key, note, null);
      return then(() => router.replace(`/wsent?id=${po.id}` as any));
    }
    if (job.trim().length < 3) return toast(tr('Say what the job is, in a few words'));
    sendQuote(who, titleOf(job), String(n), time ? dayText('Today', time) : key, 'worker', svc, where);
    gsheet.close();
  };
  return (
    <View>
      <H>{tr('Your price{x}', { x: f ? tr(' for {f}', { f }) : '' })}</H>
      {!po ? (
        <>
          <View style={{ height: 14 }} />
          <Label>{tr('The job')}</Label>
          <Input testID="offer-job" value={job} onChangeText={setJob} placeholder={tr('For example: fix a leaking sink')} maxLength={60} />
          {mineNames.length > 1 ? (
            <>
              <Small>{tr('Which of your services is it?')}</Small>
              <ServiceChips ids="offer-svc" list={mineNames} value={svc} onChange={setSvc} />
            </>
          ) : null}
          {ways.length > 1 ? (
            <>
              <Small>{tr('Where should it happen?')}</Small>
              <Wrap>
                {ways.map((k) => (
                  <Opt key={k} testID={`offer-where-${k}`} label={k === 'place' ? 'At the client’s place' : k === 'shop' ? 'At your shop' : 'Online'} on={where === k} onPress={() => setWhere(k)} />
                ))}
              </Wrap>
            </>
          ) : null}
        </>
      ) : po.service ? (
        <T s={13} w={7} c="muted" style={{ marginTop: 10 }}>
          {tr('For: {service}{x}', { service: po.service, x: forSvc ? tr(' · you list it from {price}', { price: money(forSvc, cur) }) : mineNames.length && !mineNames.some((x) => x.toLowerCase() === po.service!.toLowerCase()) ? tr(' · not one of your listed services') : '' })}
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, height: 64, paddingHorizontal: 18, borderRadius: 20, backgroundColor: t.card2, borderWidth: 2, borderColor: RED }}>
        <Input testID="offer-price" accessibilityLabel={tr('Your price in {unit}', { unit: sign(cur) })} value={price ? num(+price) : ''} onChangeText={(v) => setPrice(v.replace(/[^\d]/g, '').slice(0, 8))} placeholder="0" keyboardType="number-pad" autoFocus style={[ft(28, 8, t.text), { flex: 1, height: 60, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 }]} />
        <T s={16} w={8} c="muted">{sign(cur)}</T>
      </View>
      {/* a typo can add zeros: say the number in words when it is far above the usual */}
      {n >= common * 200 || (amount(mine?.price) > 0 && n >= 10 * amount(mine?.price)) ? (
        <T testID="offer-big" s={13} w={7} c="danger" style={{ marginTop: 6 }}>
          {tr('That’s {price}. Check the number before you send it.', { price: money(n, cur) })}
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {chips.map((c) => (
          <Opt key={c} label={num(c)} on={n === c} onPress={() => setPrice(String(c))} />
        ))}
      </View>
      <Small mt={18}>{tr('When can you come?')}</Small>
      <Wrap>
        {['Now', 'In 1 hour', 'Today', 'Tomorrow'].map((k) => (
          <Opt key={k} testID={`offer-when-${k}`} label={k} on={when === k} onPress={() => setWhen(k)} />
        ))}
      </Wrap>
      {po ? (
        <>
          <View style={{ height: 16 }} />
          <Label>{tr('A short note (optional)')}</Label>
          <Input testID="offer-note" value={note} onChangeText={setNote} placeholder={tr('For example: I have the parts')} maxLength={200} style={ft(15, 5, t.text)} />
        </>
      ) : null}
      <Big testID="offer-send" title={n ? tr('Send {price}', { price: money(n, cur) }) : tr('Send offer')} quiet={!n} onPress={send} style={{ marginTop: 18 }} />
    </View>
  );
}

/* ====================================================================== your area */
/** Where you are: from the phone, or a town you type, plus your neighbourhood. `after` runs once it is saved. */
export function openArea(after?: () => void) {
  gsheet.show(() => <AreaSheet after={after} />);
}
function AreaSheet({ after }: { after?: () => void }) {
  useLive();
  const t = useG();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [home, setHome] = useState(db.PR.area?.home || '');
  const [err, setErr] = useState('');
  const iso = (db.user.country || '').toUpperCase() || undefined;
  const typed = q.trim().replace(/\s+/g, ' ');
  useEffect(() => {
    if (typed.length < 2) return setFound([]);
    let live = true;
    const x = setTimeout(async () => {
      const r = await searchCities(typed);
      if (live) setFound(r);
    }, 280);
    return () => {
      live = false;
      clearTimeout(x);
    };
  }, [typed]);
  const city = cityLabel();
  // the region, and the country when it isn't mine (there is a Valencia in Spain and one in Venezuela)
  const where = (p: Place) => [p.region !== p.city ? p.region : '', p.iso && p.iso !== myCountry() ? countryName(p.iso) : ''].filter(Boolean).join(', ');
  const saveHome = () => {
    const h = home.trim().replace(/\s+/g, ' ');
    if (h !== (db.PR.area?.home || '')) {
      db.PR.area = { ...db.PR.area, home: h, areas: h ? [h] : [] };
      bump();
    }
  };
  const done = () => {
    saveHome();
    Keyboard.dismiss();
    gsheet.close();
    if (after) setTimeout(after, 260);
  };
  const here = async () => {
    setBusy(true);
    setErr('');
    const p = await gpsCity();
    setBusy(false);
    if (typeof p === 'string') return setErr(p === 'off' ? tr('Location is off on this phone. Turn it on, or type your town below.') : p === 'unknown' ? tr('We couldn’t find where you are. Type your town below.') : tr('getit isn’t allowed to use your location. Type your town below, or allow it in your phone’s settings.'));
    setQ('');
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <H>{tr('Your area')}</H>
        <Round icon="x" label={tr('Close')} bg={t.card2} onPress={() => (saveHome(), gsheet.close())} />
      </View>
      <Sub>{tr('getit shows people near you. Others only ever see your area, never your address.')}</Sub>
      <Pressable testID="area-here" accessibilityRole="button" onPress={() => (tap(), void here())} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.tabOn }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' }}>
          <GIcon name="pin" size={20} color="#ffffff" />
        </View>
        <View style={{ flex: 1 }}>
          <T s={15} w={8}>
            {busy ? tr('Finding you…') : tr('Use where I am now')}
          </T>
          <T s={13} c="muted" lines={1}>
            {city ? tr('Now: {city}{x}', { city, x: db.user.country && countryByIso(db.user.country) ? ', ' + countryName(db.user.country) : '' }) : tr('Found from your phone')}
          </T>
        </View>
      </Pressable>
      {err ? (
        <T s={13} w={7} c="accent" style={{ marginTop: 8 }}>
          {err}
        </T>
      ) : null}
      <View style={{ height: 16 }} />
      <Label>{tr('Or type your town or city')}</Label>
      <Input testID="area-city" value={q} onChangeText={setQ} placeholder={city || tr('For example: {place}', { place: townExample() })} autoCapitalize="words" autoCorrect={false} returnKeyType="search" />
      {found.length ? (
        <View style={{ marginTop: 8, borderRadius: 16, backgroundColor: t.card2, overflow: 'hidden' }}>
          {found.map((p, i) => (
            <Pressable
              key={p.city + (p.region || '') + i}
              testID={`area-hit-${i}`}
              accessibilityRole="button"
              onPress={() => {
                tap();
                setCityManually(p.city, p.iso || iso, undefined, p.coord);
                setQ('');
                setFound([]);
                Keyboard.dismiss();
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}
            >
              <GIcon name="pin" size={16} color={t.accent} />
              <T s={15} w={7} lines={1} style={{ flex: 1 }}>
                {p.city}
                {where(p) ? <T s={13} c="muted">{`  ${where(p)}`}</T> : null}
              </T>
            </Pressable>
          ))}
        </View>
      ) : typed.length >= 2 ? (
        <Link testID="area-use-typed" title={tr('Use “{typed}”', { typed })} onPress={() => (setCityManually(typed, iso), setQ(''), Keyboard.dismiss())} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
      ) : null}
      <View style={{ height: 16 }} />
      <Label>{tr('Your neighbourhood or postcode (optional)')}</Label>
      <Input testID="area-home" value={home} onChangeText={setHome} placeholder={tr('For example: {place}', { place: homeExample() })} autoCapitalize="words" maxLength={40} onBlur={saveHome} />
      <Big testID="area-done" title={tr('Done')} quiet={!cityLabel() && !home.trim()} onPress={done} style={{ marginTop: 18 }} />
    </View>
  );
}

/* ====================================================================== help, notifications, saved */
/** Write to getit. */
export function openHelp() {
  gsheet.show(() => <HelpSheet />);
}
function HelpSheet() {
  const t = useG();
  const [topic, setTopic] = useState('Question');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (body.trim().length < 5 || busy) return;
    if (!db.loggedIn) return toast(tr('Sign in first, so we can answer you'));
    setBusy(true);
    // the server keeps a short list of topics (problem, idea, account, safety, other)
    const { error } = await supabase.from('feedback').insert({ topic: topic === 'Problem' ? 'problem' : topic === 'Idea' ? 'idea' : 'other', body: body.trim(), app_version: `${process.env.EXPO_PUBLIC_BUILD || 'dev'}` });
    setBusy(false);
    if (error) return toast(friendly(error));
    Keyboard.dismiss();
    gsheet.close();
    toast(tr('Sent. We answer in your Inbox, under Updates'));
  };
  return (
    <View>
      <H>{tr('Help and feedback')}</H>
      <Sub>{tr('Tell us what went wrong or what you’d like. A person at getit reads every message.')}</Sub>
      <Wrap>
        {['Question', 'Problem', 'Idea'].map((k) => (
          <Opt key={k} label={k} on={topic === k} onPress={() => setTopic(k)} />
        ))}
      </Wrap>
      <View style={{ height: 14 }} />
      <Input testID="help-text" value={body} onChangeText={setBody} placeholder={tr('Write here')} multiline maxLength={1000} h={120} style={[ft(15, 5, t.text), { paddingTop: 14, textAlignVertical: 'top' }]} />
      <Big testID="help-send" title={tr('Send to getit')} loading={busy} quiet={body.trim().length < 5} onPress={send} style={{ marginTop: 16 }} />
    </View>
  );
}

const NOTIF_SETS: [keyof typeof NCAT_PREF, string, string][] = [
  ['jobs', 'Jobs', 'Offers, bookings and each step of a job'],
  ['messages', 'Messages', 'New messages and missed calls'],
  ['reminders', 'Reminders', 'Before a job starts, and when one needs you'],
  ['news', 'News from getit', 'What’s new, a few times a year'],
];
/** Which notifications reach this phone. */
export function openNotifs() {
  gsheet.show(() => <NotifSheet />);
}
function NotifSheet() {
  useLive();
  return (
    <View>
      <H>{tr('Notifications')}</H>
      <Sub>{tr('Calls always ring. Choose what else reaches you.')}</Sub>
      <View style={{ gap: 10 }}>
        {NOTIF_SETS.map(([cat, title, sub]) => {
          const i = NCAT_PREF[cat];
          const on = (db.PREF.notif as number[])[i] !== 0;
          return (
            <SwitchCard
              key={cat}
              testID={`notif-${cat}`}
              title={tr(title)}
              sub={tr(sub)}
              on={on}
              onChange={(v) => {
                (db.PREF.notif as number[])[i] = v ? 1 : 0;
                bump();
                if (db.uid) void supabase.from('notification_prefs').upsert({ user_id: db.uid, category: cat, enabled: v });
              }}
            />
          );
        })}
      </View>
      <Link title={tr('Phone settings for getit')} onPress={() => void Linking.openSettings().catch(() => {})} style={{ marginTop: 8 }} />
    </View>
  );
}

/** Workers you saved, one tap from calling them again. */
export function openSaved() {
  gsheet.show(() => <SavedSheet />);
}
function SavedSheet() {
  useLive();
  const t = useG();
  const ids = (db.saved as string[]).filter((id) => P(id)?.name);
  return (
    <View>
      <H>{tr('Saved workers')}</H>
      {ids.length ? (
        <View style={{ marginTop: 8 }}>
          {ids.map((id) => {
            const p = P(id);
            return (
              <Pressable key={id} accessibilityRole="button" onPress={() => then(() => router.push(`/profile/${id}` as any))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, borderBottomWidth: 1, borderBottomColor: t.line }}>
                <Face name={p.name} photo={p.photo} size={48} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T s={15} w={8} lines={1}>
                    {p.name}
                  </T>
                  <T s={13} c="muted" lines={1}>
                    {[p.role !== 'Member' ? tr(p.role) : '', p.rate ? `${p.rate.toFixed(1)} ★` : tr('New on getit')].filter(Boolean).join(' · ')}
                  </T>
                </View>
                <Round icon="heart" label={tr('Remove {name} from saved', { name: p.name })} plain bg={t.card2} color={RED} onPress={() => toggleSave(id)} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Sub>{tr('Tap the heart on a worker’s profile to keep them here.')}</Sub>
      )}
    </View>
  );
}

/* ====================================================================== chat */
const Row = ({ icon, label, sub, onPress, color, testID }: { icon: GIconName; label: string; sub?: string; onPress: () => void; color?: string; testID?: string }) => {
  const t = useG();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={() => (tap(), onPress())} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderBottomWidth: 1, borderBottomColor: t.line, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.tabOn, alignItems: 'center', justifyContent: 'center' }}>
        <GIcon name={icon} size={20} color={color || t.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <T s={15} w={8} c={color}>
          {label}
        </T>
        {sub ? (
          <T s={13} c="muted">
            {sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
};
/** The plus in a chat: a photo, the camera, a file, where I am. */
export function openAttach(id: string) {
  gsheet.show(() => (
    <View>
      <H>{tr('Send to {name}', { name: fname(P(id).name) })}</H>
      <View style={{ marginTop: 8 }}>
        <Row testID="attach-photo" icon="image" label={tr('A photo')} sub={tr('From your gallery')} onPress={() => then(async () => { const p = await pickImage(); if (p) void sendPhoto(id, p); })} />
        <Row testID="attach-camera" icon="camera" label={tr('Take a photo')} onPress={() => then(async () => { const p = await pickImage({ camera: true }); if (p) void sendPhoto(id, p); })} />
        <Row testID="attach-file" icon="download" label={tr('A file')} sub={tr('A PDF or a document')} onPress={() => then(async () => { const f = await pickDocument(); if (f) void sendFile(id, f.name, f.size, f.uri, f.mime); })} />
        <Row testID="attach-place" icon="pin" label={tr('Where I am')} sub={tr('Shares your position once, in this chat only')} onPress={() => then(() => void sendLocation(id))} />
      </View>
    </View>
  ));
}
/** The three dots in a chat: book, mute, report, block, delete. */
export function openChatMenu(id: string) {
  gsheet.show(() => <ChatMenu id={id} />);
}
function ChatMenu({ id }: { id: string }) {
  useLive();
  const t = useG();
  const p = P(id);
  const f = fname(p.name);
  const th = THREADS()[id];
  const [reporting, setReporting] = useState(false);
  if (reporting)
    return (
      <View>
        <H>{tr('Report {f}', { f })}</H>
        <Sub mb={8}>{tr('Only getit’s team sees this. {f} isn’t told who reported.', { f })}</Sub>
        {REPORT_REASONS.map(([k, label]) => (
          <MenuRow key={k} label={tr(label)} onPress={() => (gsheet.close(), void report('profile', id, k))} />
        ))}
      </View>
    );
  return (
    <View>
      <H>{p.name}</H>
      <View style={{ marginTop: 8 }}>
        <Row testID="chat-menu-profile" icon="user" label={tr('See profile')} onPress={() => then(() => router.push(`/profile/${id}` as any))} />
        <Row testID="chat-menu-mute" icon="bell" label={th?.muted ? tr('Turn notifications back on') : tr('Mute this chat')} onPress={() => (muteChat(id, !th?.muted), gsheet.close())} />
        <Row testID="chat-menu-report" icon="warn" label={tr('Report')} sub={tr('Scam, spam, or something that isn’t right')} onPress={() => setReporting(true)} />
        <Row testID="chat-menu-block" icon="x" label={tr('Block {f}', { f })} sub={tr('They can no longer call or message you')} color={t.danger} onPress={() => then(() => confirm({ title: tr('Block {f}?', { f }), text: tr('They won’t be told. You can unblock them later from Help.'), ok: tr('Block'), danger: true, onOk: () => (blockPerson(id), router.back()) }))} />
        <Row testID="chat-menu-delete" icon="trash" label={tr('Delete this chat')} color={t.danger} onPress={() => then(() => confirm({ title: tr('Delete this chat?'), text: tr('It disappears from your Inbox. The other person keeps their copy.'), ok: tr('Delete'), danger: true, onOk: () => (deleteChat(id), router.back()) }))} />
      </View>
    </View>
  );
}
/** Press and hold a message: copy it or delete it. */
export function openMsgMenu(id: string, i: number) {
  const m = THREADS()[id]?.msgs[i];
  if (!m || m.d || m.sys) return;
  const mine = m.f === 'me';
  gsheet.show(() => (
    <View>
      <H>{tr('Message')}</H>
      <View style={{ marginTop: 8 }}>
        {m.t ? <Row icon="check" label={tr('Copy the text')} onPress={() => (void Clipboard.setStringAsync(m.t || ''), gsheet.close(), toast(tr('Copied')))} /> : null}
        <Row icon="x" label={tr('Delete for me')} onPress={() => (deleteMsg(id, i, false), gsheet.close())} />
        {mine && m.id ? <Row icon="x" label={tr('Delete for everyone')} onPress={() => (deleteMsg(id, i, true), gsheet.close())} /> : null}
      </View>
    </View>
  ));
}

/* ====================================================================== your account */
/** Your name, how you sign in, and the way out for good. */
export function openAccount() {
  gsheet.show(() => <AccountSheet />);
}
function AccountSheet() {
  useLive();
  const [name, setName] = useState(db.user.name || '');
  const [busy, setBusy] = useState(false);
  const save = () => {
    const n = name.trim().replace(/\s+/g, ' ');
    if (n.length >= 2 && n !== db.user.name) {
      db.user.name = n;
      bump();
      toast(tr('Name saved'));
    }
    Keyboard.dismiss();
    gsheet.close();
  };
  const [copying, setCopying] = useState(false);
  const copy = async () => {
    if (copying) return;
    setCopying(true);
    const e = await require('../logic/remote').copyMyData();
    setCopying(false);
    if (e) toast(e);
  };
  const remove = () =>
    then(() =>
      confirm({
        title: tr('Delete your account?'),
        text: tr('Your profile, chats, jobs and reviews are removed for good. This can’t be undone.'),
        ok: tr('Delete my account'),
        cancel: tr('Keep my account'),
        danger: true,
        onOk: async () => {
          setBusy(true);
          const { deleteAccount } = require('../logic/remote');
          const e = await deleteAccount();
          if (e) return toast(e);
          await require('../logic/account').logout();
          require('./data').forgetStarted();
          router.replace('/intro' as any);
        },
      }),
    );
  return (
    <View>
      <H>{tr('Your account')}</H>
      <View style={{ height: 14 }} />
      <Label>{tr('Your name')}</Label>
      <Input testID="account-name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={40} />
      {db.user.contact ? (
        <>
          <View style={{ height: 14 }} />
          <Label>{tr('You sign in with')}</Label>
          <T s={16} w={7}>
            {db.user.contact}
          </T>
        </>
      ) : null}
      <Big testID="account-save" title={tr('Save')} loading={busy} quiet={name.trim().length < 2} onPress={save} style={{ marginTop: 18 }} />
      <Ghost testID="account-copy" title={copying ? tr('Getting it ready…') : tr('Get a copy of my data')} style={{ marginTop: 10 }} onPress={copy} />
      <Link testID="account-delete" title={tr('Delete my account')} color="danger" h={48} style={{ marginTop: 6 }} onPress={remove} />
    </View>
  );
}
/** A message from the getit team, read in full. */
export function openTeamNote(title: string, body: string) {
  gsheet.show(() => (
    <View>
      <H>{said(title)}</H>
      <T s={15} lh={1.55} style={{ marginTop: 10 }}>
        {said(body)}
      </T>
      <Ghost title={tr('Reply to getit')} style={{ marginTop: 18 }} onPress={() => then(openHelp)} />
    </View>
  ));
}

/* ====================================================================== a new job, while the app is open */
/** "New job near you": what, roughly where, when and who, with one button to see it. */
export function openJobAlert(postId: string) {
  const po = postById(postId);
  if (!po || po.mine) return;
  const c = P(po.client || '');
  gsheet.show(() => <JobAlert id={postId} />);
  void c;
}
function JobAlert({ id }: { id: string }) {
  const t = useG();
  const po = postById(id);
  if (!po) return null;
  const c = P(po.client || '');
  const chips = [tr(po.area || ''), po.urgent ? tr('As soon as possible') : whenText(po.when), c?.name ? `${c.name}${c.rate ? ` · ${c.rate.toFixed(1)} ★` : ''}` : ''].filter(Boolean) as string[];
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: RED }} />
        <T s={13} w={8} c="accent">{tr('New job near you')}</T>
      </View>
      <T s={26} w={8} lh={1.2} ls={-0.6} style={{ marginTop: 8 }}>
        {po.title || tr(po.cat || 'Job')}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {chips.map((x) => (
          <View key={x} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: t.card2, justifyContent: 'center' }}>
            <T s={13} w={7}>
              {x}
            </T>
          </View>
        ))}
      </View>
      <T s={14} lh={1.5} c="muted" style={{ marginTop: 12 }}>{tr('{x}Other {plural} nearby can see this too.', { x: po.text ? `“${po.text}” ` : '', plural: plural(po.cat || 'worker') })}</T>
      <Big testID="alert-see" title={tr('See the job')} style={{ marginTop: 16 }} onPress={() => then(() => router.push(`/wrequest/${id}` as any))} />
      <Link testID="alert-later" title={tr('Not now')} color="text" h={48} style={{ marginTop: 6 }} onPress={() => gsheet.close()} />
    </View>
  );
}
