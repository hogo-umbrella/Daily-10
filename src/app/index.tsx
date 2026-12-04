import { Redirect, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, TextButton } from '@/components/Buttons';
import { WelcomeCardStack } from '@/components/WelcomeCardStack';
import { repo } from '@/data';
import { colors, fonts } from '@/theme';

/** Onboarding 1 of 2: Welcome (design/screens/Flow-01-Welcome.png). */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  // After the first run the app opens on Today.
  if (repo.onboarding.seen()) return <Redirect href="/today" />;
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: Math.max(insets.top - 6, 56), paddingBottom: Math.max(insets.bottom, 22) },
      ]}
    >
      {/* Two pieces so the word gap can match the design's word-spacing of 0.08em. */}
      <View style={styles.wordmarkRow} accessible accessibilityRole="header" accessibilityLabel="Daily 10">
        <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
          Daily
        </Text>
        <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
          10
        </Text>
      </View>
      <View style={styles.stack}>
        <WelcomeCardStack />
      </View>
      <View style={styles.actions}>
        <PrimaryButton
          label="Start"
          style={styles.start}
          onPress={() => router.push('/reminders')}
        />
        <TextButton
          label="I already have an account"
          onPress={() => {
            repo.onboarding.markSeen();
            router.replace('/today');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 28 },
  wordmarkRow: { marginTop: 64, flexDirection: 'row', justifyContent: 'center', gap: 13 },
  wordmark: {
    fontFamily: fonts.ui600,
    fontSize: 54,
    lineHeight: 58,
    letterSpacing: -54 * 0.04,
    color: colors.ink,
  },
  stack: { marginTop: 56, marginHorizontal: -28 },
  actions: { flex: 1, justifyContent: 'flex-end', gap: 2 },
  start: { minHeight: 54 },
});
