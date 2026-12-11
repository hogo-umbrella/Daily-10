import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, formatDayMonth, formatMonthYear, fromDateKey, shiftMonth } from '@/lib/dates';
import { daysInMonth } from '@/lib/repeat';
import { colors, fonts } from '@/theme';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

type Props = {
  /** A date key in the month shown first. */
  start: string;
  today: string;
  selected: string | null;
  /** Days that can be picked (others are dimmed). */
  canPick: (day: string) => boolean;
  /** Days with a dot underneath (days that have tasks). */
  dots?: (from: string, until: string) => Set<string>;
  onPick: (day: string) => void;
  /** The ‹ arrow stops at this month (YYYY-MM). */
  minMonth?: string;
};

/**
 * One month, Monday first, with ‹ › to change month (feedback round 1, item 5).
 * Today has a thin ring; the picked day is a filled dark-green circle with a white number.
 */
export function MonthGrid({ start, today, selected, canPick, dots, onPick, minMonth }: Props) {
  const [sy, sm] = start.split('-').map(Number);
  const [[y, m], setYm] = useState<[number, number]>([sy, sm]);
  const first = `${y}-${String(m).padStart(2, '0')}-01`;
  const len = daysInMonth(y, m);
  const last = addDays(first, len - 1);
  const lead = (fromDateKey(first).getDay() + 6) % 7;
  const marked = dots ? dots(first, last) : new Set<string>();
  const atMin = !!minMonth && first.slice(0, 7) <= minMonth;
  // Weeks of seven (null = a blank before the 1st or after the last day).
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: len }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  const arrow = (dir: -1 | 1) => {
    const off = dir < 0 && atMin;
    return (
      <Pressable
        onPress={() => setYm(shiftMonth(y, m, dir))}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={dir < 0 ? 'Previous month' : 'Next month'}
        accessibilityState={{ disabled: off }}
        hitSlop={4}
        style={[styles.arrow, off && styles.arrowOff]}
      >
        <Text style={[styles.arrowText, off && styles.dimText]}>{dir < 0 ? '‹' : '›'}</Text>
      </Pressable>
    );
  };

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.month} accessibilityRole="header">
          {formatMonthYear(y, m)}
        </Text>
        <View style={styles.arrows}>
          {arrow(-1)}
          {arrow(1)}
        </View>
      </View>
      <View style={styles.row}>
        {WEEKDAYS.map((w) => (
          <View key={w} style={styles.weekday}>
            <Text style={styles.weekdayText}>{w}</Text>
          </View>
        ))}
      </View>
      {weeks.map((week, wi) => (
        <View key={wi} style={styles.row}>
          {week.map((k, i) => {
            if (!k) return <View key={`e${i}`} style={styles.cell} />;
            const ok = canPick(k);
            const on = k === selected;
            const isToday = k === today;
            return (
              <Pressable
                key={k}
                disabled={!ok}
                onPress={() => onPick(k)}
                accessibilityRole="button"
                accessibilityLabel={`${formatDayMonth(k)}${isToday ? ', today' : ''}${marked.has(k) ? ', has tasks' : ''}`}
                accessibilityState={{ selected: on, disabled: !ok }}
                style={styles.cell}
              >
                <View style={[styles.circle, isToday && styles.today, on && styles.picked]}>
                  <Text style={[styles.dayText, !ok && styles.dimText, on && styles.pickedText]}>{Number(k.slice(8))}</Text>
                  {marked.has(k) ? <View style={[styles.dot, on && styles.dotOn, !ok && styles.dotDim]} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const CIRCLE = 38;
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  month: { fontFamily: fonts.serif500, fontSize: 18, color: colors.ink },
  arrows: { flexDirection: 'row', gap: 8 },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowOff: { borderColor: colors.hairline },
  arrowText: { fontFamily: fonts.ui400, fontSize: 18, lineHeight: 20, color: colors.ink },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, height: 28, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { fontFamily: fonts.ui500, fontSize: 10, letterSpacing: 0.6, color: colors.muted },
  cell: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1, borderColor: colors.fieldBorder },
  picked: { backgroundColor: colors.pickGreen, borderColor: colors.pickGreen },
  dayText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  dimText: { color: colors.emptyRing },
  pickedText: { color: '#FFFFFF', fontFamily: fonts.ui600 },
  dot: { position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.ink },
  dotOn: { backgroundColor: '#FFFFFF' },
  dotDim: { backgroundColor: colors.emptyRing },
});
