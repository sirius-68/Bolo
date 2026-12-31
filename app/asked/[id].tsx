/* Asking several workers for a price: one plain line says where things stand and what you can do,
   and it stays true while you wait. The request is underneath, to change or cancel. */
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../src/lib/supabase';
import { useLive } from '../../src/logic/live';
import { P, fname, postById } from '../../src/logic/core';
import { refreshPosts } from '../../src/logic/server';
import { closeJob } from '../../src/logic/work';
import { areaLabel, findWorkers, localWorkers, low, money, plural, whenText } from '../../src/g/data';
import { GIcon } from '../../src/g/icons';
import { confirm } from '../../src/g/notice';
import { LogoDot, Pulse, Halo, Top } from '../../src/g/parts';
import { openBook, openRequest } from '../../src/g/sheets';
import { GOOD, RED, useG } from '../../src/g/theme';
import { goBack, tap } from '../../src/g/touch';
import { Link, T } from '../../src/g/ui';
import { tr } from '../../src/logic/lang';

type Act = { label: string; run: () => void; main?: boolean };

export default function Asked() {
  useLive();
  const t = useG();
  const ins = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const po = postById(id);
  const trade = po?.cat || '';
  const [near, setNear] = useState<number | null>(() => (trade ? localWorkers(trade).length || null : null));
  const [keep, setKeep] = useState(false);
  // how many workers were really told (they are asked a few at a time; some switched job alerts off)
  const [told, setTold] = useState<number | null>(null);
  const [, tick] = useState(0);
  // who could answer, and fresh offers while this screen is open
  useEffect(() => {
    let live = true;
    if (trade) void findWorkers(trade).then((r) => live && setNear(r.ids.length));
    const count = () => id && !String(id).startsWith('tmp_') && void supabase.rpc('request_told', { p_post: id }).then(({ data, error }) => live && !error && typeof data === 'number' && setTold(data));
    void refreshPosts();
    count();
    // nobody answered after a few minutes: more workers are asked (the server decides whether it is time)
    const more = () => id && !String(id).startsWith('tmp_') && !(postById(id)?.offerList || []).length && void supabase.rpc('request_ask_more', { p_post: id }).then(({ data }) => live && data && count());
    const x = setInterval(() => (void refreshPosts(), more(), count(), tick((n) => n + 1)), 20000);
    return () => {
      live = false;
      clearInterval(x);
    };
  }, [trade]);
  if (!po)
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: ins.top + 16 }}>
        <Top close />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 }}>
          <T s={20} w={8} center>{tr('This request is closed')}</T>
          <T s={15} c="muted" center>{tr('Someone was booked, or it was cancelled.')}</T>
        </View>
      </View>
    );
  const many = plural(trade || 'Worker');
  const one = (trade || 'worker').toLowerCase();
  const offers = po.offerList || [];
  const mins = po.at ? (Date.now() - po.at) / 60000 : 0;
  const callSomeone = () => router.push(`/workers?trade=${encodeURIComponent(trade)}&need=${encodeURIComponent(po.title || '')}${po.service ? `&service=${encodeURIComponent(po.service)}` : ''}` as any);
  let st: { good?: boolean; title: string; sub: string; acts: Act[] };
  if (offers.length) {
    // the lowest price so far, said as that (the offers screen sorts by best match, soonest or price)
    const best = offers.map((o, i) => ({ o, i })).sort((a, b) => (parseInt(a.o.price.replace(/[^\d]/g, ''), 10) || 9e9) - (parseInt(b.o.price.replace(/[^\d]/g, ''), 10) || 9e9))[0];
    const who = fname(P(best.o.by).name);
    st = {
      good: true,
      title: offers.length > 1 ? tr('Lowest so far: {who}, {price}', { who, price: money(best.o.price) }) : tr('{who} offered {price}', { who, price: money(best.o.price) }),
      sub: tr('Can come {when}. {x}', { when: low(whenText(best.o.when)), x: offers.length > 1 ? tr('{length} offers so far.', { length: offers.length }) : tr('Still asking the others.') }),
      acts: [
        { label: tr('Book {who}', { who }), main: true, run: () => openBook({ worker: best.o.by, need: po.title || '', service: po.service, postId: po.id, offer: best.i }) },
        { label: offers.length > 1 ? tr('See {length} offers', { length: offers.length }) : tr('See the offer'), run: () => router.push(`/offers/${po.id}` as any) },
      ],
    };
  } else if (near === 0 || (told === 0 && mins > 1))
    st = {
      title: tr('No {many} on getit near you yet', { many }),
      sub: keep ? tr('OK. Your request stays open, and we’ll tell you the moment someone who offers this joins.') : tr('Your request stays open. Still need a {one}?', { one }),
      acts: keep ? [] : [{ label: tr('Yes, keep it open'), main: true, run: () => setKeep(true) }, { label: tr('Change details'), run: () => openRequest({ trade, need: po.title || '', postId: po.id }) }],
    };
  else if (mins > 12)
    st = {
      title: tr('No one’s free yet'),
      sub: keep ? tr('OK, still asking. We’ll tell you the moment someone answers.') : tr('{x} {have} your request. Still need a {one}?', { x: told ? `${told} ${told === 1 ? one : many}` : tr('The {many} nearby', { many }), have: told === 1 ? 'has' : 'have', one }),
      acts: keep ? [{ label: tr('Call someone'), run: callSomeone }] : [{ label: tr('Keep waiting'), main: true, run: () => setKeep(true) }, { label: tr('Call someone'), run: callSomeone }, { label: tr('Change time'), run: () => openRequest({ trade, need: po.title || '', postId: po.id }) }],
    };
  else st = { title: told ? tr('Asked {told} {x} near you', { told, x: told === 1 ? one : many }) : tr('Asking {many} near you', { many }), sub: told && near && near > told ? tr('The best-fitting ones first; more are asked if they don’t answer. We’ll update you here. You can close getit.') : tr('We’ll update you here as they answer. You can close getit.'), acts: [] };
  const cancel = () =>
    confirm({
      title: tr('Cancel this request?'),
      text: offers.length ? tr('The workers who sent a price are told.') : tr('Workers stop seeing it.'),
      ok: tr('Cancel request'),
      cancel: tr('Keep it'),
      danger: true,
      onOk: () => {
        closeJob(po.id);
        goBack();
      },
    });
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: ins.top + 16, paddingHorizontal: 20, paddingBottom: ins.bottom + 28 }}>
      <Top close pad={0} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
        {st.good ? (
          <Halo size={220} core={116} color="#ff3b1f">
            <LogoDot size={116} />
          </Halo>
        ) : (
          <Pulse size={220} core={116} rings={2} period={2400}>
            <LogoDot size={116} />
          </Pulse>
        )}
        <View testID="asked-status" accessibilityRole="summary" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 12, alignSelf: 'stretch', padding: 16, borderRadius: 22, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
          <View style={{ width: 22, height: 22, marginTop: 1, alignItems: 'center', justifyContent: 'center' }}>
            {st.good ? <View style={{ position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: GOOD, opacity: 0.22 }} /> : null}
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: st.good ? GOOD : RED }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T s={17} w={8} lh={1.3}>
              {st.title}
            </T>
            <T s={14} lh={1.45} c="muted" style={{ marginTop: 4 }}>
              {st.sub}
            </T>
            {st.acts.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                {st.acts.map((a) => (
                  <Pressable key={a.label} testID={`asked-act-${a.label}`} accessibilityRole="button" onPress={() => (tap(), a.run())} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: a.main ? RED : t.line, backgroundColor: a.main ? RED : 'transparent', justifyContent: 'center' }}>
                    <T s={14} w={7} c={a.main ? '#ffffff' : t.text}>
                      {a.label}
                    </T>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      </View>
      <View style={{ padding: 16, borderRadius: 22, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T s={16} w={8} lines={2} style={{ flex: 1 }}>
            {po.title}
          </T>
          <Link testID="asked-edit" title={tr('Edit')} h={36} onPress={() => openRequest({ trade, need: po.title || '', postId: po.id })} style={{ paddingHorizontal: 8 }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <GIcon name="clock" size={16} color={t.muted} />
          <T s={14} c="muted">
            {whenText(po.when) || tr('Any time')}
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <GIcon name="pin" size={16} color={t.muted} />
          <T s={14} c="muted">
            {tr(po.area || areaLabel())}
          </T>
        </View>
      </View>
      <Link testID="asked-cancel" title={tr('Cancel request')} color="text" h={48} style={{ marginTop: 12 }} onPress={cancel} />
    </View>
  );
}
