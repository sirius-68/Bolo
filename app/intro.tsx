import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../src/data/db';
import { hasArea, markStarted, setMode } from '../src/g/data';
import { GIcon } from '../src/g/icons';
import { openSignIn } from '../src/g/signin';
import { useG } from '../src/g/theme';
import { Big, Link, Lockup, Screen, T } from '../src/g/ui';
import { isFr, setLang, tr } from '../src/logic/lang';

/** The opening screen: what getit is, in one look, and one button. Looking needs no account. */
export default function Intro() {
  const t = useG();
  const ins = useSafeAreaInsets();
  const start = () => {
    setMode('hire');
    markStarted();
    // people near you: ask where "near" is, once, with a word about why
    router.replace((hasArea() ? '/find' : '/where') as any);
  };
  return (
    <Screen style={{ paddingHorizontal: 24, paddingBottom: 28 + ins.bottom }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Link testID="intro-lang" title={isFr() ? 'English' : 'Français'} color={t.muted} onPress={() => setLang(isFr() ? 'en' : 'fr')} />
        <Link testID="intro-signin" title={tr('Sign in')} onPress={() => openSignIn({ then: () => router.replace('/find' as any) })} />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 32 }}>
        <View style={{ marginBottom: 40 }}>
          <Lockup mark={92} word={74} gap={16} />
        </View>
        <T s={31} w={8} lh={1.15} ls={-0.8} center style={{ paddingHorizontal: 6 }}>{tr('Find a good worker\nin seconds')}</T>
        <T s={17} w={7} lh={1.45} center style={{ maxWidth: 310, marginTop: 20 }}>
          {tr('Leaky tap? Torn dress? Lights out?')}
          {'\n'}
          <T s={17} w={8} lh={1.45} c={t.accent}>{tr('Just say it, and getit.')}</T>
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 18 }}>
        <View style={{ marginTop: 1 }}>
          <GIcon name="shield" size={20} color={t.muted} />
        </View>
        <T s={13} lh={1.5} c={t.muted} style={{ flex: 1 }}>{tr('No account needed to look. getit uses your area to show people near you, and asks for your number only when you contact someone.')}</T>
      </View>
      <Big testID="intro-continue" title={tr('Continue')} onPress={start} />
      <Link
        testID="intro-work"
        title={tr('I offer a skill · get work')}
        color={t.text}
        h={48}
        style={{ marginTop: 8 }}
        onPress={() => {
          db.user.bizOnly = false;
          router.push('/wland' as any);
        }}
      />
    </Screen>
  );
}
