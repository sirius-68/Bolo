/* A job request, as a worker sees it: what, who, when, roughly where. Send a price, or ask a question first. */
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../../src/data/db';
import { useLive } from '../../src/logic/live';
import { P, fname, kmOf, postById } from '../../src/logic/core';
import { kmFromMe, loadPost, refreshPosts } from '../../src/logic/server';
import { withdrawOffer } from '../../src/logic/work';
import { agentAnswer } from '../../src/g/agent';
import { amount, money, whenText } from '../../src/g/data';
import { openChat } from '../../src/g/nav';
import { confirm, toast } from '../../src/g/notice';
import { Card, Details, Hint, Kicker, Top } from '../../src/g/parts';
import { openOffer } from '../../src/g/sheets';
import { withAccount } from '../../src/g/signin';
import { useG } from '../../src/g/theme';
import { Big, Face, Ghost, Round, T } from '../../src/g/ui';
import { tr } from '../../src/logic/lang';
import { curOf, distText, readPrice } from '../../src/logic/money';

export default function WRequest() {
  useLive();
  const t = useG();
  const ins = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const po = postById(id);
  const [answering, setAnswering] = useState(false);
  useEffect(() => {
    if (id && !postById(id)) void loadPost(id);
    // fresh on opening: an offer of mine may have a question waiting ("can you do it for 5,000?")
    else void refreshPosts();
    // while it is open: the answer to my offer, or the agent's question, shows without leaving the screen
    const timer = setInterval(() => db.myOffers[id] && db.myOffers[id].state !== 'acc' && void refreshPosts(), 12000);
    return () => clearInterval(timer);
  }, [id]);
  if (!po)
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: ins.top + 16 }}>
        <Top />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 }}>
          <T s={20} w={8} center>{tr('This job is no longer open')}</T>
          <T s={15} c="muted" center>{tr('Someone was booked, or the client cancelled it.')}</T>
        </View>
      </View>
    );
  const c = P(po.client || '');
  const f = fname(c?.name || tr('The client'));
  const online = po.type === 'online' || /online/i.test(po.area || '');
  const kmTxt = !online && po.coord ? distText(kmOf(kmFromMe(po.coord[0], po.coord[1]))) : '';
  const cur = curOf(po);
  const mine = db.myOffers[po.id];
  const photo = po.photos?.[0];
  const taken = po.status === 'booked' || po.status === 'closed' || !!po.booked;
  const viaAgent = po.agent === '1';
  // the getit agent asked whether the client's budget works (once; my price stays unless I say yes)
  const ask = mine && mine.state !== 'acc' && !taken ? mine.ask : undefined;
  const answer = async (yes: boolean) => {
    if (!mine?.id || answering) return;
    setAnswering(true);
    const err = await agentAnswer(mine.id, yes);
    await refreshPosts();
    setAnswering(false);
    toast(err || (yes ? tr('Your price is now {price}. {f} is told.', { price: money(ask!, cur), f }) : tr('You keep {price}. {f} still sees your offer.', { price: money(mine.price), f })));
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 16, paddingBottom: 24 }}>
        <Top />
        <View style={{ paddingTop: 14, paddingHorizontal: 20 }}>
          <Kicker>{[po.urgent ? tr('Urgent job') : tr('New job'), online ? tr('online') : kmTxt].filter(Boolean).join(' · ')}</Kicker>
          <T s={28} w={8} lh={1.15} ls={-0.6} style={{ marginTop: 4, marginBottom: 2 }}>
            {po.title || tr(po.cat || 'Job')}
          </T>
          <T s={14} c="muted">{tr('Posted {x}{x2}', { x: po.time === 'now' ? 'just now' : po.time, x2: po.offers ? tr(' · {offers} {offers2} so far', { offers: po.offers, offers2: po.offers === 1 ? 'offer' : 'offers' }) : '' })}</T>
        </View>
        {c?.name ? (
          <Card pad={0} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14 }}>
            <Face name={c.name} photo={c.photo} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <T s={15} w={8} lines={1}>
                {c.name}
              </T>
              <T s={13} c="muted" lines={1}>
                {[c.crate ? tr('{crate} ★ as a client ({creviews} {workers})', { crate: c.crate.toFixed(1), creviews: c.creviews, workers: c.creviews === 1 ? 'worker' : 'workers' }) : c.hires ? tr('Not rated yet as a client') : tr('New on getit'), c.hires ? tr('{hires} {jobs} booked', { hires: c.hires, jobs: c.hires === 1 ? 'job' : 'jobs' }) : ''].filter(Boolean).join(' · ')}
              </T>
            </View>
          </Card>
        ) : null}
        {po.text ? (
          <T s={15} lh={1.55} style={{ marginTop: 16, marginHorizontal: 20 }}>
            {po.text}
          </T>
        ) : null}
        {photo ? <Image source={{ uri: photo.replace(/^uri:/, '') }} style={{ height: 190, marginHorizontal: 16, marginTop: 14, borderRadius: 20, backgroundColor: t.card2 }} contentFit="cover" /> : null}
        <Details
          style={{ marginHorizontal: 16, marginTop: 12 }}
          rows={[
            [tr('When'), whenText(po.when) || tr('Any time')],
            [tr('Where'), online ? tr('Online{x}', { x: c?.area ? tr(' · {f} is in {area}', { f, area: c.area }) : '' }) : [tr(po.area || ''), kmTxt].filter(Boolean).join(' · ') || tr('Near you'), online ? tr('You work together by chat and calls on getit') : tr('You get the exact place by chat or call once you’re booked')],
            // handled by the agent: a budget may exist, but workers name their own price first
            [tr('Budget'), (readPrice(po.budget)?.n || 0) > 0 ? money(po.budget) : viaAgent ? tr('Not shown. Name your own price') : tr('{f} hasn’t set a price', { f })],
            ...(po.service ? ([[tr('Kind of job'), tr(po.service)]] as [string, string][]) : []),
          ]}
        />
        {viaAgent ? (
          <Hint icon="shield" style={{ marginHorizontal: 20, marginTop: 14 }}>{tr('getit is collecting offers for {f} and compares price, time and your record for this kind of job. If your price is above {f2}’s budget, you are asked once whether the budget works.', { f, f2: f })}</Hint>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: ins.bottom + 24, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
        {ask ? (
          <View testID="wreq-ask" style={{ padding: 14, marginBottom: 12, borderRadius: 20, borderWidth: 1, borderColor: t.accent, backgroundColor: t.card }}>
            <T s={15} w={8} lh={1.35}>{tr('Can you do it for {price}?', { price: money(ask, cur) })}</T>
            <T s={13} lh={1.45} c="muted" style={{ marginTop: 4 }}>{tr('That is {f}’s budget. You offered {price}{x}. Say yes and your price becomes {price2}; say no and your offer stays as it is.', { f, price: money(mine!.price), x: amount(mine!.price) > ask ? tr(', {price} more', { price: money(amount(mine!.price) - ask, cur) }) : '', price2: money(ask, cur) })}</T>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Big testID="wreq-ask-yes" title={tr('Yes, {price}', { price: money(ask, cur) })} h={48} loading={answering} style={{ flex: 1 }} onPress={() => void answer(true)} />
              <Ghost testID="wreq-ask-no" title={tr('Keep my price')} style={{ flex: 1, height: 48, borderRadius: 24 }} onPress={() => void answer(false)} />
            </View>
          </View>
        ) : null}
        {mine ? (
          <T s={14} w={7} c="accent" center style={{ marginBottom: 10 }}>{tr('Your offer: {price} · {when} · {x}', { price: money(mine.price), when: whenText(mine.when), x: mine.state === 'acc' ? 'accepted' : tr('waiting for {f}', { f }) })}</T>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {taken && !mine ? (
            <Ghost title={tr('Someone else was chosen')} style={{ flex: 1, height: 56, borderRadius: 28 }} />
          ) : mine ? (
            <Ghost testID="wreq-withdraw" title={tr('Take back my offer')} style={{ flex: 1, height: 56, borderRadius: 28 }} onPress={() => confirm({ title: tr('Take back your offer?'), text: tr('{f} will no longer see it.', { f }), ok: tr('Take it back'), danger: true, onOk: () => withdrawOffer(po.id) })} />
          ) : (
            <Big testID="wreq-price" title={tr('Send your price')} style={{ flex: 1 }} onPress={() => withAccount(tr('send your price'), () => openOffer({ postId: po.id }))} />
          )}
          <Round testID="wreq-chat" icon="chat" label={tr('Message {f}', { f })} size={56} plain bg={t.card2} onPress={() => po.client && openChat(po.client)} />
        </View>
      </View>
    </View>
  );
}
