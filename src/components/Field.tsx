import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, layout } from '@/theme';

type Props = TextInputProps & { label?: string; inputRef?: Ref<ComponentRef<typeof TextInput>> };

/** Text field: label 13 above; box 48 high, radius 8; focused = 2 px green border, green caret. */
export function Field({ label, style, onFocus, onBlur, inputRef, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        autoCapitalize="sentences"
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.green}
        cursorColor={colors.green}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.box, focused && styles.focused, style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  box: {
    minHeight: layout.field,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.card,
    paddingHorizontal: 13,
    fontFamily: fonts.ui400,
    fontSize: 16,
    color: colors.ink,
  },
  // 2 px border; padding reduced by 1 so the text does not jump.
  focused: { borderWidth: 2, borderColor: colors.green, paddingHorizontal: 12 },
});
