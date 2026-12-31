/* The "you" sheet: hiring or working (the switch on top), your account, your area, notifications, dark mode. */
import React from 'react';
import { prefOn } from '../logic/notify';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { db } from '../data/db';
import { useLive } from '../logic/live';
import { logout } from '../logic/account';
import { fname } from '../logic/core';
import { openWhatsNew } from '../logic/whatsnew';
import { areaLabel, forgetStarted, hasArea, setMode, working } from './data';
import { confirm } from './notice';
import { openAccount, openArea, openHelp, openNotifs, openSaved } from './sheets';
import { legalReady, openLegal } from '../logic/legal';
import { openSignIn } from './signin';
import { getLook, setLook, useG } from './theme';
import { Switch } from './parts';
import { goHome, tap } from './touch';
import { MenuRow, Round, Seg, T, gsheet } from './ui';
import { LANGS, Lang, lang, setLang, tr } from '../logic/lang';
import { refreshChats, refreshNotifs, refreshPosts } from '../logic/server';

/** What the notification switches say, in a word ("On" only when they all are). */
function notifState() {
  const on = (['jobs', 'messages', 'reminders', 'news'] as const).filter((c) => prefOn(c)).length;
  return on === 4 ? tr('On') : on === 0 ? tr('Off') : on === 3 && !prefOn('news') ? tr('On, no news') : tr('Some off');
}
export function openMe() {
  gsheet.show(() => <MeSheet />);
}

/** Close the sheet, then do something once it has slid away. */
const then = (f: () => void) => () => {
  gsheet.close();
  setTimeout(f, 240);
};

function pickLang(l: Lang) {
  if (l === lang()) return;
  setLang(l);
  // lists already loaded say "5 min ago" in the other language: read them again
  if (db.loggedIn) void Promise.all([refreshPosts(), refreshChats(), refreshNotifs()]).catch(() => {});
}

function MeSheet() {
  useLive();
  const t = useG();
  const signed = db.loggedIn;
  const work = working() && signed;
  const name = db.user.name ? fname(db.user.name) : tr('You');
  const saved = (db.saved as string[]).length;
  const dark = getLook() === 'dark';
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <T s={24} w={8} ls={-0.5} lines={1} style={{ flex: 1 }}>
          {name}
        </T>
        <Round testID="me-close" icon="x" label={tr('Close')} bg={t.card2} onPress={() => gsheet.close()} />
      </View>
      {/* what you are here for: hiring or working. Each side has its own home, jobs and inbox. */}
      <T s={13} w={7} c="muted" style={{ marginTop: 12, marginBottom: 8 }}>{tr('You’re using getit to')}</T>
      <Seg
        h={44}
        ids="me-mode"
        items={[
          ['hire', tr('Find a worker')],
          ['work', tr('Get work')],
        ]}
        value={work ? 'work' : 'hire'}
        onChange={(m) => {
          if (m === (work ? 'work' : 'hire')) return;
          gsheet.close();
          setTimeout(() => {
            if (m === 'hire') {
              setMode('hire');
              goHome();
            } else if (signed && db.user.skills.length) {
              setMode('work');
              goHome();
            } else router.push('/wland' as any); // no skill yet: set up as a worker first
          }, 240);
        }}
      />
      {!work && !(signed && db.user.skills.length) ? (
        <T s={12} c="muted" style={{ marginTop: 6 }}>{tr('“Get work” sets you up as a worker: your skill, how you work, your number.')}</T>
      ) : null}
      <View style={{ marginTop: 8 }}>
        {signed ? (
          <MenuRow testID="me-account" label={db.user.name || tr('Your account')} value={work ? tr('Your profile') : tr('Account')} onPress={then(() => (work ? router.push('/wprofile' as any) : openAccount()))} />
        ) : (
          <MenuRow testID="me-signin" label={tr('Sign in')} value={tr('Keep your chats')} onPress={then(() => openSignIn())} />
        )}
        {work ? <MenuRow testID="me-settings" label={tr('Your account')} value={tr('Name, sign-in')} onPress={then(() => openAccount())} /> : null}
        {signed && !work ? <MenuRow testID="me-saved" label={tr('Saved workers')} value={saved ? String(saved) : tr('None yet')} onPress={then(() => openSaved())} /> : null}
        <MenuRow testID="me-area" label={tr('Your area')} value={hasArea() ? areaLabel() : tr('Choose')} onPress={then(() => openArea())} />
        {signed ? <MenuRow testID="me-notifs" label={tr('Notifications')} value={notifState()} onPress={then(() => openNotifs())} /> : null}
        <Pressable testID="me-dark" accessibilityRole="switch" accessibilityState={{ checked: dark }} accessibilityLabel={tr('Dark mode')} onPress={() => (tap(), setLook(dark ? 'light' : 'dark'))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <T s={15} w={8} style={{ flex: 1 }}>{tr('Dark mode')}</T>
          <Switch on={dark} />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <T s={15} w={8} style={{ flex: 1 }}>{tr('Language')}</T>
          <View style={{ width: 196 }}>
            <Seg ids="me-lang" h={40} items={LANGS} value={lang()} onChange={pickLang} />
          </View>
        </View>
        <MenuRow testID="me-new" label={tr('What’s new')} onPress={then(() => openWhatsNew())} />
        <MenuRow testID="me-help" label={tr('Help and feedback')} last={!signed && !legalReady} onPress={then(() => openHelp())} />
        {legalReady ? <MenuRow testID="me-terms" label={tr('Terms of use')} last={false} onPress={then(() => openLegal('terms'))} /> : null}
        {legalReady ? <MenuRow testID="me-privacy" label={tr('Privacy')} last={!signed} onPress={then(() => openLegal('privacy'))} /> : null}
        {signed ? (
          <MenuRow
            testID="me-signout"
            label={tr('Sign out')}
            color={t.danger}
            last
            onPress={then(() =>
              confirm({
                title: tr('Sign out?'),
                text: tr('Your chats and jobs stay in your account. Sign in again to see them.'),
                ok: tr('Sign out'),
                cancel: tr('Stay'),
                danger: true,
                onOk: async () => {
                  await logout();
                  forgetStarted();
                  router.replace('/intro' as any);
                },
              }),
            )}
          />
        ) : null}
      </View>
    </View>
  );
}
