import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout } from '@/theme';

export type ListRow = { id: string; text: string; note?: string };

type Props = {
  rows: ListRow[];
  /** Card colour: next, someday or project. */
  background: string;
  /** Faint last line, e.g. "Add a task" or "New project". */
  lastLine?: string;
  /** Hide the circles (Projects shows names only). */
  plain?: boolean;
};

/** Coloured list card used on Later (Next, Someday, Projects). Placeholder until Phase 4. */
export function ListCard({ rows, background, lastLine, plain }: Props) {
  return (
    <View style={[styles.card, { backgroundColor: background }]}>
      {rows.map((r, i) => (
        <View key={r.id} style={[styles.row, i > 0 && styles.border]}>
          {plain ? null : <View style={styles.circle} />}
          <Text style={styles.text} numberOfLines={1}>
            {r.text}
          </Text>
          {r.note ? <Text style={styles.note}>{r.note}</Text> : null}
        </View>
      ))}
      {lastLine ? (
        <View style={[styles.row, rows.length > 0 && styles.border]}>
          {plain ? null : <View style={[styles.circle, styles.circleEmpty]} />}
          <Text style={[styles.text, styles.faint]}>{lastLine}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: layout.cardRadius,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  row: {
    minHeight: layout.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  border: { borderTopWidth: 1, borderTopColor: 'rgba(60,40,20,0.14)' },
  circle: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.5,
    borderColor: colors.muted,
    backgroundColor: colors.card,
  },
  circleEmpty: { borderColor: colors.emptyRing, backgroundColor: 'transparent' },
  text: { flex: 1, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink },
  faint: { color: colors.placeholder },
  note: { fontFamily: fonts.ui400, fontSize: 12, color: '#6B6253' },
});
