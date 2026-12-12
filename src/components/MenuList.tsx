import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { menu, useDataVersion, useTodayKey } from '@/data';
import { signOut, useSyncStatus } from '@/data/sync';
import { MENU_SECTIONS } from '@/lib/menu';
import { remindersOnText, reviewSummary } from '@/lib/reminders';
import { resolutionCountText } from '@/lib/resolutions';
import { colors, fonts } from '@/theme';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * The Menu rows with their values (App-Menu.png, first phone). On a laptop the open row has a
 * 2 px ink line on its left (design DMenu) and opening a row replaces the screen beside it.
 */
export function MenuList({ active }: { active?: string }) {
  const today = useTodayKey();
  const version = useDataVersion();
  const sync = useSyncStatus();
  const values = useMemo<Record<string, string>>(() => {
    void version;
    return {
      resolutions: resolutionCountText(menu.countShownResolutions()),
      repeating: String(menu.listRepeating(today).length),
      birthdays: `${menu.listBirthdays().length} saved`,
      'good-to-know': `${menu.listGoodToKnow(today).length} saved`,
      reminders: remindersOnText(menu.getReminders()),
      'weekly-review': reviewSummary(menu.getReview()),
      account: '',
    };
  }, [version, today]);
  return (
    <View style={styles.list}>
      {MENU_SECTIONS.map((s) => {
        const value = values[s.slug];
        const on = active === s.slug;
        return (
          <Pressable
            key={s.slug}
            onPress={() => {
              const href = `/menu/${s.slug}` as Href;
              if (active !== undefined) router.replace(href);
              else router.push(href);
            }}
            accessibilityRole="button"
            accessibilityState={active !== undefined ? { selected: on } : undefined}
            accessibilityLabel={value ? `${s.title}, ${value}` : s.title}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.row,
              on && styles.rowOn,
              hovered && !on && styles.rowHover,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.value}>{value ? `${value} ›` : '›'}</Text>
          </Pressable>
        );
      })}
      <View style={styles.end} />
      {Platform.OS === 'web' && sync.signedIn ? <SignOutRow email={sync.email} /> : null}
    </View>
  );
}

/**
 * Website: Sign out at the bottom of the Menu (owner, 12 Dec 2026), so a shared computer is
 * easy to leave. It asks first; the browser's copy goes, the server and the phone keep it all.
 */
function SignOutRow({ email }: { email: string | null }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setAsk(true)}
        accessibilityRole="button"
        style={({ hovered }: { hovered?: boolean }) => [styles.signOut, hovered && styles.signOutHover]}
      >
        <Text style={styles.signOutText}>Sign out</Text>
        {email ? <Text style={styles.value}>{email}</Text> : null}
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
  signOut: { minHeight: 52, marginTop: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  signOutHover: { opacity: 0.7 },
  signOutText: { fontFamily: fonts.ui600, fontSize: 16, color: colors.delete },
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
  rowOn: { borderLeftWidth: 2, borderLeftColor: colors.ink, marginLeft: -14, paddingLeft: 12 },
  rowHover: { backgroundColor: '#EFEAE0' },
  title: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  value: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  end: { borderTopWidth: 1, borderTopColor: colors.hairline },
});
