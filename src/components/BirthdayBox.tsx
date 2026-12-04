import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout } from '@/theme';

/** Shown above the card only on a day with a birthday. Render nothing otherwise. */
export function BirthdayBox({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <View style={styles.box} accessibilityRole="text">
      {names.map((n) => (
        <Text key={n} style={styles.text}>{`${n}’s birthday today`}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: layout.radius,
    backgroundColor: colors.birthday,
  },
  text: { fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
});
