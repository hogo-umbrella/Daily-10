import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { signOut, useSyncStatus } from '@/data/sync';
import { colors, fonts } from '@/theme';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * Website: Sign out, so a shared computer is easy to leave (owner, 12 Dec 2026). In the sidebar
 * just above "Press ? for keys"; on a phone-sized window (no sidebar) at the bottom of the Menu.
 * It asks first; the browser's copy goes, the server and the phone keep it all.
 */
export function SignOutButton({ place }: { place: 'sidebar' | 'menu' }) {
  const sync = useSyncStatus();
  const [ask, setAsk] = useState(false);
  if (!sync.signedIn) return null;
  const side = place === 'sidebar';
  return (
    <>
      <Pressable
        onPress={() => setAsk(true)}
        accessibilityRole="button"
        accessibilityLabel={sync.email ? `Sign out, ${sync.email}` : 'Sign out'}
        style={({ hovered }: { hovered?: boolean }) => [side ? styles.side : styles.menu, hovered && styles.hover]}
      >
        <Text style={side ? styles.sideText : styles.menuText}>Sign out</Text>
        {!side && sync.email ? <Text style={styles.email}>{sync.email}</Text> : null}
      </Pressable>
      <ConfirmDialog
        visible={ask}
        title="Sign out?"
        text="Okido leaves this browser. Everything stays safe online and on your phone; sign in again to see it here."
        confirmLabel="Sign out"
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          setAsk(false);
          void signOut().then(() => router.replace('/'));
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  side: { height: 40, justifyContent: 'center', alignSelf: 'flex-start', marginBottom: 12 },
  sideText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong },
  menu: { minHeight: 52, marginTop: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  menuText: { fontFamily: fonts.ui600, fontSize: 16, color: colors.delete },
  email: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  hover: { opacity: 0.7 },
});
