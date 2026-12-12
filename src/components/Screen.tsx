import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout } from '@/theme';
import { useWebLayout, WIDE } from './useWebLayout';

/**
 * Screen background with 20 side padding and the safe area on top.
 * Website on a tablet or laptop: one 440 wide column (plus the side padding), centred, 44 from the
 * top (design "Laptop and tablet"); `aside` shows beside it on a laptop (Today: Next).
 */
export function Screen({
  children,
  style,
  bottomInset = false,
  aside,
  asideWide = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  bottomInset?: boolean;
  aside?: ReactNode;
  /** The side column as wide as the main one (a project card, a resolution) instead of 340. */
  asideWide?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const web = useWebLayout();
  if (web !== 'phone') {
    return (
      <View style={styles.wide}>
        <View style={[styles.column, bottomInset && styles.wideBottom, style]}>{children}</View>
        {aside && web === 'laptop' ? <View style={[styles.aside, asideWide && styles.asideWide]}>{aside}</View> : null}
      </View>
    );
  }
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: Math.max(insets.top, 20) },
        bottomInset && { paddingBottom: Math.max(insets.bottom, 22) },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: layout.padX },
  wide: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: WIDE.gap - 2 * layout.padX,
    backgroundColor: colors.bg,
    paddingTop: WIDE.padTop,
  },
  column: { width: WIDE.column + 2 * layout.padX, maxWidth: '100%', paddingHorizontal: layout.padX },
  wideBottom: { paddingBottom: 28 },
  aside: { width: WIDE.aside + 2 * layout.padX, paddingHorizontal: layout.padX },
  asideWide: { width: WIDE.column + 2 * layout.padX },
});
