import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { DeleteSheet, EndLine, MenuHeader, MenuRow, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { menu, notifyChanged, useTodayKey } from '@/data';
import { signIn, signOut, syncNow, useSyncStatus } from '@/data/sync';
import { syncNote } from '@/lib/sync';
import { cancelReminders } from '@/notifications';
import { colors, fonts } from '@/theme';

/**
 * Menu → Account and data (App-Menu last phone). Signed out: "Sign in with Google…" (the
 * tasks are then also kept online, and tasks from Claude arrive). Signed in: the address,
 * when it last synced, and Sign out (the tasks stay on this phone).
 */
export default function Account() {
  const today = useTodayKey();
  const [askDelete, setAskDelete] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const sync = useSyncStatus();

  const startSignIn = async () => {
    setNote(null);
    setSigningIn(true);
    try {
      const msg = await signIn();
      if (msg) setNote(msg);
    } catch {
      setNote('Sign-in did not work. Try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const exportData = async () => {
    setNote(null);
    try {
      await Share.share({ title: 'Daily 10 data', message: menu.exportJson() });
    } catch {
      setNote('The share sheet could not open.');
    }
  };

  const version = Constants.expoConfig?.version ?? '1.0';

  return (
    <Screen bottomInset>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Account and data" />
        <View style={{ height: 4 }} />
        {sync.signedIn ? (
          <>
            <MenuRow title="Signed in as" value={sync.email ?? 'Google account'} chevron={false} />
            <MenuRow title="Export my data…" onPress={exportData} />
            <MenuRow title="Sign out" chevron={false} onPress={() => void signOut()} />
          </>
        ) : (
          <>
            <MenuRow title="Signed in as" value="Not signed in · this phone only" chevron={false} />
            <MenuRow title={signingIn ? 'Signing in…' : 'Sign in with Google…'} onPress={signingIn ? undefined : () => void startSignIn()} />
            <MenuRow title="Export my data…" onPress={exportData} />
          </>
        )}
        <EndLine />
        {sync.signedIn ? (
          <Text
            style={styles.note}
            onPress={() => void syncNow()}
            accessibilityRole="button"
            accessibilityHint="Syncs now"
          >
            {sync.busy ? 'Syncing…' : syncNote(sync.lastSync, sync.error)}
          </Text>
        ) : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
        <View style={{ height: 20 }} />
        <MenuRow title="Delete everything…" color={colors.delete} borderTop={false} onPress={() => setAskDelete(true)} />
        <View style={{ flex: 1 }} />
        <Text style={styles.version}>Daily 10, version {version.replace(/\.0$/, '')}</Text>
      </ScrollView>
      <DeleteSheet
        visible={askDelete}
        title="Delete everything?"
        text={
          sync.signedIn
            ? 'Every resolution, habit, task, project, birthday and setting on this phone is deleted, and your tasks are deleted online too. This cannot be undone.'
            : 'Every resolution, habit, task, project, birthday and setting on this phone is deleted. This cannot be undone.'
        }
        confirmLabel="Delete everything"
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          menu.deleteEverything(today);
          cancelReminders();
          notifyChanged();
          void syncNow();
          setTimeout(() => {
            router.dismissAll();
            router.replace('/');
          }, 280);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, paddingTop: 8 },
  version: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong, minHeight: 44, textAlignVertical: 'center', paddingTop: 14 },
});
