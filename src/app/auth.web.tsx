// The website comes back here from the sign-in (https://okidooo.be/auth?code=…&state=…):
// trade the code for passes, wait for the first sync, then open Today.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { repo } from '@/data';
import { finishWebSignIn } from '@/data/sync';
import { colors, fonts } from '@/theme';

export default function WebAuthReturn() {
  const params = useLocalSearchParams<Record<string, string>>();
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void finishWebSignIn(params).then((m) => {
      if (m) return setMessage(m);
      repo.onboarding.markSeen();
      router.replace('/today');
    });
  }, [params]);
  return (
    <View style={styles.screen}>
      {message ? (
        <>
          <Text style={styles.text}>{message}</Text>
          <PrimaryButton label="Back" onPress={() => router.replace('/')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.text}>Fetching your days…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 28 },
  text: { fontFamily: fonts.serif400, fontSize: 18, color: colors.ink, textAlign: 'center' },
});
