/* The getit agent at work on one of my requests: one line says where it stands and what I can do, its pick
   comes with the reason, every offer is listed with what its rating is for, and "What getit did" shows each step.
   The rules run on the server; this screen asks where things stand every few seconds while it is open. */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../../src/data/db';
import { useLive } from '../../src/logic/live';
import { fname, postById } from '../../src/logic/core';
import { refreshBooking, refreshPosts } from '../../src/logic/server';
import { closeJob } from '../../src/logic/work';
import { AgentOffer, AgentView, STARTING, WANT_TEXT, agentMore, agentStop, agentTick, offerRating, triesLeft, whyAI, whyLocal } from '../../src/g/agent';
import { low, money, plural, whenText } from '../../src/g/data';
import { GIcon } from '../../src/g/icons';
import { confirm, toast } from '../../src/g/notice';
import { Kicker, Top } from '../../src/g/parts';
import { openBook, openRequest } from '../../src/g/sheets';
import { BRAND, GOOD, RED, useG } from '../../src/g/theme';
import { goBack, tap } from '../../src/g/touch';
import { Face, Link, T } from '../../src/g/ui';
import { said, tr } from '../../src/logic/lang';
import { clock } from '../../src/logic/when';

type Act = { id: string; label: string; run: () => void; main?: boolean };

export default function Agent() {
  useLive();
  const t = useG();
  const ins = useSafeAreaInsets();
  const p = useLocalSearchParams<{ id: string }>();
  // opened while the request is still being sent: its real id comes when the server has it
  const start = STARTING[p.id];
  const po = postById(start?.post || p.id);
  const id = start?.post || (po && !String(po.id).startsWith('tmp_') ? po.id : String(p.id).startsWith('tmp_') ? '' : p.id);
  const [v, setV] = useState<AgentView | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'none' | 'failed'>('loading');
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef('');
  const take = (x: AgentView | null) => {
    if (!x) return;
    setV(x);
    setState('ok');
    // new offers, a new price or a booking: the request's own list is read again, so booking works from here
    const sig = `${x.state}:${x.offers.map((o) => o.id + o.price).join()}`;
    if (sig !== seen.current) {
      seen.current = sig;
      void refreshPosts();
      if (x.state === 'booked' && x.booking) void refreshBooking(x.booking);
    }
  };
  useEffect(() => {
    if (!id) return;
    let live = true;
    let fails = 0;
    const ask = async () => {
      const x = await agentTick(id);
      if (!live) return;
      if (x) return (fails = 0), take(x);
      // nothing came back: not handled by the agent, or no connection right now
      if (++fails >= 2) setState((s) => (s === 'ok' ? s : postById(id)?.agent === '1' ? 'failed' : 'none'));
    };
    void ask();
    const timer = setInterval(ask, 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const pick = v?.pick ? v.offers.find((o) => o.id === v.pick) : undefined;
  useEffect(() => {
    setWhy(null);
    if (!v || !pick) return;
    let live = true;
    void whyAI(v, pick).then((x) => live && x && setWhy(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick?.id, pick?.amount]);

  const shell = (body: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: ins.top + 16 }}>
      <Top close />
      {body}
    </View>
  );
  if (!v && start && start.state !== 'ok') {
    const sending = start.state === 'sending';
    return shell(
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
        {sending ? <ActivityIndicator color={BRAND} /> : null}
        <T testID="agent-starting" s={20} w={8} center>
          {sending ? tr('Sending your request…') : start.state === 'pro' ? tr('You’ve used your 3 free tries') : tr('getit couldn’t take this one')}
        </T>
        <T s={15} lh={1.5} c="muted" center>
          {sending ? tr('Then getit starts asking workers.') : start.state === 'pro' ? tr('Your request was sent as an ordinary one: its offers show under Jobs.') : start.msg}
        </T>
        {!sending && start.post ? <Link testID="agent-plain" title={tr('Open the request')} onPress={() => router.replace(`/asked/${start.post}` as any)} /> : null}
      </View>,
    );
  }
  if (!v) {
    return shell(
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
        {state === 'loading' ? (
          <ActivityIndicator color={BRAND} />
        ) : (
          <>
            <T s={20} w={8} center>
              {state === 'failed' ? tr('We couldn’t reach getit right now') : po ? tr('getit isn’t handling this request') : tr('This request is closed')}
            </T>
            <T s={15} c="muted" center>
              {state === 'failed' ? tr('Check your connection. It keeps working for you meanwhile.') : po ? tr('Its offers are under Jobs.') : tr('Someone was booked, or it was cancelled.')}
            </T>
            {po && state !== 'failed' ? <Link testID="agent-plain" title={tr('Open the request')} onPress={() => router.replace(`/asked/${po.id}` as any)} /> : null}
          </>
        )}
      </View>,
    );
  }

  const many = plural(v.trade || 'Worker');
  const offerIndex = (o: AgentOffer) => (po?.offerList || []).findIndex((x) => x.id === o.id);
  const localId = (o: AgentOffer) => (po?.offerList || []).find((x) => x.id === o.id)?.by;
  const book = (o: AgentOffer) => {
    const i = offerIndex(o);
    const by = localId(o);
    if (i < 0 || !by) return (void refreshPosts(), toast(tr('One moment, the offer is still loading')));
    openBook({ worker: by, need: v.title, service: v.service, postId: v.post, offer: i });
  };
  const run = async (f: (post: string) => Promise<AgentView | null>) => {
    if (busy) return;
    setBusy(true);
    const x = await f(v.post);
    setBusy(false);
    if (x) take(x);
    else toast(tr('That didn’t go through. Check your connection and try again.'));
  };
  const rebrief = () => openRequest({ trade: v.trade, need: v.title, postId: v.post, agent: true, budget: v.budget, when: v.want, auto: v.auto });
  const callSomeone = () => router.push(`/workers?trade=${encodeURIComponent(v.trade)}&need=${encodeURIComponent(v.title)}${v.service ? `&service=${encodeURIComponent(v.service)}` : ''}` as any);
  const waiting = v.offers.filter((o) => o.counter_state === 'asked').length;

  let st: { good?: boolean; title: string; sub: string; acts: Act[] };
  if (v.state === 'booked') {
    const o = v.offers.find((x) => x.id === v.pick);
    st = {
      good: true,
      title: o ? tr('Booked {name} for {price}', { name: fname(o.name), price: money(o.amount, v.cur) }) : tr('Booked'),
      sub: o ? tr('{name} can come {when}. Agree the exact place by chat or call.', { name: fname(o.name), when: low(whenText(o.when)) }) : tr('Your job is under Jobs.'),
      acts: v.booking ? [{ id: 'job', label: tr('Open the job'), main: true, run: () => router.replace(`/track/${v.booking}` as any) }] : [],
    };
  } else if (v.state === 'pick' && pick) {
    const who = fname(pick.name);
    st = {
      good: true,
      title: tr('Best offer: {who}, {price}', { who, price: money(pick.amount, v.cur) }),
      sub: why || whyLocal(v, pick),
      acts: [
        { id: 'book', label: tr('Book {who}', { who }), main: true, run: () => book(pick) },
        { id: 'more', label: tr('Look for a better one'), run: () => void run(agentMore) },
      ],
    };
  } else if (v.state === 'nobody') {
    st = {
      title: v.offers.length ? tr('No offer fits yet') : tr('Nobody has answered yet'),
      sub: v.offers.length ? tr('{x} listed below. I can ask more {many}, or you can change the budget or the time.', { x: v.offers.length === 1 ? tr('The offer so far is') : tr('The {length} offers so far are', { length: v.offers.length }), many }) : tr('Your request stays open. I can ask more {many}, or you can call one yourself.', { many }),
      acts: [
        { id: 'more', label: tr('Keep asking'), main: true, run: () => void run(agentMore) },
        { id: 'change', label: tr('Change budget or time'), run: rebrief },
        { id: 'call', label: tr('Call someone'), run: callSomeone },
      ],
    };
  } else if (v.state === 'stopped') {
    st = {
      title: tr('You took over'),
      sub: v.offers.length ? tr('The offers are yours to choose from. More workers can see your request now.') : tr('More workers can see your request now. Offers show here and under Jobs.'),
      acts: [{ id: 'again', label: tr('Let getit handle it again'), run: rebrief }],
    };
  } else {
    const told = v.told;
    st = {
      title: v.offers.length ? tr('{length} {offers} so far', { length: v.offers.length, offers: v.offers.length === 1 ? 'offer' : 'offers' }) : told ? tr('Asked {told} {x}', { told, x: told === 1 ? v.trade.toLowerCase() : many }) : tr('Looking for {many} near you', { many }),
      sub: waiting
        ? tr('Waiting for {x} to say whether your budget works. I’ll come back with the best offer.', { x: waiting === 1 ? tr('one worker') : tr('{waiting} workers', { waiting }) })
        : v.offers.length
          ? tr('Comparing them{x}. A few more minutes for the others to answer.', { x: v.auto && v.budget ? tr(', and booking the best one when it fits') : '' })
          : told
            ? tr('Those who do this kind of job were asked first. I ask more if they don’t answer. You can close getit: I’ll tell you.')
            : tr('Nobody nearby offers this yet. Your request stays open, and I’ll tell you when someone answers.'),
      acts: [],
    };
  }

  const tag = (text: string, color: string) => (
    <View style={{ paddingHorizontal: 8, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: t.card2 }}>
      <T s={12} w={7} c={color}>
        {text}
      </T>
    </View>
  );
  const active = v.state === 'asking' || v.state === 'pick' || v.state === 'nobody';
  const stop = () =>
    confirm({
      title: tr('Take over?'),
      text: tr('getit stops comparing. Your request stays open, more workers see it, and you choose from the offers yourself.'),
      ok: tr('Take over'),
      cancel: tr('Let getit continue'),
      onOk: () => void run(agentStop),
    });
  const cancel = () =>
    confirm({
      title: tr('Cancel this request?'),
      text: v.offers.length ? tr('The workers who sent a price are told.') : tr('Workers stop seeing it.'),
      ok: tr('Cancel request'),
      cancel: tr('Keep it'),
      danger: true,
      onOk: () => {
        closeJob(v.post);
        goBack();
      },
    });
  const left = triesLeft(v.tries);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 16, paddingBottom: ins.bottom + 28 }}>
        <Top close />
        <View style={{ paddingTop: 14, paddingHorizontal: 20 }}>
          <Kicker>{tr('getit is handling this')}</Kicker>
          <T s={28} w={8} lh={1.15} ls={-0.6} style={{ marginTop: 4, marginBottom: 4 }}>
            {v.title}
          </T>
          <T testID="agent-brief" s={14} lh={1.45} c="muted">
            {[v.service ? tr(v.service) : '', v.budget ? tr('budget {price}', { price: money(v.budget, v.cur) }) : tr('no budget set'), tr(WANT_TEXT[v.want]), v.budget ? (v.auto ? tr('books the best offer for you') : tr('asks you before booking')) : tr('asks you before booking')].filter(Boolean).join(' · ')}
          </T>
        </View>

        <View testID="agent-status" accessibilityRole="summary" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 12, marginHorizontal: 16, marginTop: 16, padding: 16, borderRadius: 22, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
          <View style={{ width: 22, height: 22, marginTop: 1, alignItems: 'center', justifyContent: 'center' }}>
            {st.good ? <View style={{ position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: GOOD, opacity: 0.22 }} /> : null}
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: st.good ? GOOD : RED }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T testID="agent-title" s={17} w={8} lh={1.3}>
              {st.title}
            </T>
            <T s={14} lh={1.45} c="muted" style={{ marginTop: 4 }}>
              {st.sub}
            </T>
            {st.acts.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                {st.acts.map((a) => (
                  <Pressable key={a.id} testID={`agent-act-${a.id}`} accessibilityRole="button" disabled={busy} onPress={() => (tap(), a.run())} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: a.main ? RED : t.line, backgroundColor: a.main ? RED : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
                    <T s={14} w={7} c={a.main ? '#ffffff' : t.text}>
                      {a.label}
                    </T>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {v.offers.length ? (
          <>
            <T s={17} w={8} style={{ marginHorizontal: 20, marginTop: 22, marginBottom: 4 }}>
              {v.offers.length === 1 ? tr('The offer') : tr('All {length} offers', { length: v.offers.length })}
            </T>
            {v.service ? (
              <T s={13} lh={1.45} c="muted" style={{ marginHorizontal: 20, marginBottom: 6 }}>{tr('Ratings are for {service} where a worker has some. Otherwise it says what they cover.', { service: v.service.toLowerCase() })}</T>
            ) : null}
            <View style={{ marginHorizontal: 16, borderRadius: 22, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, paddingHorizontal: 14 }}>
              {v.offers.map((o, i) => {
                const by = localId(o);
                const chosen = o.id === v.pick;
                return (
                  <Pressable key={o.id} testID={`agent-offer-${i}`} accessibilityRole="button" accessibilityLabel={tr('See {name}’s profile', { name: fname(o.name) })} onPress={() => by && (tap(), router.push(`/profile/${by}${v.service ? `?service=${encodeURIComponent(v.service)}` : ''}` as any))} style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: i === v.offers.length - 1 ? 0 : 1, borderBottomColor: t.line }}>
                    <Face name={o.name} photo={by ? db.P[by]?.photo : undefined} size={44} />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <T s={15} w={8} lines={1} style={{ flexShrink: 1 }}>
                          {o.name}
                        </T>
                        {o.verified ? <GIcon name="tick" size={15} /> : null}
                        <View style={{ flex: 1 }} />
                        <T s={15} w={8}>
                          {money(o.amount, v.cur)}
                        </T>
                      </View>
                      <T s={13} c="muted">{tr('Can come {when}', { when: low(whenText(o.when)) })}</T>
                      <T s={13} c="muted">
                        {offerRating(o, v.service)}
                      </T>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {chosen ? tag(v.state === 'booked' ? tr('Booked') : tr('getit’s pick'), t.accent) : null}
                        {o.over ? tag(tr('Above your budget'), t.muted) : v.budget ? tag(tr('Within budget'), t.text) : null}
                        {!o.over && !o.fit ? tag(tr('Later than you wanted'), t.muted) : null}
                        {o.counter_state === 'asked' && o.counter ? tag(tr('Asked if {price} works', { price: money(o.counter, v.cur) }), t.muted) : null}
                        {o.counter_state === 'yes' ? tag(tr('Agreed to your budget'), t.text) : null}
                        {o.counter_state === 'no' ? tag(tr('Keeps their price'), t.muted) : null}
                        {v.service && o.does_service ? tag(tr('Does {service}', { service: v.service.toLowerCase() }), t.text) : null}
                      </View>
                      {v.state !== 'booked' && !chosen ? <Link testID={`agent-book-${i}`} title={tr('Book {name} instead', { name: fname(o.name) })} h={36} onPress={() => book(o)} style={{ alignSelf: 'flex-start' }} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <T s={17} w={8} style={{ marginHorizontal: 20, marginTop: 22, marginBottom: 6 }}>{tr('What getit did')}</T>
        <View testID="agent-log" style={{ marginHorizontal: 16, borderRadius: 22, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, paddingHorizontal: 16, paddingVertical: 6 }}>
          {[...v.log].reverse().map((s, i, all) => (
            <View key={s.k + i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: i === all.length - 1 ? 0 : 1, borderBottomColor: t.line }}>
              <T s={12} c="muted" style={{ width: 62, marginTop: 2 }}>
                {clock(s.at)}
              </T>
              <View style={{ flex: 1 }}>
                <T s={14} w={7} lh={1.4}>
                  {said(s.t)}
                </T>
                {s.s ? (
                  <T s={13} lh={1.45} c="muted" style={{ marginTop: 2 }}>
                    {said(s.s)}
                  </T>
                ) : null}
              </View>
            </View>
          ))}
        </View>
        <T s={13} lh={1.45} c="muted" center style={{ marginHorizontal: 28, marginTop: 14 }}>
          {v.tries.pro ? tr('Included in your getit Pro.') : left ? tr('You have {left} free {tries} left. A try is used only when getit comes back with an offer.', { left, tries: left === 1 ? 'try' : 'tries' }) : tr('You have used your 3 free tries. This request carries on as it is.')}
        </T>
        <View style={{ alignItems: 'center', marginTop: 6 }}>
          {active ? <Link testID="agent-stop" title={tr('Stop, I’ll choose myself')} color="text" h={44} onPress={stop} /> : null}
          {v.state !== 'booked' ? <Link testID="agent-cancel" title={tr('Cancel request')} color="text" h={44} onPress={cancel} /> : null}
        </View>
      </ScrollView>
    </View>
  );
}
