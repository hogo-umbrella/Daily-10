import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayMonth } from '@/lib/dates';
import { canMoveToDay } from '@/lib/tasks';
import { colors, fonts, layout } from '@/theme';
import { PrimaryButton } from './Buttons';
import { MonthGrid } from './MonthGrid';

type Props = {
  name: string;
  today: string;
  /** The day the task is on now (null on a list). */
  currentDay: string | null;
  daysWithTasks?: (from: string, until: string) => Set<string>;
  onCancel: () => void;
  onMove: (day: string) => void;
};

/**
 * "Move to a date" (feedback round 1, item 5): opened by Date… in the task sheet. Nothing is
 * picked at first, so the button stays off until a day is tapped.
 */
export function MoveDatePanel({ name, today, currentDay, daysWithTasks, onCancel, onMove }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <View style={styles.panel}>
      <View>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Move to a date
          </Text>
          <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8} style={styles.side}>
            <Text style={styles.link}>Cancel</Text>
          </Pressable>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
      </View>
      <MonthGrid
        start={today}
        minMonth={today.slice(0, 7)}
        today={today}
        selected={picked}
        canPick={(d) => canMoveToDay(d, today, currentDay)}
        dots={daysWithTasks}
        onPick={setPicked}
      />
      <PrimaryButton
        label={picked ? `Move to ${formatDayMonth(picked)}` : 'Pick a day'}
        disabled={!picked}
        onPress={() => picked && onMove(picked)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 16 },
  head: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  name: { marginTop: -6, fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
});
