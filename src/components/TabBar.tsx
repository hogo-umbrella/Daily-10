import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, layout } from '@/theme';

/** Tab bar container: 56 high (plus the home-indicator area), hairline on top. */
export function TabBarContainer({ children, style, ...rest }: ViewProps & { children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View {...rest} style={[styles.bar, { paddingBottom: insets.bottom }, style]}>
      {children}
    </View>
  );
}

type TabButtonProps = PressableProps & {
  children: string;
  isFocused?: boolean;
  /** Called on every tap, also when the tab is already active. */
  onTap?: () => void;
};

/** One tab: the active tab is weight 600 with a 2 px ink line on top. */
export function TabButton({ children, isFocused, onTap, onPress, ...props }: TabButtonProps) {
  return (
    <Pressable
      {...props}
      onPress={(e) => {
        onPress?.(e);
        onTap?.();
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      accessibilityLabel={children}
      style={[styles.tab, isFocused && styles.tabActive]}
    >
      <Text style={[styles.label, isFocused && styles.labelActive]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.bg,
  },
  tab: {
    flex: 1,
    height: layout.tabBar,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 2,
    borderTopColor: 'transparent',
    marginTop: -1,
  },
  tabActive: { borderTopColor: colors.ink },
  label: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  labelActive: { fontFamily: fonts.ui600, color: colors.ink },
});
