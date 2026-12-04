import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout } from '@/theme';

export type CardLineData = {
  id: string;
  text: string;
  done?: boolean;
  /** Today's highlight: same line, text weight 600. */
  highlight?: boolean;
  /** Short repeat rhythm shown on the right, e.g. "every month, 1st". */
  rhythm?: string;
  /** Habit that still needs a choice: shows "Choose". */
  needsChoice?: boolean;
};

type Props = {
  line: CardLineData;
  first?: boolean;
  onToggle?: (id: string) => void;
  onPressText?: (id: string) => void;
  onPressChoose?: (id: string) => void;
};

/** One 52-high line on a day card. */
export function CardLine({ line, first, onToggle, onPressText, onPressChoose }: Props) {
  const done = !!line.done;
  return (
    <View style={[styles.row, !first && styles.border]}>
      <Pressable
        onPress={() => onToggle?.(line.id)}
        hitSlop={{ top: 16, bottom: 16, left: 20, right: 6 }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={line.text}
        style={styles.circleHit}
      >
        <View style={[styles.circle, done && styles.circleDone]} />
      </Pressable>
      <Pressable
        style={styles.textHit}
        onPress={() => onPressText?.(line.id)}
        accessibilityRole="button"
        accessibilityLabel={`${line.text}${line.highlight ? ', highlight' : ''}${done ? ', done' : ''}`}
        accessibilityHint="Opens the task sheet"
      >
        <Text
          numberOfLines={1}
          style={[
            styles.text,
            line.highlight && styles.highlight,
            done && styles.doneText,
          ]}
        >
          {line.text}
        </Text>
      </Pressable>
      {line.needsChoice && !done ? (
        <Pressable
          onPress={() => onPressChoose?.(line.id)}
          accessibilityRole="button"
          accessibilityLabel={`Choose what ${line.text} will be today`}
          style={styles.choose}
        >
          <Text style={styles.chooseText}>Choose</Text>
        </Pressable>
      ) : null}
      {line.rhythm ? <Text style={styles.rhythm}>{line.rhythm}</Text> : null}
    </View>
  );
}

type EmptyProps = {
  first?: boolean;
  /** The first free line shows a faint "Add a task". */
  showAdd?: boolean;
  onPress?: () => void;
};

/** An empty line on the card. */
export function EmptyCardLine({ first, showAdd, onPress }: EmptyProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Add a task"
      style={[styles.row, !first && styles.border]}
    >
      <View style={[styles.circle, styles.circleEmpty]} />
      {showAdd ? <Text style={styles.placeholder}>Add a task</Text> : null}
    </Pressable>
  );
}

export const CIRCLE = 11;

const styles = StyleSheet.create({
  row: {
    minHeight: layout.row,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 6,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.cardLine },
  circleHit: { width: CIRCLE, height: layout.row, justifyContent: 'center' },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    borderWidth: 1.5,
    borderColor: colors.muted,
    backgroundColor: colors.card,
  },
  circleDone: { borderColor: colors.green, backgroundColor: colors.green },
  circleEmpty: { borderColor: colors.emptyRing, backgroundColor: 'transparent' },
  textHit: { flex: 1, minHeight: layout.row, justifyContent: 'center', paddingLeft: 12 },
  text: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink },
  highlight: { fontFamily: fonts.ui600 },
  doneText: {
    color: colors.muted,
    textDecorationLine: 'line-through',
    textDecorationColor: colors.muted,
  },
  choose: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, marginRight: 14 },
  chooseText: {
    fontFamily: fonts.ui600,
    fontSize: 13,
    color: '#34503A',
    textDecorationLine: 'underline',
  },
  rhythm: { fontFamily: fonts.ui400, fontSize: 12, color: colors.muted, paddingRight: 10 },
  placeholder: { marginLeft: 12, fontFamily: fonts.ui400, fontSize: 15, color: colors.placeholder },
});
