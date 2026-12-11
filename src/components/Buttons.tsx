import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, layout } from '@/theme';

type ButtonProps = {
  label: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  /** Greyed out and not tappable (e.g. "Move to …" before a day is picked). */
  disabled?: boolean;
};

/** Primary button: 52 high, radius 8, ink background, card-coloured text. */
export function PrimaryButton({ label, onPress, style, accessibilityHint, disabled }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.base, styles.primary, pressed && styles.pressed, disabled && styles.disabled, style]}
    >
      <Text style={[styles.label, { color: colors.card }]} maxFontSizeMultiplier={1.6}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Secondary button: same size with a 1 px ink border. */
export function SecondaryButton({ label, onPress, style, accessibilityHint }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.base, styles.secondary, pressed && styles.pressed, style]}
    >
      <Text style={[styles.label, { color: colors.ink }]} maxFontSizeMultiplier={1.6}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Plain text button (44 high tap area), e.g. "I already have an account". */
export function TextButton({ label, onPress, style }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.text, pressed && styles.pressed, style]}
    >
      <Text style={styles.textLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.button,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primary: { backgroundColor: colors.ink },
  secondary: { borderWidth: 1, borderColor: colors.ink, backgroundColor: 'transparent' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.3 },
  label: { fontFamily: fonts.ui600, fontSize: 15 },
  text: { minHeight: layout.touch, alignItems: 'center', justifyContent: 'center' },
  textLabel: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
});
