import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { Field } from '@/components/Field';
import { DayCircles, DeleteSheet, GroupLabel, MenuHeader } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { Switch } from '@/components/Switch';
import { menu, notifyChanged, useTodayKey } from '@/data';
import {
  blankHabitDraft,
  draftFromHabit,
  draftProblem,
  onCardLabel,
  type HabitDraft,
} from '@/lib/resolutions';
import type { RhythmType } from '@/lib/types';
import { cardShadow, colors, fonts, layout } from '@/theme';

const RHYTHMS: { key: RhythmType; label: string }[] = [
  { key: 'daily', label: 'Every day' },
  { key: 'times_per_week', label: 'Times a week' },
  { key: 'set_days', label: 'Set days' },
];

/**
 * A habit: its name and how often (App-Menu third and fourth phone, App-Resolution-Add fourth).
 * `?id=` changes a habit; `?resolution=` adds one. `&from=today` when opened from the habit sheet.
 */
export default function HabitScreen() {
  const today = useTodayKey();
  const { id, resolution, from, suggest } = useLocalSearchParams<{
    id?: string;
    resolution?: string;
    from?: string;
    /** Okido 16 ("Adjust" in the weekly review): a lower number of days a week, filled in, not saved. */
    suggest?: string;
  }>();
  const [habit] = useState(() => (id ? menu.getHabit(id) : null));
  const [resolutionName] = useState(() =>
    habit ? habit.resolutionName : resolution ? (menu.getResolution(resolution)?.name ?? '') : '',
  );
  const [draft, setDraft] = useState<HabitDraft>(() => {
    if (!habit) return blankHabitDraft();
    const d = draftFromHabit(habit);
    const n = Number(suggest);
    return Number.isInteger(n) && n >= 1 && n <= 6 ? { ...d, rhythm_type: 'times_per_week', times_per_week: n } : d;
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const [addingChoice, setAddingChoice] = useState(false);
  const [newChoice, setNewChoice] = useState('');
  const choiceRef = useRef<ComponentRef<typeof TextInput>>(null);

  const isNew = !habit;
  const backLabel = from === 'today' ? 'Today' : from === 'review' ? 'Habit review' : 'Resolutions and habits';
  const set = (patch: Partial<HabitDraft>) => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const save = () => {
    const p = draftProblem(draft);
    if (p) {
      setProblem(p);
      return;
    }
    if (habit) menu.updateHabit(habit.id, draft, today);
    else if (resolution) menu.addHabit(resolution, draft, today);
    notifyChanged();
    router.back();
  };

  const addChoice = () => {
    const v = newChoice.trim();
    if (!v) {
      setAddingChoice(false);
      return;
    }
    set({ choices: [...draft.choices, { text: v, time: null }] });
    setNewChoice('');
    // Keep the keyboard open for the next choice.
    setTimeout(() => choiceRef.current?.focus(), 30);
  };

  if (id && !habit) {
    return (
      <Screen>
        <MenuHeader title="Habit" back={backLabel} />
        <Text style={styles.problem}>This habit is no longer there.</Text>
      </Screen>
    );
  }

  const name = draft.card_text.trim() || (isNew ? 'Your habit' : habit!.card_text);

  return (
    <Screen bottomInset>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <MenuHeader
            title={isNew ? 'New habit' : 'Habit'}
            back={backLabel}
            description={resolutionName ? `For your resolution ${resolutionName}` : undefined}
          />
          <View style={{ height: 6 }} />
          <Field
            label="Name, as it shows on your card"
            value={draft.card_text}
            onChangeText={(t) => set({ card_text: t })}
            autoFocus={isNew}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            keyboardType="default"
          />
          <View style={{ height: 18 }} />
          <GroupLabel>How often</GroupLabel>
          <View style={styles.segments}>
            {RHYTHMS.map((r) => {
              const on = draft.rhythm_type === r.key;
              return (
                <Pressable
                  key={r.key}
                  onPress={() => set({ rhythm_type: r.key })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.segment, on && styles.segmentOn]}
                >
                  <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{r.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {draft.rhythm_type === 'times_per_week' ? (
            <View style={styles.stepper}>
              <StepButton
                label="−"
                a11y="One fewer"
                disabled={draft.times_per_week <= 1}
                onPress={() => set({ times_per_week: Math.max(1, draft.times_per_week - 1) })}
              />
              <Text style={styles.count} accessibilityLabel={`${draft.times_per_week} times a week`}>
                {draft.times_per_week}
              </Text>
              <StepButton
                label="+"
                a11y="One more"
                disabled={draft.times_per_week >= 7}
                onPress={() => set({ times_per_week: Math.min(7, draft.times_per_week + 1) })}
              />
              <Text style={styles.stepNote}>times a week</Text>
            </View>
          ) : null}
          {draft.rhythm_type === 'set_days' ? (
            <View style={{ marginTop: 12 }}>
              <DayCircles
                selected={draft.weekdays}
                onToggle={(d) =>
                  set({ weekdays: draft.weekdays.includes(d) ? draft.weekdays.filter((x) => x !== d) : [...draft.weekdays, d] })
                }
              />
            </View>
          ) : null}
          <View style={{ height: 18 }} />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Choose what it is each day</Text>
            <Switch
              value={draft.needs_choice}
              onChange={(v) => set({ needs_choice: v })}
              accessibilityLabel="Choose what it is each day"
            />
          </View>
          {draft.needs_choice ? (
            <View>
              {draft.choices.map((c, i) => (
                <View key={i} style={styles.choiceRow}>
                  <TextInput
                    value={c.text}
                    onChangeText={(t) => set({ choices: draft.choices.map((x, j) => (j === i ? { ...x, text: t } : x)) })}
                    onEndEditing={() => {
                      // An emptied choice is removed.
                      if (!draft.choices[i]?.text.trim()) set({ choices: draft.choices.filter((_, j) => j !== i) });
                    }}
                    returnKeyType="done"
                    autoCapitalize="sentences"
                    selectionColor={colors.green}
                    accessibilityLabel={`Choice ${i + 1}`}
                    accessibilityHint="Empty it to remove the choice"
                    style={styles.choiceInput}
                  />
                </View>
              ))}
              {addingChoice ? (
                <View style={styles.choiceRow}>
                  <TextInput
                    ref={choiceRef}
                    value={newChoice}
                    onChangeText={setNewChoice}
                    autoFocus
                    placeholder="Add a choice"
                    placeholderTextColor={colors.placeholder}
                    returnKeyType="done"
                    submitBehavior="submit"
                    onSubmitEditing={addChoice}
                    onBlur={() => {
                      if (newChoice.trim()) addChoice();
                      setAddingChoice(false);
                    }}
                    autoCapitalize="sentences"
                    selectionColor={colors.green}
                    accessibilityLabel="Add a choice"
                    style={styles.choiceInput}
                  />
                </View>
              ) : (
                <Pressable
                  onPress={() => setAddingChoice(true)}
                  accessibilityRole="button"
                  style={styles.choiceRow}
                >
                  <Text style={styles.faint}>Add a choice</Text>
                </Pressable>
              )}
              <View style={{ height: 14 }} />
            </View>
          ) : (
            <View style={{ height: 18 }} />
          )}
          <GroupLabel>{onCardLabel(draft)}</GroupLabel>
          <View style={styles.preview} accessible accessibilityLabel={`On your card: ${name}`}>
            <View style={styles.previewLine}>
              <View style={styles.circle} />
              <Text style={styles.previewText} numberOfLines={1}>
                {name}
              </Text>
              {draft.needs_choice ? <Text style={styles.choose}>Choose</Text> : null}
            </View>
          </View>
          <View style={{ flex: 1, minHeight: 24 }} />
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <PrimaryButton label={isNew ? 'Add habit' : 'Save'} onPress={save} />
          {habit ? (
            <View style={styles.bottomRow}>
              <Pressable
                onPress={() => {
                  menu.setHabitStatus(habit.id, habit.status === 'paused' ? 'active' : 'paused', today);
                  notifyChanged();
                  router.back();
                }}
                accessibilityRole="button"
                style={styles.side}
              >
                <Text style={styles.pause}>{habit.status === 'paused' ? 'Resume this habit' : 'Pause this habit'}</Text>
              </Pressable>
              <Pressable onPress={() => setAskDelete(true)} accessibilityRole="button" style={styles.side}>
                <Text style={styles.delete}>Delete…</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <DeleteSheet
        visible={askDelete}
        title={`Delete ${habit?.card_text ?? ''}?`}
        text="Every day you ticked it is deleted too. This cannot be undone."
        note="Only want a break? Choose Pause this habit."
        confirmLabel={`Delete ${habit?.card_text ?? ''}`}
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          if (habit) menu.deleteHabit(habit.id, today);
          setAskDelete(false);
          notifyChanged();
          setTimeout(() => router.back(), 280);
        }}
      />
    </Screen>
  );
}

function StepButton({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled }}
      style={[styles.step, disabled && { opacity: 0.35 }]}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingBottom: 4 },
  segments: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    height: 48,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.green, borderColor: colors.green },
  segmentText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  segmentTextOn: { fontFamily: fonts.ui600, color: colors.card },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  step: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontFamily: fonts.ui400, fontSize: 20, color: colors.ink },
  count: { minWidth: 28, textAlign: 'center', fontFamily: fonts.ui600, fontSize: 19, color: colors.ink, fontVariant: ['tabular-nums'] },
  stepNote: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchLabel: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  choiceRow: { minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: colors.cardLine },
  choiceInput: { minHeight: 44, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, padding: 0 },
  faint: { fontFamily: fonts.ui400, fontSize: 15, color: colors.placeholder },
  preview: {
    backgroundColor: colors.card,
    borderRadius: 4,
    paddingHorizontal: 20,
    ...cardShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  previewLine: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: colors.muted },
  previewText: { flex: 1, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink },
  choose: { fontFamily: fonts.ui600, fontSize: 14, color: colors.green, textDecorationLine: 'underline' },
  problem: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, paddingBottom: 8 },
  bottomRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  pause: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  delete: { fontFamily: fonts.ui600, fontSize: 14, color: colors.delete },
});
