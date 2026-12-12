import { router, usePathname, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { KeysSheet } from './KeysSheet';
import { SignOutButton } from './SignOutButton';
import { pressTodayTab } from './todayTab';
import { useWebKeys } from './useWebKeys';
import { WIDE } from './useWebLayout';

const ITEMS: { label: string; href: string; match: (p: string) => boolean }[] = [
  { label: 'Today', href: '/today', match: (p) => p === '/today' || p.startsWith('/day') },
  { label: 'Later', href: '/later', match: (p) => p.startsWith('/later') },
  { label: 'Progress', href: '/progress', match: (p) => p.startsWith('/progress') },
  { label: 'Menu', href: '/menu', match: (p) => p.startsWith('/menu') },
];

/** Website on a laptop or tablet: the sidebar on the left (design DToday), the screen on the right. */
export function WideShell({ children, navKeys = false }: { children: ReactNode; navKeys?: boolean }) {
  const pathname = usePathname();
  const [keysOpen, setKeysOpen] = useState(false);
  useWebKeys((a) => {
    if (a === 'help') {
      setKeysOpen(true);
      return true;
    }
    // Outside the tabs (the Menu) the tabs' own keys are not listening.
    if (!navKeys) return false;
    if (a === 'tabToday') router.navigate('/today' as Href);
    else if (a === 'tabLater') router.navigate('/later' as Href);
    else if (a === 'tabProgress') router.navigate('/progress' as Href);
    else return false;
    return true;
  });
  return (
    <View style={styles.shell}>
      <View style={styles.sidebar} accessibilityRole="navigation" aria-label="Main">
        <Text style={styles.brand}>Okido</Text>
        <View style={styles.items}>
          {ITEMS.map((it) => {
            const on = it.match(pathname);
            return (
              <Pressable
                key={it.label}
                onPress={() => {
                  if (it.label === 'Menu') router.navigate('/menu' as Href);
                  else router.navigate(it.href as Href);
                  if (it.label === 'Today') pressTodayTab();
                }}
                accessibilityRole="link"
                accessibilityState={{ selected: on }}
                style={({ hovered }: { hovered?: boolean }) => [styles.item, on && styles.itemOn, hovered && !on && styles.itemHover]}
              >
                <Text style={[styles.itemText, on && styles.itemTextOn]}>{it.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <SignOutButton place="sidebar" />
        <Pressable onPress={() => setKeysOpen(true)} accessibilityRole="button" accessibilityLabel="Keys" style={styles.keysHint}>
          <Text style={styles.hint}>Press </Text>
          <View style={styles.kbd}>
            <Text style={styles.kbdText}>?</Text>
          </View>
          <Text style={styles.hint}> for keys</Text>
        </Pressable>
      </View>
      <View style={styles.main}>{children}</View>
      <KeysSheet visible={keysOpen} onClose={() => setKeysOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  sidebar: {
    width: WIDE.sidebar,
    borderRightWidth: 1,
    borderRightColor: colors.hairline,
    paddingTop: 44,
    paddingBottom: 28,
    paddingHorizontal: 24,
  },
  brand: { fontFamily: fonts.ui600, fontSize: 22, letterSpacing: -0.9, color: colors.ink, marginBottom: 28 },
  items: { gap: 4, flex: 1, marginTop: 6 },
  item: {
    height: 40,
    justifyContent: 'center',
    marginLeft: -14,
    paddingLeft: 14,
    borderLeftWidth: 2,
    borderLeftColor: 'transparent',
  },
  itemOn: { borderLeftColor: colors.ink },
  itemHover: { borderLeftColor: colors.hairline },
  itemText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong },
  itemTextOn: { fontFamily: fonts.ui600, color: colors.ink },
  keysHint: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  hint: { fontFamily: fonts.ui400, fontSize: 12, color: colors.muted },
  kbd: { borderWidth: 1, borderColor: colors.fieldBorder, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  kbdText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.muted },
  main: { flex: 1 },
});
