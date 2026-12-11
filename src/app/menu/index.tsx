import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { useMemo } from 'react';
import { menu, useDataVersion, useTodayKey } from '@/data';
import { MENU_SECTIONS } from '@/lib/menu';
import { remindersOnText, reviewSummary } from '@/lib/reminders';
import { resolutionCountText } from '@/lib/resolutions';
import { colors, fonts } from '@/theme';

/** Menu: six rows, each opens one screen (App-Menu.png, first phone). */
export default function Menu() {
  const today = useTodayKey();
  const version = useDataVersion();
  const values = useMemo<Record<string, string>>(() => {
    void version;
    return {
      resolutions: resolutionCountText(menu.countShownResolutions()),
      repeating: String(menu.listRepeating(today).length),
      birthdays: `${menu.listBirthdays().length} saved`,
      'good-to-know': `${menu.listGoodToKnow(today).length} saved`,
      reminders: remindersOnText(menu.getReminders()),
      'weekly-review': reviewSummary(menu.getReview()),
      account: '',
    };
  }, [version, today]);
  return (
    <Screen>
      <TopBar title="Menu" right="close" />
      <View style={styles.list}>
        {MENU_SECTIONS.map((s) => {
          const value = values[s.slug];
          return (
            <Pressable
              key={s.slug}
              onPress={() => router.push(`/menu/${s.slug}` as Href)}
              accessibilityRole="button"
              accessibilityLabel={value ? `${s.title}, ${value}` : s.title}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.title}>{s.title}</Text>
              <Text style={styles.value}>{value ? `${value} ›` : '›'}</Text>
            </Pressable>
          );
        })}
        <View style={styles.end} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: 16 },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  title: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  value: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  end: { borderTopWidth: 1, borderTopColor: colors.hairline },
});
