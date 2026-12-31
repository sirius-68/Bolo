/* A worker's profile as a client sees it: who they are, what they charge, their work, what clients said. */
import React, { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../data/db';
import { useLive } from '../logic/live';
import { P, aboutOf, fname, has, profileRaw } from '../logic/core';
import { loadPerson } from '../logic/server';
import { startCall } from '../logic/calls';
import { toggleSave } from '../logic/work';
import { openChat } from './nav';
import { openPhoto } from './notice';
import { openBook } from './sheets';
import { tap } from './touch';
import { withAccount } from './signin';
import { kmText } from './data';
import { RatingsByService, scopeOf, useServiceRatings } from './ratings';
import { GIcon } from './icons';
import { RED, useG } from './theme';
import { Big, Face, Round, Screen, T } from './ui';
import { tr } from '../logic/lang';
import { distText, known, money } from '../logic/money';

/** "from €50" for a listed service; "Ask" when no price was given. */
function priceOf(x: any): string {
  const n = typeof x.price === 'number' ? x.price : +String(x.price || '').replace(/[^\d]/g, '') || 0;
  return n > 0 ? tr('from {price}', { price: money(n, known(x.cur)) }) : tr('Ask');
}

/** `service`: the service the person looking needs (from their request), so that one's rating comes first. */
export function WorkerProfile({ id, service }: { id: string; service?: string }) {
  useLive();
  const t = useG();
  const ins = useSafeAreaInsets();
  // fresh numbers, bio and reviews every time the profile opens
  useEffect(() => {
    void loadPerson(id);
  }, [id]);
  const p = P(id);
  const f = fname(p.name);
  const saved = has(db.saved, id);
  const about = aboutOf(id);
  const prices: [string, string][] = ((profileRaw(id)?.services || []) as any[]).filter((x) => x && x.pub !== false && !x.draft && x.skill).map((x) => [String(x.skill), priceOf(x)]);
  // photos they shared of their work
  const photos = db.POSTS.filter((x) => x.by === id && x.kind !== 'request')
    .flatMap((x) => [x.src, ...(x.photos || [])])
    .filter((u): u is string => typeof u === 'string' && u.startsWith('uri:'))
    .slice(0, 9);
  const reviews = db.REVIEWS[id] || [];
  // what the rating is made of: one line per service (see ratings.tsx)
  const byService = useServiceRatings(id);
  const total = byService.reduce((a, r) => a + r.reviews, 0) || +p.reviews || 0;
  const scope = scopeOf(byService, total);
  const listedNames = prices.map(([n]) => n);
  const where = [p.role !== 'Member' ? tr(p.role) : '', p.area, kmText(p) ? tr('{kmText} away', { kmText: kmText(p) }) : ''].filter(Boolean).join(' · ');
  // how they work, as they said when joining (older profiles have none of this, and show nothing)
  const ar = (profileRaw(id)?.area || {}) as { ways?: string[]; radius?: number };
  const ways = Array.isArray(ar.ways) ? ar.ways : [];
  const how = [ways.includes('go') ? (ar.radius && ar.radius < 50 ? tr('Comes to you, up to {far}', { far: distText(ar.radius, true) }) : tr('Comes to you')) : '', ways.includes('come') ? tr('Has a shop') : '', ways.includes('online') ? tr('Works online') : ''].filter(Boolean).join(' · ');
  const stat = (value: string, label: string) => (
    <View style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 16, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, alignItems: 'center' }}>
      <T s={17} w={8}>
        {value}
      </T>
      <T s={12} c={t.muted} center style={{ marginTop: 2 }}>
        {label}
      </T>
    </View>
  );
  const h2 = (text: string, gap = 6) => (
    <T s={17} w={8} style={{ marginTop: 24, marginBottom: gap }}>
      {text}
    </T>
  );
  return (
    <Screen top={0}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16 }}>
          <Round testID="profile-back" icon="back" label={tr('Back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/find' as any))} />
          <Pressable
            testID="profile-save"
            accessibilityRole="button"
            accessibilityLabel={saved ? tr('Remove {f} from saved', { f }) : tr('Save {f}', { f })}
            accessibilityState={{ selected: saved }}
            onPress={() => (tap(), withAccount(tr('save {f}', { f }), () => toggleSave(id)))}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
          >
            <GIcon name="heart" size={20} color={saved ? RED : t.text} fill={saved ? RED : 'none'} />
          </Pressable>
        </View>
        <View style={{ alignItems: 'center', paddingHorizontal: 20, paddingTop: 6 }}>
          <Face name={p.name} photo={p.photo} size={96} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
            <T s={24} w={8} lh={1.25} ls={-0.5} center lines={2} style={{ flexShrink: 1 }}>
              {p.name}
            </T>
            {p.verified ? (
              <View accessible accessibilityLabel={tr('ID checked by getit')}>
                <GIcon name="tick" size={20} />
              </View>
            ) : null}
          </View>
          {where ? (
            <T s={14} c={t.muted} center style={{ marginTop: 4 }}>
              {where}
            </T>
          ) : null}
          {how ? (
            <T s={13} w={7} c={t.accent} center style={{ marginTop: 6 }}>
              {how}
            </T>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 18 }}>
          {/* someone who only hires: what workers said about them as a client (never shown as a rating of work) */}
          {p.client ? (
            <>
              {stat(p.crate ? `${p.crate.toFixed(1)} ★` : tr('New'), tr('As a client'))}
              {stat(String(p.creviews || 0), p.creviews === 1 ? tr('Rating from a worker') : tr('Ratings from workers'))}
              {stat(String(p.hires || 0), tr('Jobs booked'))}
            </>
          ) : (
            <>
          {/* the one number says what it covers: "for all 3 services", never just "Rating" */}
          {stat(p.rate ? `${p.rate.toFixed(1)} ★` : tr('New'), p.rate ? (scope ? scope.charAt(0).toUpperCase() + scope.slice(1) : tr('Rating')) : tr('No ratings yet'))}
          {stat(String(total), total === 1 ? tr('Rating') : tr('Ratings'))}
          {stat(String(p.jobs || 0), tr('Jobs done'))}
            </>
          )}
        </View>
        <View style={{ paddingHorizontal: 20 }}>
          {about.bio ? (
            <>
              {h2(tr('About'))}
              <T s={15} lh={1.55}>
                {about.bio}
              </T>
            </>
          ) : null}
          {!p.client && (byService.some((r) => r.reviews > 0) || listedNames.length > 1) ? (
            <>
              {h2(tr('Ratings by service'), 2)}
              <T s={13} lh={1.45} c={t.muted} style={{ marginBottom: 4 }}>
                {p.rate ? (total === 1 ? tr('{rate} ★ comes from 1 rating. Here is what it was for.', { rate: p.rate.toFixed(1) }) : tr('{rate} ★ is the average of all {total} ratings. Here is what each was for.', { rate: p.rate.toFixed(1), total })) : tr('{f} has no ratings yet.', { f })}
              </T>
              <RatingsByService rows={byService} listed={listedNames} focus={service} />
            </>
          ) : null}
          {prices.length ? (
            <>
              {h2(tr('What {f} does', { f }), 4)}
              {prices.map(([name, price], i) => (
                <View key={name + i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: t.line }}>
                  <T s={15} style={{ flex: 1 }}>
                    {tr(name)}
                  </T>
                  <T s={15} w={8}>
                    {price}
                  </T>
                </View>
              ))}
            </>
          ) : null}
          {photos.length ? (
            <>
              {h2(tr('Photos of past work'), 10)}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {photos.map((u, i) => (
                  <Pressable key={u + i} accessibilityRole="imagebutton" accessibilityLabel={tr('Photo {x} of {f}’s work', { x: i + 1, f })} onPress={() => openPhoto(u)} style={{ width: '31.5%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: t.card2 }}>
                    <Image source={{ uri: u.slice(4) }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={120} />
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          {!p.client ? (
            <>
          {h2(tr('What clients said · {x}', { x: reviews.length || total }), 10)}
          {reviews.length ? (
            <View style={{ gap: 10 }}>
              {reviews.map((r, i) => (
                <View key={i} style={{ padding: 14, borderRadius: 18, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <T s={14} w={8} lines={1} style={{ flexShrink: 1 }}>
                      {r.name}
                    </T>
                    <T s={12} c={t.muted}>
                      {tr(r.time)}
                    </T>
                  </View>
                  <T s={13} w={7} c={t.accent} style={{ marginTop: 4 }}>
                    {[`${r.stars} ★`, tr(r.service || ''), ...(r.tags || []).map((x) => tr(x))].filter(Boolean).join(' · ')}
                  </T>
                  {r.text ? (
                    <T s={14} lh={1.5} style={{ marginTop: 6 }}>
                      {r.text}
                    </T>
                  ) : null}
                </View>
              ))}
            </View>
          ) : (
            <T s={14} lh={1.5} c={t.muted}>{tr('No reviews yet. {x}', { x: p.jobs ? tr('{f} has done {jobs} {jobs2} on getit, not rated yet.', { f, jobs: p.jobs, jobs2: p.jobs === 1 ? 'job' : 'jobs' }) : tr('{f} is new on getit.', { f }) })}</T>
          )}
          <Pressable testID="profile-book" accessibilityRole="button" onPress={() => (tap(), openBook({ worker: id, need: '', service }))} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.tabOn, alignItems: 'center', justifyContent: 'center' }}>
              <GIcon name="calendar" size={20} color={t.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T s={15} w={8}>{tr('Already agreed with {f}?', { f })}</T>
              <T s={13} c={t.muted}>{tr('Book the job so you can both follow it')}</T>
            </View>
            <GIcon name="chev" size={18} color={t.muted} />
          </Pressable>
            </>
          ) : (
            <T s={14} lh={1.5} c={t.muted} style={{ marginTop: 24 }}>{tr('{f} uses getit to find workers. {x}', { f, x: p.creviews ? tr('Workers who did a job for {f} gave {crate} ★ on average.', { f, crate: p.crate?.toFixed(1) }) : tr('No worker has rated them yet.') })}</T>
          )}
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 + ins.bottom, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
        <Big testID="profile-call" icon="phone" title={tr('Call {f}', { f })} style={{ flex: 1 }} onPress={() => withAccount(tr('call {f}', { f }), () => void startCall(id, 'voice'))} />
        <Round testID="profile-chat" icon="chat" label={tr('Message {f}', { f })} size={56} bg={t.card2} plain onPress={() => openChat(id)} />
      </View>
    </Screen>
  );
}
