import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, TextButton } from '@/components/Buttons';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { repo } from '@/data';
import { colors, fonts, layout } from '@/theme';

// Placeholder for onboarding 2 of 2 (Flow-03-Rhythm.png). Times and the permission
// request are built in Phase 6; for now both buttons lead to Today.
const ROWS = [
  { n: 'Morning', d: 'Your card for today', t: '07:15' },
  { n: 'Evening check', d: 'What is still open today', t: '21:00' },
  { n: 'Weekly review', d: 'Time to look back', t: 'Sun 10:00' },
];

export default function Reminders() {
  const toToday = () => {
    repo.onboarding.markSeen();
    router.replace('/today');
  };
  return (
    <Screen bottomInset style={styles.screen}>
      <TopBar back={{ label: 'Back', chevron: false }} right="none" />
      <Text style={styles.title} accessibilityRole="header">
        When do you want to hear from me?
      </Text>
      <View style={styles.card}>
        {ROWS.map((r, i) => (
          <View key={r.n} style={[styles.row, i < ROWS.length - 1 && styles.rowBorder]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{r.n}</Text>
              <Text style={styles.desc}>{r.d}</Text>
            </View>
            <View style={styles.time}>
              <Text style={styles.timeText}>{r.t}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.note}>One message per moment. None if it is already done.</Text>
      <View style={styles.actions}>
        <PrimaryButton label="Allow these three reminders" onPress={toToday} />
        <TextButton label="No reminders, I will open the app myself" onPress={toToday} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 14 },
  title: { fontFamily: fonts.serif500, fontSize: 26, lineHeight: 31, color: colors.ink },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 6,
    paddingHorizontal: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 84 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.cardLine },
  name: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  desc: { fontFamily: fonts.ui400, fontSize: 13, color: colors.muted, paddingTop: 2 },
  time: {
    minHeight: layout.touch,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: layout.radius,
    justifyContent: 'center',
  },
  timeText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  note: { fontFamily: fonts.serif400, fontSize: 16, lineHeight: 22, color: colors.note },
  actions: { flex: 1, justifyContent: 'flex-end', gap: 2 },
});
