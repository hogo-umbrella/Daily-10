import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, TextButton } from '@/components/Buttons';
import { OkidoWordmark } from '@/components/OkidoWordmark';
import { WelcomeCardStack } from '@/components/WelcomeCardStack';
import { repo } from '@/data';
import { colors } from '@/theme';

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
      {/* The Okido title with its hand-drawn underline (design/okido/okido-wordmark-underline.svg), 195 x 110. */}
      <View style={styles.wordmark}>
        <OkidoWordmark width={195} height={110} />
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
            // Nothing may stay underneath Today (the back swipe would bring it back).
            if (router.canDismiss()) router.dismissAll();
            router.replace('/today');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 28 },
  // Taller title than the old 65 pt wordmark: the margins shrink so the card stack stays where it was.
  wordmark: { marginTop: 38, alignSelf: 'center' },
  stack: { marginTop: 30, marginHorizontal: -28 },
  actions: { flex: 1, justifyContent: 'flex-end', gap: 2 },
  start: { minHeight: 54 },
});
