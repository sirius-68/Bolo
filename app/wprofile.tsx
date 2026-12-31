/* Your profile, as a worker: how full it is, and each part one tap away. */
import React from 'react';
import { RatingsByService, scopeOf, useServiceRatings } from '../src/g/ratings';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../src/data/db';
import { bump, useLive } from '../src/logic/live';
import { cityLabel } from '../src/logic/core';
import { pickImage } from '../src/logic/media';
import { myStats } from '../src/logic/server';
import { areaLabel, hasArea } from '../src/g/data';
import { GIcon } from '../src/g/icons';
import { Card, SwitchCard, Top } from '../src/g/parts';
import { openArea } from '../src/g/sheets';
import { RED, useG } from '../src/g/theme';
import { tap } from '../src/g/touch';
import { Face, Link, MenuRow, T } from '../src/g/ui';
import { Way, workLine } from '../src/g/worker';
import { myWorkPhotos } from './wphotos';
import { tr } from '../src/logic/lang';
import { distText } from '../src/logic/money';

export default function WProfile() {
  useLive();
  const t = useG();
  const ins = useSafeAreaInsets();
  const a = (db.PR.area || {}) as any;
  const ways: Way[] = Array.isArray(a.ways) ? a.ways : [];
  const range = Number(a.radius) >= 50 ? 0 : Number(a.radius) || 5;
  const services = (db.PR.services || []).filter((s) => s && s.skill && !s.draft);
  const priced = services.filter((s) => +s.price > 0).length;
  const photos = myWorkPhotos().length;
  const id = db.PR.docs.id;
  const st: any = (myStats as any)?.() || {};
  const rating = Number(st.rating) || 0;
  const reviews = Number(st.reviews) || 0;
  // what the one number is made of: per service, so the line under my name says what it covers
  const byService = useServiceRatings('me');
  const scope = scopeOf(byService, reviews);
  const listedNames = services.filter((s) => s.pub !== false).map((s) => s.skill);
  const done = [!!db.user.avatar, services.length > 0, photos > 0, id === 'verified' || id === 'review', ways.length > 0, hasArea()];
  const pct = Math.round((40 + (60 * done.filter(Boolean).length) / done.length) / 5) * 5;
  const how = [ways.includes('go') ? (range ? tr('Visits up to {far}', { far: distText(range, true) }) : tr('Visits across {x}', { x: cityLabel() || tr('the city') })) : '', ways.includes('come') ? tr('Own shop') : '', ways.includes('online') ? tr('Online') : ''].filter(Boolean).join(' · ');
  const photo = async () => {
    const p = await pickImage({ square: true });
    if (p) {
      db.user.avatar = p;
      bump();
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 16, paddingHorizontal: 20, paddingBottom: ins.bottom + 28 }}>
        <Top pad={0} right={<Link testID="wprofile-edit" title={tr('Edit work')} onPress={() => router.push('/w1?edit=1' as any)} style={{ paddingHorizontal: 12 }} />} />
        <T s={28} w={8} ls={-0.6} style={{ marginTop: 18, marginBottom: 14 }}>{tr('Your profile')}</T>
        <Card r={22} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable testID="wprofile-photo" accessibilityRole="button" accessibilityLabel={db.user.avatar ? tr('Change your photo') : tr('Add your photo')} onPress={() => (tap(), void photo())}>
            <Face name={db.user.name || tr('You')} photo={db.user.avatar} size={64} />
            <View style={{ position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: RED, borderWidth: 2, borderColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
              <GIcon name="camera" size={13} color="#ffffff" />
            </View>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T s={18} w={8} lines={1}>
              {db.user.name || tr('You')}
            </T>
            <T s={13} c="muted" style={{ marginTop: 2 }}>
              {workLine({ skill: db.user.skills[0] || 'No skill yet', ways, range }, hasArea() ? areaLabel() : '')}
            </T>
            <T s={13} w={7} c="accent" style={{ marginTop: 6 }}>
              {reviews ? `${rating.toFixed(1)} ★ ${scope}${byService.some((r) => r.service && r.reviews > 0) ? ` · ${tr('{n} {ratings}', { n: reviews, ratings: reviews === 1 ? 'rating' : 'ratings' })}` : ''}` : tr('New on getit · no ratings yet')}
            </T>
          </View>
        </Card>
        <Card pad={0} style={{ marginTop: 14, paddingVertical: 14, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 }}>
            <T s={15} w={8}>{tr('Profile {pct}% done', { pct })}</T>
            <T s={13} c="muted">{tr('Clients trust full profiles')}</T>
          </View>
          <View style={{ height: 8, marginTop: 10, borderRadius: 4, backgroundColor: t.card2 }}>
            <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: RED }} />
          </View>
        </Card>
        <View style={{ marginTop: 8 }}>
          <MenuRow testID="wprofile-prices" label={tr('Services and prices')} value={!services.length ? tr('None chosen yet') : `${tr('{n} {services}', { n: services.length, services: services.length === 1 ? 'service' : 'services' })}${priced === services.length ? '' : a.afterSee ? tr(' · price after a look') : priced ? tr(' · {priced} with a price', { priced }) : tr(' · no prices yet')}`} onPress={() => router.push('/wprices' as any)} />
          <MenuRow testID="wprofile-photos" label={tr('Photos of your work')} value={photos ? tr('{n} {photos}', { n: photos, photos: photos === 1 ? 'photo' : 'photos' }) : tr('None yet')} onPress={() => router.push('/wphotos' as any)} />
          <MenuRow testID="wprofile-id" label={tr('ID check')} value={id === 'verified' ? tr('Checked') : id === 'review' ? tr('Checking') : tr('Not done yet')} onPress={() => router.push('/wid' as any)} />
          <MenuRow testID="wprofile-how" label={tr('How you work')} value={how || tr('Not set yet')} onPress={() => router.push('/w2?edit=1' as any)} />
          <MenuRow testID="wprofile-area" label={tr('Your area')} value={hasArea() ? areaLabel() : tr('Choose')} onPress={() => openArea()} />
        </View>
        {byService.some((r) => r.reviews > 0) ? (
          <Card pad={0} style={{ marginTop: 14, paddingVertical: 10, paddingHorizontal: 16 }}>
            <T s={15} w={8} style={{ marginTop: 4 }}>{tr('Your ratings by service')}</T>
            <T s={13} lh={1.45} c="muted" style={{ marginTop: 2, marginBottom: 4 }}>{tr('Clients see these, and which service each rating was for.')}</T>
            <RatingsByService rows={byService} listed={listedNames} />
          </Card>
        ) : null}
        <SwitchCard
          testID="wprofile-urgent"
          title={tr('I take urgent jobs')}
          sub={tr('“As soon as possible” requests ring on your phone')}
          on={a.urgent !== false}
          onChange={(v) => {
            db.PR.area = { ...db.PR.area, urgent: v } as any;
            bump();
          }}
          style={{ marginTop: 16 }}
        />
      </ScrollView>
    </View>
  );
}
