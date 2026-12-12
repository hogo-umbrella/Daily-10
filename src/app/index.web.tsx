// The website's first page (design: SignIn.dc.html): the Okido title, the card stack and one
// button, "Continue with Google". The website has no onboarding: it shows what the phone has.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
    <View style={styles.screen}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  // Phone-sized column, also on a laptop (the card never gets wider than 440).
  column: { flex: 1, width: '100%', maxWidth: 440, paddingHorizontal: 28, paddingTop: 56, paddingBottom: 32 },
  wordmark: { alignSelf: 'center' },
  stack: { marginTop: 30, marginHorizontal: -28 },
  actions: { flex: 1, justifyContent: 'flex-end', gap: 12, minHeight: 120 },
  button: { minHeight: 54 },
  note: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, textAlign: 'center' },
});
