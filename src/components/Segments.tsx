import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout } from '@/theme';

type Props<T extends string> = {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  /** ink = navigation (Later: Next / Someday / Projects), green = choices (habit "How often"). */
  tone?: 'ink' | 'green';
  /**
   * buttons = equal separate 44-high buttons (default).
   * switch = one bordered pill holding the options (Progress: Week · Month · Year).
   */
  variant?: 'buttons' | 'switch';
  accessibilityLabel?: string;
  /** Space between the buttons (buttons variant); default 6. */
  gap?: number;
};

/** Equal buttons 44 high, radius 8; the selected one is filled. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
  tone = 'ink',
  variant = 'buttons',
  accessibilityLabel,
  gap,
}: Props<T>) {
  const fill = tone === 'green' ? colors.green : colors.ink;
  const isSwitch = variant === 'switch';
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={isSwitch ? styles.switchWrap : [styles.buttonsWrap, gap !== undefined && { gap }]}
    >
      {options.map((opt) => {
        const selected = opt === value;
        return (
          <Pressable
            key={opt}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt)}
            hitSlop={isSwitch ? { top: 4, bottom: 4 } : undefined}
            style={[
              isSwitch ? styles.switchItem : styles.button,
              !isSwitch && { borderColor: tone === 'green' && !selected ? colors.ink : fill },
              selected && { backgroundColor: fill },
            ]}
          >
            <Text
              style={[
                styles.label,
                isSwitch && !selected && { fontFamily: fonts.ui500 },
                selected && styles.labelSelected,
              ]}
            >
              {opt}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  buttonsWrap: { flexDirection: 'row', gap: 6 },
  button: {
    flex: 1,
    minHeight: layout.touch,
    borderWidth: 1,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchWrap: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: 12,
  },
  switchItem: {
    flex: 1,
    height: 36,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.ui400, fontSize: 13, color: colors.ink },
  labelSelected: { fontFamily: fonts.ui600, color: colors.card },
});
