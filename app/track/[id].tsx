/* A booked job, step by step, in the getit design. The same screen serves both sides:
   the person who booked sees where the worker is and confirms at the end; the worker moves the job along
   with one button at the bottom (leave, arrive, done). */
import React, { useEffect, useRef, useState } from 'react';
import { ratingText, useServiceRatings } from '../../src/g/ratings';
import { Animated, Easing, Pressable, ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { P, fname, nowT, pinOf } from '../../src/logic/core';
import { useLive } from '../../src/logic/live';
import { bk, confirmDone, trOther, wArrive, wBegin, wDone, wStart } from '../../src/logic/work';
import { money, whenText, whereText } from '../../src/g/data';
import { openChat } from '../../src/g/nav';
import { Gone } from '../../src/g/parts';
import { RouteMap } from '../../src/g/RouteMap';
import { openBook, openCancel, openProblem, openRate } from '../../src/g/sheets';
import { goBack, tap } from '../../src/g/touch';
import { hasMapbox } from '../../src/lib/mapbox';
import { db } from '../../src/data/db';
import { refreshBooking } from '../../src/logic/server';
import { callsAvailable, startCall } from '../../src/logic/calls';
import { GIcon, GIconName } from '../../src/g/icons';
import { Big, Face, Ghost, Link, Round, T } from '../../src/g/ui';
import { BRAND, RED, useG } from '../../src/g/theme';
import { tr } from '../../src/logic/lang';
import { phoneMoney } from '../../src/logic/money';

const STEPS: [string, string][] = [
  ['booked', 'Booked'],
  ['onway', 'On the way'],
  ['working', 'Working'],
  ['done', 'Done'],
];
/** Online, or at the worker's shop: nobody travels to the client, so there is no trip to follow. */
const STAY = STEPS.filter(([k]) => k !== 'onway');

/** One soft ring growing out from behind the picture while the work is going on. */
function Pulse({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    run.start();
    return () => run.stop();
  }, [v]);
  return (
    <View style={{ width: 170, height: 170, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: BRAND, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.77] }) }] }} />
      {children}
    </View>
  );
}

export default function Track() {
  useLive();
  const t = useG();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ins = useSafeAreaInsets();
  const b = bk(id);
  // one step at a time: the button shows it's working, and a second tap can't send the step twice
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  // opened from a notification before the booking was loaded
  useEffect(() => {
    if (id && !bk(id)) void refreshBooking(id);
  }, [id]);
  // the worker's rating, for the service this job is for when they have one (else said as combined)
  const them = b && b.worker !== 'me' ? b.worker : '';
  const theirRows = useServiceRatings(them);
  if (!b) return <Gone title={tr('This job isn’t here any more')} text={tr('It may have been cancelled.')} />;
  const theirRating = them && P(them)?.rate ? ratingText(theirRows, b.service, P(them).rate, +P(them).reviews || 0) : '';
  const W = b.worker === 'me';
  const oid = trOther(b);
  const o = P(oid);
  const f = fname(o.name);
  const goes = (b.mode || 'place') === 'place';
  const steps = goes ? STEPS : STAY;
  const where = whereText(b);
  const idx = b.state === 'confirmed' ? steps.length : steps.findIndex((s) => s[0] === b.state);
  const prog = b.state === 'booked' ? 0 : b.state === 'onway' ? Math.max(0.06, b.eta0 ? 1 - b.eta / b.eta0 : 0.1) : 1;
  // real places only: where the job is (shared when it was booked), or the client's own position on their phone
  const dest: [number, number] | null = b.dest || (W ? null : db.user.coord || null);
  const workerAt = b.state === 'onway' ? b.live || (W ? db.user.coord : P(b.worker).coord) || null : null;
  const fresh = b.liveAt ? Math.round((Date.now() - b.liveAt) / 1000) : null;
  const started = b.log.working || nowT();
  const map = goes && b.state === 'onway' && hasMapbox && (dest || workerAt);

  const Hero = ({ icon, title, sub, red }: { icon: GIconName; title: string; sub: string; red?: boolean }) => (
    <View style={{ alignItems: 'center', paddingTop: red ? 18 : 26, paddingHorizontal: 24 }}>
      {red ? (
        <View style={{ width: 132, height: 132, borderRadius: 66, backgroundColor: t.ringB, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' }}>
            <GIcon name={icon} size={36} color="#ffffff" sw={2.6} />
          </View>
        </View>
      ) : (
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: t.tabOn, alignItems: 'center', justifyContent: 'center' }}>
          <GIcon name={icon} size={40} color={t.accent} />
        </View>
      )}
      <T s={24} w={8} ls={-0.5} lh={1.2} center style={{ marginTop: red ? 10 : 16 }}>
        {title}
      </T>
      <T s={14} c={t.muted} center style={{ marginTop: 4 }}>
        {sub}
      </T>
    </View>
  );
  const Info = ({ icon, children }: { icon: GIconName; children: React.ReactNode }) => (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginHorizontal: 16, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.tabOn }}>
      <View style={{ marginTop: 1 }}>
        <GIcon name={icon} size={18} color={t.accent} />
      </View>
      <T s={14} lh={1.45} style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  );
  const Pay = ({ title, sub }: { title: string; sub: string }) => (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginHorizontal: 16, marginTop: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.tabOn, alignItems: 'center', justifyContent: 'center' }}>
        <GIcon name="wallet" size={20} color={t.accent} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T s={16} w={8}>
          {title}
        </T>
        <T s={13} c={t.muted} style={{ marginTop: 2 }}>
          {sub}
        </T>
      </View>
    </View>
  );

  // always in this order: where the job stands, the steps, what to do now, then the details
  let top: React.ReactNode = null;
  let act: React.ReactNode = null;
  if (b.state === 'booked')
    top = W ? (
      <Hero icon="calendar" title={`${b.title} · ${whenText(b.when)}`} sub={goes ? tr('Tap the button when you leave, so {f} can follow you.', { f }) : b.mode === 'shop' ? tr('{f} comes to you. Tap the button when you start.', { f }) : tr('Tap the button when you start, so {f} knows.', { f })} />
    ) : (
      <Hero icon="calendar" title={tr('Booked for {when}', { when: whenText(b.when) })} sub={goes ? tr('{f} will let you know when leaving.', { f }) : b.mode === 'shop' ? tr('You go to {f}. Ask for the exact address by chat or call.', { f }) : tr('You work together online. {f} will let you know when starting.', { f })} />
    );
  else if (b.state === 'onway') {
    top = (
      <>
        {map ? (
          <View style={{ marginHorizontal: 16, marginTop: 16, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: t.line }}>
            <RouteMap from={workerAt || dest!} to={dest || workerAt!} live={workerAt} name={W ? db.user.name || tr('You') : P(b.worker).name} photo={W ? db.user.avatar : P(b.worker).photo} height={200} />
            {b.eta ? (
              <View style={{ position: 'absolute', left: 12, top: 12, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: t.card }}>
                <T s={14} w={8}>
                  {W ? tr('{f} sees you · {eta} min', { f, eta: b.eta }) : tr('Arrives in {eta} min', { eta: b.eta })}
                </T>
              </View>
            ) : null}
          </View>
        ) : null}
        {map ? (
          <View style={{ paddingTop: 16, paddingHorizontal: 20 }}>
            <T s={24} w={8} ls={-0.5}>
              {W ? tr('On your way to {f}', { f }) : tr('{f} is on the way', { f })}
            </T>
            <T s={14} c={t.muted} style={{ marginTop: 4 }}>
              {W ? b.area || tr('{f} can follow you on the map', { f }) : b.eta ? tr('About {eta} min away{x}', { eta: b.eta, x: fresh != null && fresh > 90 ? tr(' · seen {round} min ago', { round: Math.round(fresh / 60) }) : '' }) : tr('You’ll get a message on arrival.')}
            </T>
          </View>
        ) : (
          <Hero icon="pin" title={W ? tr('On your way to {f}', { f }) : tr('{f} is on the way', { f })} sub={W ? b.area || tr('Call or message if you can’t find the place.') : b.eta ? tr('About {eta} min away', { eta: b.eta }) : tr('You’ll get a message on arrival.')} />
        )}
      </>
    );
    if (!W)
      act = (
        <Info icon="shield">
          {tr('Your job code is')} <T s={14} w={8} ls={2}>{pinOf(b.id)}</T>. {tr('Give it to {f} on arrival.', { f })}
        </Info>
      );
  } else if (b.state === 'working')
    top = (
      <View style={{ alignItems: 'center', paddingTop: 16, paddingHorizontal: 24 }}>
        <Pulse>
          <Face name={W ? db.user.name || tr('You') : o.name} photo={W ? db.user.avatar : o.photo} size={96} />
        </Pulse>
        <T s={24} w={8} ls={-0.5} center style={{ marginTop: 6 }}>
          {W ? tr('Working') : tr('{f} is working', { f })}
        </T>
        <T s={14} c={t.muted} center style={{ marginTop: 4 }}>{tr('Started at {started}', { started })}</T>
      </View>
    );
  else if (b.state === 'done') {
    top = W ? <Hero red icon="check" title={tr('Waiting for {f}', { f })} sub={tr('You marked the job as done.')} /> : <Hero red icon="check" title={tr('{f} says the job is done', { f })} sub={tr('Check the work, then confirm.')} />;
    act = W ? (
      <Pay title={tr('Collect {price}', { price: money(b.price) })} sub={phoneMoney() ? tr('Cash or Mobile Money, from {f}', { f }) : tr('In cash or by bank transfer, from {f}', { f })} />
    ) : (
      <>
        <Pay title={tr('Pay {f} {price}', { f, price: money(b.price) })} sub={phoneMoney() ? tr('Cash or Mobile Money, straight to {f}', { f }) : tr('In cash or by bank transfer, straight to {f}', { f })} />
        <View style={{ gap: 10, paddingTop: 14, paddingHorizontal: 16 }}>
          <Big testID="tk-confirm" title={tr('Yes, all good')} onPress={() => (confirmDone(b.id), openRate(b.id, () => router.replace(`/thanks?b=${b.id}` as any)))} />
          <Ghost testID="tk-problem" title={tr('Not yet, something’s wrong')} onPress={() => openProblem(b.id)} />
        </View>
      </>
    );
  } else {
    top = <Hero red icon="check" title={tr('Job complete')} sub={W ? tr('{f} confirmed. Agreed price: {price}.', { f, price: money(b.price) }) : tr('Agreed price: {price}. Pay {f} directly if you haven’t yet.', { price: money(b.price), f })} />;
    act = (
      <View style={{ gap: 10, paddingTop: 16, paddingHorizontal: 16 }}>
        {b.reviewed ? (
          <T s={14} c={t.muted} center>{tr('Thanks for your review.')}</T>
        ) : (
          <Big testID="tk-rate" title={tr('Rate {f}', { f })} onPress={() => openRate(b.id, () => router.replace((W ? `/wclosed?b=${b.id}` : `/thanks?b=${b.id}`) as any))} />
        )}
        {!W ? <Ghost title={tr('Book {f} again', { f })} onPress={() => openBook({ worker: oid, need: b.title, service: b.service })} /> : null}
      </View>
    );
  }

  // the worker's one next step, on a bar at the bottom
  const next: { title: string; run: () => Promise<any>; testID: string } | null = !W
    ? null
    : b.state === 'booked'
      ? goes
        ? { title: tr('I’m leaving now'), run: () => wStart(b.id), testID: 'tk-start' }
        : { title: tr('Start the job'), run: () => wBegin(b.id), testID: 'tk-begin' }
      : b.state === 'onway'
        ? { title: tr('I’ve arrived'), run: () => wArrive(b.id), testID: 'tk-arrive' }
        : b.state === 'working'
          ? { title: tr('The job is done'), run: () => wDone(b.id), testID: 'tk-done' }
          : null;
  const details: [string, string][] = ([
    [tr('Job'), b.title],
    [tr('When'), whenText(b.when)],
    [tr('Price'), /\d/.test(b.price) ? `${money(b.price)} · ${W ? tr('{f} pays you directly', { f }) : tr('you pay {f} directly', { f })}` : tr(b.price)],
    [tr('Where'), where],
  ] as [string, string][]).filter((x) => !!x[1]);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 16, paddingBottom: (next ? 0 : ins.bottom) + 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
          <Round testID="tk-back" icon="back" label={tr('Back')} onPress={goBack} />
          <T s={16} w={8}>
            {W ? tr('Job for {f}', { f }) : tr('Your job')}
          </T>
          <Round testID="tk-chat" icon="chat" label={tr('Message {f}', { f })} onPress={() => openChat(oid)} />
        </View>
        {b.log.issue && b.state === 'working' ? (
          <Info icon="flag">{W ? tr('{f} reported a problem. Sort it out together, then mark the job done again.', { f }) : tr('You reported a problem. {f} has been told and will come back to finish.', { f })}</Info>
        ) : null}
        {top}
        <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 16, marginTop: 20 }}>
          {steps.map(([key, name], j) => {
            const label = tr(name);
            const on = j <= idx;
            return (
              <View key={key} style={{ flex: 1 }} accessibilityLabel={`${label}${j < idx ? tr(', done') : j === idx ? tr(', now') : ''}`}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: on ? BRAND : t.line }} />
                <T s={12} w={7} c={on ? t.text : t.muted} lines={1} style={{ marginTop: 6 }}>
                  {label}
                </T>
              </View>
            );
          })}
        </View>
        {act}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('{name}’s profile', { name: o.name })} onPress={() => (tap(), W ? undefined : router.push(`/profile/${oid}` as any))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
            <Face name={o.name} photo={o.photo} size={48} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <T s={15} w={8} lines={1} style={{ flexShrink: 1 }}>
                  {o.name}
                </T>
                {o.verified ? <GIcon name="tick" size={15} /> : null}
              </View>
              <T s={13} c={t.muted} lines={1} style={{ marginTop: 2 }}>
                {W ? [o.crate ? tr('{crate} ★ as a client', { crate: o.crate.toFixed(1) }) : '', tr('Client')].filter(Boolean).join(' · ') : [theirRating, theirRows.some((r) => r.service && r.reviews > 0) ? '' : tr(b.service || o.role)].filter(Boolean).join(' · ')}
              </T>
            </View>
          </Pressable>
          {callsAvailable() ? <Round testID="tk-call" icon="phone" label={tr('Call {f}', { f })} plain bg={RED} color="#ffffff" onPress={() => startCall(oid, 'voice')} /> : null}
          <Round icon="chat" label={tr('Message {f}', { f })} plain bg={t.card2} onPress={() => openChat(oid)} />
        </View>
        <View style={{ marginHorizontal: 16, marginTop: 10, paddingVertical: 4, paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
          {details.map(([label, value], j) => (
            <View key={label} style={{ paddingVertical: 12, borderBottomWidth: j < details.length - 1 ? 1 : 0, borderBottomColor: t.line }}>
              <T s={12} w={7} c={t.muted}>
                {label}
              </T>
              <T s={15} w={7} style={{ marginTop: 2 }}>
                {value}
              </T>
            </View>
          ))}
        </View>
        {b.state !== 'confirmed' ? (
          <View style={{ alignItems: 'center', paddingTop: 10 }}>
            <Link
              testID="tk-share"
              icon="share"
              title={tr('Share this job with someone you trust')}
              color="text"
              w={6}
              onPress={() =>
                void Share.share({ message: tr('My getit job: {title}, {when}{x}. With {name}{x2}.', { title: b.title, when: whenText(b.when), x: where ? ', ' + where : '', name: o.name, x2: W ? tr(' (client)') : ` (${tr(o.role)})` }) }).catch(() => {})
              }
            />
          </View>
        ) : null}
        {b.state === 'booked' || (!W && b.state === 'onway') ? (
          <View style={{ alignItems: 'center' }}>
            <Link testID="tk-cancel" title={tr('Cancel job')} color="danger" onPress={() => openCancel(b.id)} />
          </View>
        ) : null}
      </ScrollView>
      {next ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: ins.bottom + 16, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
          <Big testID={next.testID} title={next.title} loading={busy} onPress={() => run(next.run)} />
        </View>
      ) : null}
    </View>
  );
}
