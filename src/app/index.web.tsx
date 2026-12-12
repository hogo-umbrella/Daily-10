// The website's first page (design: SignIn.dc.html): the Okido title, the card stack and one
// button, "Continue with Google". The website has no onboarding: it shows what the phone has.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { OkidoWordmark } from '@/components/OkidoWordmark';
import { WelcomeCardStack } from '@/components/WelcomeCardStack';
import { signIn, useSyncStatus } from '@/data/sync';
import { colors, fonts } from '@/theme';

export default function WebSignIn() {
  const { signedIn } = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (signedIn) return <Redirect href="/today" />;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <View style={styles.wordmark}>
          <OkidoWordmark width={195} height={110} />
        </View>
        <View style={styles.stack}>
          <WelcomeCardStack />
        </View>
        <View style={styles.actions}>
          <PrimaryButton
            label={busy ? 'One moment…' : 'Continue with Google'}
            disabled={busy}
            style={styles.button}
            onPress={async () => {
              setBusy(true);
              setMessage(null);
              // On success the page leaves for Google; it only comes back here with a problem.
              const m = await signIn();
              if (m) {
                setMessage(m);
                setBusy(false);
              }
            }}
          />
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {message ?? 'Same days, tasks and habits as on your iPhone.'}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { alignItems: 'center' },
  // Phone-sized column, also on a laptop (the card never gets wider than 440).
  column: { width: '100%', maxWidth: 440, paddingHorizontal: 28, paddingTop: 56, paddingBottom: 32 },
  wordmark: { alignSelf: 'center' },
  stack: { marginTop: 30, marginHorizontal: -28 },
  // Owner, 12 Dec 2026: the button stays right under the card, whatever the window's height.
  actions: { marginTop: 40, gap: 12 },
  button: { minHeight: 54 },
  note: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, textAlign: 'center' },
});
