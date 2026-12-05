import { Pressable, StyleSheet, Text, View } from 'react-native';
import { closeBirthdayLabel } from '@/lib/reminders';
import { colors, fonts, layout } from '@/theme';

type Props = {
  birthdays: { id: string; name: string }[];
  /** "×": taken care of. The box goes for this day only; omit to show no "×". */
  onClose?: (id: string) => void;
};

/**
 * Birthday boxes above the card, one per birthday, 10 apart (owner change, 5 Dec 2026).
 * Only on a day with a birthday; renders nothing otherwise.
 */
export function BirthdayBoxes({ birthdays, onClose }: Props) {
  if (birthdays.length === 0) return null;
  return (
    <View style={styles.stack}>
      {birthdays.map((b) => (
        <View key={b.id} style={styles.box}>
          <Text style={styles.text} accessibilityRole="text">{`${b.name}’s birthday today`}</Text>
          {onClose ? (
            <Pressable
              onPress={() => onClose(b.id)}
              hitSlop={{ top: 2, bottom: 2 }}
              accessibilityRole="button"
              accessibilityLabel={closeBirthdayLabel(b.name)}
              style={styles.close}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  box: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    borderRadius: layout.radius,
    backgroundColor: colors.birthday,
  },
  text: { flex: 1, paddingVertical: 8, fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
  // 44 wide and 40 + 2 + 2 high: a 44-point tap area.
  close: { width: 44, alignSelf: 'stretch', minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: fonts.ui400, fontSize: 20, lineHeight: 22, color: colors.mutedStrong },
});
