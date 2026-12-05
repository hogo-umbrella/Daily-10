import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { DayCircles, EndLine, GroupLabel, MenuHeader, MenuRow, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { Switch } from '@/components/Switch';
import { menu, notifyChanged, useDataVersion, useTodayKey } from '@/data';
import { weekStart } from '@/lib/dates';
import { reviewWeekFor } from '@/lib/review';
import { formatTimeInput } from '@/lib/habits';
import { findMenuSection } from '@/lib/menu';
import { normaliseTime, weekRangeText } from '@/lib/reminders';
import { requestPermission } from '@/notifications';
import { colors, fonts } from '@/theme';

/** Menu → Weekly review: Remind me, Day, Time, Past weeks (App-Menu ninth phone). */
export default function WeeklyReviewSettings() {
  const version = useDataVersion();
  const review = useMemo(() => {
    void version;
    return menu.getReview();
  }, [version]);
  const today = useTodayKey();
  const reviewWeek = reviewWeekFor(today, review.weekday);
  const thisMonday = weekStart(today);
  const [time, setTime] = useState(review.time);
  const [denied, setDenied] = useState(false);

  const saveTime = () => {
    const t = normaliseTime(time);
    if (t) menu.setReview({ time: t });
    setTime(t ?? review.time);
    notifyChanged();
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={menuStyles.scroll} keyboardShouldPersistTaps="handled">
          <MenuHeader title="Weekly review" description={findMenuSection('weekly-review')?.description} />
          <View style={styles.remind}>
            <View style={{ flexShrink: 1, gap: 2 }}>
              <Text style={styles.name}>Remind me</Text>
              <Text style={styles.note}>A message and a bar on Today</Text>
            </View>
            <Switch
              value={review.remind_me}
              accessibilityLabel="Remind me"
              onChange={async (v) => {
                menu.setReview({ remind_me: v });
                notifyChanged();
                if (v) setDenied(!(await requestPermission()));
              }}
            />
          </View>
          {denied ? (
            <Text style={styles.denied}>Notifications for Daily 10 are off in the phone’s Settings, so only the bar on Today shows.</Text>
          ) : null}
          <View style={{ height: 8 }} />
          <GroupLabel>Day</GroupLabel>
          <DayCircles
            selected={[review.weekday]}
            onToggle={(d) => {
              menu.setReview({ weekday: d });
              notifyChanged();
            }}
          />
          <View style={{ height: 18 }} />
          <View style={{ width: 140 }}>
            <Field
              label="Time"
              value={time}
              onChangeText={(t) => {
                const next = formatTimeInput(t, time);
                setTime(next);
                // A complete time is kept at once (leaving the screen with the keyboard open
                // does not always blur the field first).
                const valid = next.length === 5 ? normaliseTime(next) : null;
                if (valid) {
                  menu.setReview({ time: valid });
                  notifyChanged();
                }
              }}
              keyboardType="number-pad"
              maxLength={5}
              selectTextOnFocus
              onBlur={saveTime}
            />
          </View>
          <View style={{ height: 22 }} />
          <MenuRow
            title={reviewWeek === thisMonday ? 'Review this week' : 'Review last week'}
            value={weekRangeText(reviewWeek)}
            onPress={() => router.push(`/review?week=${reviewWeek}` as Href)}
          />
          <MenuRow title="Past weeks" onPress={() => router.push('/menu/past-weeks' as Href)} />
          <EndLine />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  remind: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.hairline,
    marginBottom: 14,
  },
  name: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  note: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  denied: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong, paddingBottom: 8 },
});
