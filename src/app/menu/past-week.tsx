import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MenuHeader, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { menu, useDataVersion, useTodayKey } from '@/data';
import { formatLongDate } from '@/lib/repeat';
import { weekRangeText, WEEKDAY_LETTERS } from '@/lib/reminders';
import { cardShadow, colors, fonts, scoreTextColours } from '@/theme';

/** One past week (docs/05 item 14): status, Habits card with M–S dots, Tasks card. */
export default function PastWeek() {
  const { monday } = useLocalSearchParams<{ monday: string }>();
  const version = useDataVersion();
  const today = useTodayKey();
  const week = useMemo(() => {
    void version;
    return menu.weekDetail(monday ?? '', today);
  }, [version, monday, today]);

  const status = week.reviewedAt ? `Reviewed on ${formatLongDate(week.reviewedAt.slice(0, 10))}` : 'Not reviewed';

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title={monday ? weekRangeText(monday) : 'Week'} back="Past weeks" description={status} />
        <Text style={styles.cardLabel}>Habits</Text>
        <View style={styles.card}>
          {week.habits.length === 0 ? <Text style={styles.line}>No habit lines this week.</Text> : null}
          {week.habits.map((h, i) => (
            <View key={h.habitId} style={[styles.habit, i > 0 && styles.border]}>
              <Text style={styles.habitName} numberOfLines={1}>
                {h.name}
              </Text>
              <View style={styles.dots} accessible accessibilityLabel={`${h.done} of ${h.planned}`}>
                {h.days.map((d, j) => (
                  <View key={j} style={styles.dotCol}>
                    <Text style={styles.dotLetter}>{WEEKDAY_LETTERS[j]}</Text>
                    <View style={[styles.dot, d === 'done' && styles.dotDone, d === 'missed' && styles.dotMissed]} />
                  </View>
                ))}
              </View>
              <Text style={[styles.count, { color: scoreTextColours[h.colour] }]}>
                {h.done} of {h.planned}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.cardLabel}>Tasks</Text>
        <View style={styles.card}>
          <View style={styles.taskRow}>
            <Text style={styles.line}>Done</Text>
            <Text style={styles.taskCount}>{week.tasksDone}</Text>
          </View>
          <View style={[styles.taskRow, styles.border]}>
            <Text style={styles.line}>Moved to Next</Text>
            <Text style={styles.taskCount}>{week.tasksToNext}</Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardLabel: { fontFamily: fonts.ui500, fontSize: 13, color: colors.mutedStrong, paddingTop: 18, paddingBottom: 6 },
  card: { backgroundColor: colors.card, borderRadius: 4, paddingHorizontal: 16, paddingVertical: 4, ...cardShadow, shadowOpacity: 0.08 },
  habit: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10 },
  border: { borderTopWidth: 1, borderTopColor: colors.cardLine },
  habitName: { flex: 1, fontFamily: fonts.ui500, fontSize: 15, color: colors.ink },
  dots: { flexDirection: 'row', gap: 4 },
  dotCol: { alignItems: 'center', gap: 2, width: 12 },
  dotLetter: { fontFamily: fonts.ui400, fontSize: 10, color: colors.muted },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.cardLine },
  dotDone: { backgroundColor: colors.green },
  dotMissed: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.muted },
  count: { minWidth: 44, textAlign: 'right', fontFamily: fonts.ui600, fontSize: 14 },
  line: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  taskRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  taskCount: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
});
