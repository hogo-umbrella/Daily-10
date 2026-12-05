import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { Field } from '@/components/Field';
import { DeleteSheet, FaintRow, MenuHeader, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { menu, notifyChanged, useDataVersion, useTodayKey } from '@/data';
import type { ResolutionWithHabits } from '@/data/menuRepo';
import { findMenuSection } from '@/lib/menu';
import { deleteResolutionText, habitRhythmShort, resolutionSubtitle } from '@/lib/resolutions';
import { colors, fonts, layout } from '@/theme';

type NameSheet = { mode: 'new' } | { mode: 'rename'; id: string; name: string };

/** Menu → Resolutions and habits (App-Menu second phone, App-Resolution-Add, App-Resolution-Change). */
export default function Resolutions() {
  const today = useTodayKey();
  const version = useDataVersion();
  const all = useMemo(() => {
    void version;
    return menu.listResolutions();
  }, [version]);
  const shown = [...all.filter((r) => r.status === 'active'), ...all.filter((r) => r.status === 'paused')];
  const setAside = all.filter((r) => r.status === 'not_this_year');

  const [nameSheet, setNameSheet] = useState<NameSheet | null>(null);
  const [draft, setDraft] = useState('');
  const [change, setChange] = useState<ResolutionWithHabits | null>(null);
  const [askDelete, setAskDelete] = useState<ResolutionWithHabits | null>(null);

  const openName = (s: NameSheet) => {
    setDraft(s.mode === 'rename' ? s.name : '');
    setNameSheet(s);
  };
  const saveName = () => {
    const v = draft.trim();
    if (!v || !nameSheet) return;
    if (nameSheet.mode === 'new') menu.addResolution(v, today);
    else menu.renameResolution(nameSheet.id, v);
    setNameSheet(null);
    notifyChanged();
  };
  // One sheet at a time: open the next once the current one has slid away.
  const after = (fn: () => void) => setTimeout(fn, 320);

  const setStatus = (id: string, status: 'active' | 'paused' | 'not_this_year') => {
    menu.setResolutionStatus(id, status, today);
    notifyChanged();
  };

  const desc = findMenuSection('resolutions')?.description;

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll} showsVerticalScrollIndicator={false}>
        <MenuHeader title="Resolutions and habits" description={desc} />
        {shown.length === 0 ? (
          <View style={{ paddingTop: 8 }}>
            <Text style={styles.empty}>No resolutions yet.</Text>
            <FaintRow label="Add a resolution" height={52} borderTop borderBottom onPress={() => openName({ mode: 'new' })} />
          </View>
        ) : (
          <>
            {shown.map((r, i) => (
              <View key={r.id} style={i > 0 && { marginTop: 2 }}>
                {r.status === 'paused' ? (
                  <View style={styles.head}>
                    <View style={styles.pausedName}>
                      <Text style={[styles.resName, { color: colors.mutedStrong }]}>{r.name}</Text>
                      <Text style={styles.pausedLabel}>Paused</Text>
                    </View>
                    <Pressable
                      onPress={() => setStatus(r.id, 'active')}
                      accessibilityRole="button"
                      accessibilityLabel={`Resume ${r.name}`}
                      style={styles.side}
                    >
                      <Text style={styles.resume}>Resume</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.head}>
                    <Text style={styles.resName} accessibilityRole="header">
                      {r.name}
                    </Text>
                    <Pressable
                      onPress={() => setChange(r)}
                      accessibilityRole="button"
                      accessibilityLabel={`Change ${r.name}`}
                      hitSlop={{ left: 12 }}
                      style={styles.side}
                    >
                      <Text style={styles.changeLink}>Change…</Text>
                    </Pressable>
                  </View>
                )}
                {r.habits.map((h) => {
                  const greyed = r.status === 'paused' || h.status === 'paused';
                  const rhythm = habitRhythmShort(h);
                  const value = r.status === 'paused' ? rhythm : h.status === 'paused' ? 'paused ›' : `${rhythm} ›`;
                  return (
                    <Pressable
                      key={h.id}
                      disabled={r.status === 'paused'}
                      onPress={() => router.push(`/menu/habit?id=${h.id}` as Href)}
                      accessibilityRole="button"
                      accessibilityLabel={`${h.card_text}, ${h.status === 'paused' ? 'paused' : rhythm}`}
                      style={({ pressed }) => [styles.habit, pressed && { opacity: 0.6 }]}
                    >
                      <Text style={[styles.habitName, greyed && styles.greyName]} numberOfLines={1}>
                        {h.card_text}
                      </Text>
                      <Text style={[styles.habitValue, greyed && { color: colors.placeholder }]}>{value}</Text>
                    </Pressable>
                  );
                })}
                {r.status === 'active' ? (
                  <FaintRow
                    label="Add a habit"
                    indent={16}
                    height={44}
                    borderTop
                    borderColor={colors.cardLine}
                    onPress={() => router.push(`/menu/habit?resolution=${r.id}` as Href)}
                  />
                ) : null}
              </View>
            ))}
            <View style={{ flex: 1, minHeight: 24 }} />
            <FaintRow label="Add a resolution" onPress={() => openName({ mode: 'new' })} />
          </>
        )}
        {setAside.length ? (
          <>
            {shown.length === 0 ? <View style={{ flex: 1 }} /> : null}
            <Pressable
              onPress={() => router.push('/menu/not-this-year' as Href)}
              accessibilityRole="button"
              accessibilityLabel={`Not this year, ${setAside.length}`}
              style={({ pressed }) => [styles.notThisYear, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.notThisYearText}>Not this year</Text>
              <Text style={styles.habitValue}>{setAside.length} ›</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>

      <Sheet visible={!!nameSheet} onClose={() => setNameSheet(null)} style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle} accessibilityRole="header">
            {nameSheet?.mode === 'rename' ? 'Rename' : 'New resolution'}
          </Text>
          <Pressable onPress={() => setNameSheet(null)} accessibilityRole="button" style={styles.side}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        <Field
          label="What do you want this year?"
          value={draft}
          onChangeText={setDraft}
          autoFocus
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          onSubmitEditing={saveName}
          keyboardType="default"
        />
        <PrimaryButton label={nameSheet?.mode === 'rename' ? 'Save' : 'Add resolution'} onPress={saveName} />
      </Sheet>

      <Sheet visible={!!change} onClose={() => setChange(null)} style={styles.changeSheet} accessibilityLabel={change?.name}>
        {change ? (
          <>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} accessibilityRole="header">
                {change.name}
              </Text>
              <Pressable
                onPress={() => {
                  const c = change;
                  setChange(null);
                  after(() => openName({ mode: 'rename', id: c.id, name: c.name }));
                }}
                accessibilityRole="button"
                accessibilityLabel={`Rename ${change.name}`}
                style={styles.side}
              >
                <Text style={styles.rename}>Rename…</Text>
              </Pressable>
            </View>
            <Text style={styles.subtitle}>{resolutionSubtitle(change.habits.length)}</Text>
            <ChangeRow
              label="Pause"
              note="Stops for now, resume any time"
              onPress={() => {
                setStatus(change.id, 'paused');
                setChange(null);
              }}
            />
            <ChangeRow
              label="Not this year"
              note="Kept aside; bring it back any time"
              onPress={() => {
                setStatus(change.id, 'not_this_year');
                setChange(null);
              }}
            />
            <ChangeRow
              label="Delete…"
              note="Gone, with its habits"
              danger
              onPress={() => {
                const c = change;
                setChange(null);
                after(() => setAskDelete(c));
              }}
            />
            <View style={styles.endLine} />
          </>
        ) : null}
      </Sheet>

      <DeleteSheet
        visible={!!askDelete}
        title={`Delete ${askDelete?.name ?? ''}?`}
        text={deleteResolutionText(askDelete?.habits.length ?? 0)}
        note="Only want a break? Choose Pause or Not this year."
        confirmLabel={`Delete ${askDelete?.name ?? ''}`}
        onCancel={() => setAskDelete(null)}
        onConfirm={() => {
          if (askDelete) menu.deleteResolution(askDelete.id, today);
          setAskDelete(null);
          notifyChanged();
        }}
      />
    </Screen>
  );
}

function ChangeRow({ label, note, danger, onPress }: { label: string; note: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={note}
      style={({ pressed }) => [styles.changeRow, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.changeLabel, danger && { color: colors.delete }]}>{label}</Text>
      <Text style={styles.changeNote}>{note}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.ui400, fontSize: 15, lineHeight: 22, color: colors.ink, paddingBottom: 12 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pausedName: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexShrink: 1 },
  pausedLabel: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  resName: { fontFamily: fonts.serif500, fontSize: 19, color: colors.ink, flexShrink: 1 },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  changeLink: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  resume: { fontFamily: fonts.ui600, fontSize: 14, color: colors.green },
  habit: {
    minHeight: 44,
    paddingLeft: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardLine,
  },
  habitName: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  greyName: { fontFamily: fonts.ui500, color: colors.placeholder },
  habitValue: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  notThisYear: {
    minHeight: 48,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  notThisYearText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink },
  sheet: { paddingTop: 16, gap: 14 },
  changeSheet: { paddingTop: 16, gap: 0 },
  sheetHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetTitle: { flexShrink: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  close: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  rename: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  subtitle: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong, paddingBottom: 8 },
  changeRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  changeLabel: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  changeNote: { flexShrink: 1, fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, textAlign: 'right' },
  endLine: { borderTopWidth: 1, borderTopColor: colors.hairline },
});
