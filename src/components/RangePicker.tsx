import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { addDays, formatDayMonth, formatMonthYear, fromDateKey, shiftMonth } from '@/lib/dates';
import { summaryText, tapRange, type Range } from '@/lib/goodToKnow';
import { daysInMonth } from '@/lib/repeat';
import { clickWords } from '@/lib/webWords';
import { colors, fonts, layout } from '@/theme';
import { PrimaryButton } from './Buttons';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS_SHOWN = 24;

type Props = {
  today: string;
  initial: Range;
  repeatsYearly: boolean;
  onCancel: () => void;
  onDone: (from: string, until: string) => void;
};

/**
 * "When should it show?" (feedback round 1, item 6): From and Until boxes and a scrolling
 * calendar, two months in view, Monday first. Tap the first day, then the last; both ends are
 * dark-green circles with a soft green band between. A third tap starts again.
 */
export function RangePicker({ today, initial, repeatsYearly, onCancel, onDone }: Props) {
  const [range, setRange] = useState<Range>(initial);
  const startKey = initial.from && initial.from < today ? initial.from : today;
  const months = useMemo(() => {
    const [y, m] = startKey.split('-').map(Number);
    return Array.from({ length: MONTHS_SHOWN }, (_, i) => shiftMonth(y, m, i));
  }, [startKey]);
  const untilActive = !!range.from && !range.until;
  const done = range.from && range.until ? { from: range.from, until: range.until } : null;

  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          When should it show?
        </Text>
        <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8} style={styles.side}>
          <Text style={styles.link}>Cancel</Text>
        </Pressable>
      </View>
      <View style={styles.boxes}>
        <Box label="From" value={range.from} active={!untilActive} />
        <Box label="Until" value={range.until} active={untilActive} />
      </View>
      <View>
        <View style={styles.row}>
          {LETTERS.map((l, i) => (
            <View key={i} style={styles.letter}>
              <Text style={styles.letterText}>{l}</Text>
            </View>
          ))}
        </View>
        <ScrollView style={styles.scroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
          {months.map(([y, m]) => (
            <Month key={`${y}-${m}`} year={y} month={m} today={today} range={range} onTap={(k) => setRange(tapRange(range, k))} />
          ))}
        </ScrollView>
      </View>
      <Text style={styles.summary}>{done ? summaryText(done.from, done.until, repeatsYearly) : clickWords(untilActive ? 'Now tap the last day.' : 'Tap the first day.', Platform.OS === 'web')}</Text>
      <PrimaryButton
        label={done ? `Show ${formatDayMonth(done.from)} – ${formatDayMonth(done.until)}` : 'Pick from and until'}
        disabled={!done}
        onPress={() => done && onDone(done.from, done.until)}
      />
    </View>
  );
}

function Box({ label, value, active }: { label: string; value: string | null; active: boolean }) {
  return (
    <View style={[styles.box, active && styles.boxActive]} accessible accessibilityLabel={`${label}: ${value ? formatDayMonth(value) : 'not picked'}`}>
      <Text style={styles.boxLabel}>{label}</Text>
      <Text style={styles.boxValue}>{value ? formatDayMonth(value) : '–'}</Text>
    </View>
  );
}

function Month({ year, month, today, range, onTap }: { year: number; month: number; today: string; range: Range; onTap: (k: string) => void }) {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const lead = (fromDateKey(first).getDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth(year, month) }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const { from, until } = range;
  return (
    <View>
      <Text style={styles.month}>{formatMonthYear(year, month)}</Text>
      {weeks.map((week, wi) => (
        <View key={wi} style={styles.row}>
          {week.map((k, i) => {
            if (!k) return <View key={`e${i}`} style={styles.cell} />;
            const isFrom = k === from;
            const isUntil = k === until;
            const inside = !!from && !!until && k > from && k < until;
            const band = inside || (!!from && !!until && from !== until && (isFrom || isUntil));
            return (
              <Pressable
                key={k}
                onPress={() => onTap(k)}
                accessibilityRole="button"
                accessibilityLabel={formatDayMonth(k)}
                accessibilityState={{ selected: isFrom || isUntil }}
                style={styles.cell}
              >
                {band ? <View style={[styles.band, isFrom && styles.bandFrom, isUntil && styles.bandUntil]} /> : null}
                <View style={[styles.circle, k === today && styles.today, (isFrom || isUntil) && styles.end]}>
                  <Text style={[styles.dayText, (isFrom || isUntil) && styles.endText]}>{Number(k.slice(8))}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const CELL = 40;
const CIRCLE = 34;
const styles = StyleSheet.create({
  panel: { gap: 14 },
  head: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  boxActive: { borderColor: colors.ink, borderWidth: 1.5 },
  boxLabel: { fontFamily: fonts.ui400, fontSize: 11, color: colors.muted },
  boxValue: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  scroll: { height: CELL * 11 },
  row: { flexDirection: 'row' },
  letter: { flex: 1, height: 24, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontFamily: fonts.ui500, fontSize: 11, color: colors.muted },
  month: { fontFamily: fonts.serif500, fontSize: 16, color: colors.ink, marginTop: 10, marginBottom: 4 },
  cell: { flex: 1, height: CELL, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: (CELL - CIRCLE) / 2, bottom: (CELL - CIRCLE) / 2, backgroundColor: colors.goodToKnow },
  bandFrom: { left: '50%' },
  bandUntil: { right: '50%' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1, borderColor: colors.fieldBorder },
  end: { backgroundColor: colors.pickGreen, borderColor: colors.pickGreen },
  dayText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  endText: { color: '#FFFFFF', fontFamily: fonts.ui600 },
  summary: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong, textAlign: 'center' },
});
