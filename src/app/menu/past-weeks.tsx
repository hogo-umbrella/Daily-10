import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MenuHeader, menuStyles } from '@/components/MenuParts';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen } from '@/components/Screen';
import { menu, useDataVersion, useTodayKey } from '@/data';
import { isoWeekNumber, weekMonthLabel, weekRangeText } from '@/lib/reminders';
import { colourForScore } from '@/lib/review';
import { colors, fonts, scoreColours } from '@/theme';

/**
 * Menu → Weekly review → Past weeks (docs/05 item 14; not in design/screens): weeks grouped by
 * month, each with the week's ring, the dates, habit lines done, "Week 11 ›" and reviewed or not.
 */
export default function PastWeeks() {
  const today = useTodayKey();
  const version = useDataVersion();
  const weeks = useMemo(() => {
    void version;
    return menu.pastWeeks(today);
  }, [version, today]);

  const groups: { label: string; weeks: typeof weeks }[] = [];
  for (const w of weeks) {
    const label = weekMonthLabel(w.monday);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.weeks.push(w);
    else groups.push({ label, weeks: [w] });
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Past weeks" back="Weekly review" />
        {weeks.length === 0 ? <Text style={styles.empty}>No weeks yet.</Text> : null}
        {groups.map((g) => (
          <View key={g.label} style={{ marginTop: 14 }}>
            <Text style={styles.month}>{g.label}</Text>
            {g.weeks.map((w) => {
              const colour = colourForScore(w.score);
              // The week's ring in its colour (full, like Week reviewed); no data: an empty track.
              const value = w.score == null ? 0 : 1;
              const reviewed = !!w.reviewedAt;
              return (
                <Pressable
                  key={w.monday}
                  onPress={() => router.push(`/menu/past-week?monday=${w.monday}` as Href)}
                  accessibilityRole="button"
                  accessibilityLabel={`${weekRangeText(w.monday)}, ${w.habitDone} of ${w.habitPlanned} habit lines done, ${reviewed ? 'reviewed' : 'not reviewed'}`}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
                >
                  <ProgressRing value={value} size={36} stroke={5} color={scoreColours[colour]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.title}>{weekRangeText(w.monday)}</Text>
                    <Text style={styles.line}>
                      {w.habitDone} of {w.habitPlanned} habit lines done
                    </Text>
                  </View>
                  <View style={[styles.check, reviewed && styles.checkOn]}>
                    {reviewed ? <Text style={styles.checkMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.week}>Week {isoWeekNumber(w.monday)} ›</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  month: { fontFamily: fonts.serif500, fontSize: 19, color: colors.ink, paddingBottom: 4 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  line: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.green, borderColor: colors.green },
  checkMark: { fontFamily: fonts.ui600, fontSize: 12, color: colors.card },
  week: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
});
