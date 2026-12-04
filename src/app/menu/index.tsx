import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { MENU_SECTIONS } from '@/lib/menu';
import { colors, fonts } from '@/theme';

// Right-hand values are placeholders from the sample data until the data layer exists.
const PLACEHOLDER_VALUES: Record<string, string> = {
  resolutions: '4 resolutions',
  repeating: '3',
  birthdays: '5 saved',
  reminders: '2 on',
  'weekly-review': 'Sunday 10:00',
  account: '',
};

/** Menu: six rows, each opens one screen (App-Menu.png, first phone). */
export default function Menu() {
  return (
    <Screen>
      <TopBar title="Menu" right="close" />
      <View style={styles.list}>
        {MENU_SECTIONS.map((s) => {
          const value = PLACEHOLDER_VALUES[s.slug];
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
