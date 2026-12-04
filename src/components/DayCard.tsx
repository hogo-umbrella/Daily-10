import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cardShadow, colors, fonts, layout, rules } from '@/theme';
import { CardLine, EmptyCardLine, type CardLineData } from './CardLine';

type Props = {
  lines: CardLineData[];
  onToggle?: (id: string) => void;
  onPressText?: (id: string) => void;
  onPressChoose?: (id: string) => void;
  onAdd?: () => void;
};

/**
 * The day card: always ten lines. Ten is the standard, not a limit: extra tasks become
 * line 11 and further. The first free line shows a faint "Add a task"; when all ten are
 * filled, a small "+ Add a task" sits under the card.
 */
export function DayCard({ lines, onToggle, onPressText, onPressChoose, onAdd }: Props) {
  const empties = Math.max(0, rules.maxLines - lines.length);
  return (
    <>
      <View style={styles.card}>
        {lines.map((line, i) => (
          <CardLine
            key={line.id}
            line={line}
            first={i === 0}
            onToggle={onToggle}
            onPressText={onPressText}
            onPressChoose={onPressChoose}
          />
        ))}
        {Array.from({ length: empties }, (_, i) => (
          <EmptyCardLine
            key={`empty-${i}`}
            first={lines.length === 0 && i === 0}
            showAdd={i === 0}
            onPress={onAdd}
          />
        ))}
      </View>
      {empties === 0 ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel="Add a task"
          style={styles.addBelow}
        >
          <Text style={styles.plus}>+</Text>
          <Text style={styles.addBelowText}>Add a task</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    ...cardShadow,
  },
  addBelow: {
    minHeight: layout.touch,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingRight: 12,
  },
  plus: {
    width: 11,
    marginLeft: 20,
    marginRight: 10,
    textAlign: 'center',
    fontFamily: fonts.ui400,
    fontSize: 18,
    color: colors.mutedStrong,
  },
  addBelowText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong },
});
