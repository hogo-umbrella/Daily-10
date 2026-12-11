import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { Field } from '@/components/Field';
import { DoneBar, EndLine, FaintRow, GroupLabel, MenuHeader, MenuRow, SwipeLeftRow, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { UndoBar } from '@/components/UndoBar';
import { useReducedMotion } from '@/components/useReducedMotion';
import { menu, notifyChanged, useDataVersion } from '@/data';
import type { Birthday } from '@/data/menuRepo';
import { findMenuSection } from '@/lib/menu';
import { todayKey } from '@/lib/dates';
import { birthdayText, checkBirthYear, dayInput, MONTH_CHIPS, validBirthday, yearInput } from '@/lib/reminders';
import { colors, fonts, layout } from '@/theme';

let undoSeq = 0;
type Edit = { id?: string; name: string; day: string; month: number | null; year: string };

/**
 * Menu → Birthdays: name and date (and an optional birth year, for the age); tap to change; swipe
 * left to delete (App-Menu seventh phone). Birthdays Claude added say "from Claude".
 */
export default function Birthdays() {
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const list = useMemo(() => {
    void version;
    return menu.listBirthdays();
  }, [version]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [dayFocused, setDayFocused] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ key: number; message: string; b: Birthday } | null>(null);
  const clear = useCallback(() => setUndo(null), []);

  const open = (e: Edit) => {
    setProblem(null);
    setEdit(e);
  };

  const save = () => {
    if (!edit) return;
    const name = edit.name.trim();
    const day = Number(edit.day);
    if (!name) return setProblem('Write a name.');
    if (!edit.month) return setProblem('Pick a month.');
    if (!validBirthday(day, edit.month)) return setProblem(`${MONTH_CHIPS[edit.month - 1]} has no day ${edit.day || '0'}.`);
    const year = checkBirthYear(edit.year, day, edit.month, todayKey());
    if (typeof year === 'string') return setProblem(year);
    menu.saveBirthday({ id: edit.id, name, day, month: edit.month, birthYear: year });
    setEdit(null);
    notifyChanged();
  };

  const remove = (b: Birthday) => {
    const gone = menu.deleteBirthday(b.id);
    notifyChanged();
    if (gone) setUndo({ key: ++undoSeq, message: `${b.name}'s birthday deleted`, b: gone });
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Birthdays" description={findMenuSection('birthdays')?.description} />
        <View style={{ height: 4 }} />
        {list.map((b) => (
          <SwipeLeftRow
            key={b.id}
            id={b.id}
            actionLabel="Delete"
            onAction={() => remove(b)}
            openId={openId}
            setOpenId={setOpenId}
            reduced={reduced}
          >
            <MenuRow
              title={b.name}
              subtitle={b.fromClaude ? 'from Claude' : undefined}
              value={b.birthYear ? `${birthdayText(b.day, b.month)} ${b.birthYear}` : birthdayText(b.day, b.month)}
              chevron={false}
              onPress={() =>
                openId
                  ? setOpenId(null)
                  : open({ id: b.id, name: b.name, day: String(b.day), month: b.month, year: b.birthYear ? String(b.birthYear) : '' })
              }
            />
          </SwipeLeftRow>
        ))}
        {list.length ? <EndLine /> : null}
        <FaintRow label="Add a birthday" onPress={() => open({ name: '', day: '', month: null, year: '' })} />
      </ScrollView>
      {undo ? (
        <View style={styles.undo}>
          <UndoBar
            key={undo.key}
            message={undo.message}
            onUndo={() => {
              menu.restoreBirthday(undo.b);
              notifyChanged();
              setUndo(null);
            }}
            onTimeout={clear}
          />
        </View>
      ) : null}

      <Sheet visible={!!edit} onClose={() => setEdit(null)} style={styles.sheet} accessibilityLabel="Birthday">
        {edit ? (
          <>
            <View style={styles.head}>
              <Text style={styles.title} accessibilityRole="header">
                {edit.id ? 'Birthday' : 'New birthday'}
              </Text>
              <Pressable onPress={() => setEdit(null)} accessibilityRole="button" style={styles.side}>
                <Text style={styles.close}>Close</Text>
              </Pressable>
            </View>
            <Field
              label="Name"
              value={edit.name}
              onChangeText={(t) => setEdit({ ...edit, name: t })}
              autoFocus={!edit.id}
              autoCapitalize="words"
              returnKeyType="next"
              submitBehavior="blurAndSubmit"
              keyboardType="default"
            />
            <View style={styles.dayRow}>
              <View style={{ width: 96 }}>
                <Field
                  label="Day"
                  value={edit.day}
                  onChangeText={(t) => setEdit({ ...edit, day: dayInput(t) })}
                  keyboardType="number-pad"
                  maxLength={2}
                  onFocus={() => setDayFocused(true)}
                  onBlur={() => setDayFocused(false)}
                />
              </View>
              <View style={{ width: 150 }}>
                <Field
                  label="Year (optional)"
                  value={edit.year}
                  onChangeText={(t) => setEdit({ ...edit, year: yearInput(t) })}
                  keyboardType="number-pad"
                  maxLength={4}
                  onFocus={() => setDayFocused(true)}
                  onBlur={() => setDayFocused(false)}
                />
              </View>
            </View>
            <View>
              <GroupLabel>Month</GroupLabel>
              <View style={styles.months} accessibilityRole="radiogroup">
                {MONTH_CHIPS.map((m, i) => {
                  const on = edit.month === i + 1;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => setEdit({ ...edit, month: i + 1 })}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      style={[styles.month, on && styles.monthOn]}
                    >
                      <Text style={[styles.monthText, on && styles.monthTextOn]}>{m}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {problem ? <Text style={styles.problem}>{problem}</Text> : null}
            <PrimaryButton label={edit.id ? 'Save' : 'Add birthday'} onPress={save} />
            {dayFocused ? <DoneBar /> : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  undo: { position: 'absolute', left: 20, right: 20, bottom: 34 },
  sheet: { paddingTop: 16, gap: 14 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  close: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  dayRow: { flexDirection: 'row', gap: 12 },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  month: {
    width: '14.6%',
    flexGrow: 1,
    minHeight: 44,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthOn: { backgroundColor: colors.green, borderColor: colors.green },
  monthText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  monthTextOn: { fontFamily: fonts.ui600, color: colors.card },
  problem: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
});
