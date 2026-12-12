import { Redirect, router } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, TextButton } from '@/components/Buttons';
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
      {/* The handwritten Okido wordmark (okido-wordmark/README.md): 160 x 65, never tinted. */}
      <Image
        source={require('../../assets/okido/wordmark.png')}
        style={styles.wordmark}
        resizeMode="contain"
        accessible
        accessibilityRole="header"
        accessibilityLabel="Okido"
      />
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
  wordmark: { marginTop: 61, width: 160, height: 65, alignSelf: 'center' },
  stack: { marginTop: 52, marginHorizontal: -28 },
  actions: { flex: 1, justifyContent: 'flex-end', gap: 2 },
  start: { minHeight: 54 },
});
