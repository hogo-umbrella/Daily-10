import { Stack, usePathname } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { MenuList } from '@/components/MenuList';
import { useWebLayout, WIDE } from '@/components/useWebLayout';
import { WideShell } from '@/components/WideShell';
import { colors, layout, type } from '@/theme';

export default function MenuLayout() {
  const web = useWebLayout();
  const pathname = usePathname();
  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: web === 'phone' ? 'default' : 'none',
      }}
    />
  );
  if (web === 'phone') return stack;
  if (web === 'tablet') return <WideShell navKeys>{stack}</WideShell>;
  // Laptop: the Menu rows on the left, the open screen beside them (design DMenu).
  const active = pathname.split('/')[2] ?? 'resolutions';
  return (
    <WideShell navKeys>
      <View style={styles.row}>
        <View style={styles.list}>
          <View style={styles.head}>
            <Text style={type.title} accessibilityRole="header">
              Menu
            </Text>
          </View>
          <MenuList active={active} />
        </View>
        <View style={styles.screen}>{stack}</View>
      </View>
    </WideShell>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: WIDE.gap - 2 * layout.padX },
  list: { width: WIDE.column + 2 * layout.padX, paddingHorizontal: layout.padX, paddingTop: WIDE.padTop },
  head: { minHeight: layout.topBar, justifyContent: 'center' },
  screen: { width: WIDE.column + 2 * layout.padX },
});
