/* Joining to offer a skill, step 1 of 3: the work you do best. */
import React, { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyAvoid } from '../src/g/keyboard';
import { CATS } from '../src/data/catalog';
import { GIcon } from '../src/g/icons';
import { RED, ft, useG } from '../src/g/theme';
import { Big, Pill, StepBar, T } from '../src/g/ui';
import { Top } from '../src/g/parts';
import { titleOf } from '../src/g/data';
import { confirm } from '../src/g/notice';
import { applyWorkerDraft, tradesLike, workerDraft } from '../src/g/worker';
import { db } from '../src/data/db';
import { goBack } from '../src/g/touch';
import { tr } from '../src/logic/lang';

export default function W1() {
  const t = useG();
  const ins = useSafeAreaInsets();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const d = workerDraft();
  const [text, setText] = useState(tr(edit ? db.user.skills[0] || '' : d.skill));
  const q = text.trim();
  const exact = CATS.find(([c]) => c.toLowerCase() === q.toLowerCase() || tr(c).toLowerCase() === q.toLowerCase())?.[0] || null;
  const list = tradesLike(q);
  const hint = !q || exact ? tr('Popular skills') : list.length ? tr('Did you mean one of these?') : tr('Not in our list? No problem. We’ll use “{title}”.', { title: titleOf(q) });
  // at least three letters, so "Dr" can't slip through as a skill
  const ok = q.length >= 3;
  const next = () => {
    if (!ok) return;
    d.skill = exact || titleOf(q);
    d.trade = exact;
    if (edit) {
      // changing the main skill from the profile: how you work stays as it is
      const a = (db.PR.area || {}) as any;
      d.ways = Array.isArray(a.ways) && a.ways.length ? a.ways : ['go'];
      d.range = Number(a.radius) >= 50 ? 0 : Number(a.radius) || 5;
      const was = db.user.skills[0] || '';
      const n = (db.PR.services || []).filter((x) => x && x.skill && !x.draft).length;
      const save = () => (applyWorkerDraft(), goBack());
      // a new main skill takes the old one's services with it: say so first
      if (was && was !== (d.trade || d.skill) && n)
        return confirm({
          title: tr('Change your main skill to {skill}?', { skill: d.skill }),
          text: tr('Your {n} {was} {x} your profile, and you stop getting {was2} requests. Ratings you already have stay, under the services they were for.', { n, was: was.toLowerCase(), x: n === 1 ? tr('service and its price leave') : tr('services and their prices leave'), was2: was.toLowerCase() }),
          ok: tr('Change skill'),
          cancel: tr('Keep {skill}', { skill: was }),
          onOk: save,
        });
      return save();
    }
    router.push('/w2' as any);
  };
  return (
    <KeyAvoid style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1, paddingTop: ins.top + 16, paddingHorizontal: 20 }}>
        {edit ? <Top pad={0} /> : <StepBar on={1} total={3} onBack={() => (router.canGoBack() ? router.back() : router.replace('/wland' as any))} />}
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
          <T s={28} w={8} lh={1.15} ls={-0.6} style={{ marginTop: 26, marginBottom: 6 }}>{tr('What’s your main skill?')}</T>
          <T s={15} lh={1.45} c={t.muted} style={{ marginBottom: 16 }}>{tr('Type the work you do most, or tap one below. Next you choose the services you do under it.')}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, paddingHorizontal: 16, borderRadius: 18, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
            <GIcon name="search" size={20} color={t.muted} />
            <TextInput
              testID="w1-input"
              accessibilityLabel={tr('Your main skill')}
              value={text}
              onChangeText={setText}
              placeholder={tr('e.g. driver, nurse, baker')}
              placeholderTextColor={t.muted}
              selectionColor={RED}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={next}
              maxLength={40}
              maxFontSizeMultiplier={1.3}
              style={[ft(17, 7, t.text), { flex: 1, minWidth: 0, height: 56, paddingVertical: 0, lineHeight: undefined }]}
            />
          </View>
          <T s={13} w={7} c={t.muted} style={{ marginTop: 20, marginBottom: 10 }}>
            {hint}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {list.map((c) => (
              <Pill key={c} testID={`w1-${c}`} label={c} on={exact === c} onPress={() => setText(exact === c ? '' : tr(c))} />
            ))}
          </View>
        </ScrollView>
        <Big testID="w1-continue" title={ok ? (edit ? tr('Save') : tr('Continue')) : q ? tr('A little more…') : tr('Type or pick your skill')} quiet={!ok} onPress={next} style={{ marginBottom: ins.bottom + 28, marginTop: 8 }} />
      </View>
    </KeyAvoid>
  );
}
