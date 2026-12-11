import { Pressable, StyleSheet, Text, View } from 'react-native';
import { countdownText } from '@/lib/goodToKnow';
import { birthdayBoxText, closeBirthdayLabel } from '@/lib/reminders';
import { colors, fonts, layout } from '@/theme';
import { CakeIcon, InfoIcon } from './Icons';

type Props = {
  /** age: what they turn that year (shown as "Lotte turns 40 today"), null without a birth year. */
  birthdays: { id: string; name: string; age?: number | null }[];
  /** "Good to know" notes for this day (feedback round 1, item 6), soonest last day first. */
  notes?: { id: string; text: string; untilDate: string }[];
  /** The real today, for the countdown. */
  today?: string;
  /** "×" on a birthday: taken care of. The box goes for this day only; omit to show no "×". */
  onClose?: (id: string) => void;
  /** "×" on a note: hidden for this day only. */
  onCloseNote?: (id: string) => void;
  /** Tapping a note (not the ×) opens the note sheet. */
  onOpenNote?: (id: string) => void;
};

/**
 * The boxes above the card, 10 apart: birthdays first (soft clay, cake), then "Good to know"
 * notes (soft green, (i)). One line each; they never take a task line. Renders nothing on a
 * day without any.
 */
export function BirthdayBoxes({ birthdays, notes = [], today, onClose, onCloseNote, onOpenNote }: Props) {
  if (birthdays.length === 0 && notes.length === 0) return null;
  return (
    <View style={styles.stack}>
      {birthdays.map((b) => (
        <View key={b.id} style={[styles.box, styles.birthday]}>
          <View style={styles.main}>
            <CakeIcon color={colors.delete} />
            <Text style={styles.text} numberOfLines={1} accessibilityRole="text">{birthdayBoxText(b.name, b.age ?? null)}</Text>
          </View>
          {onClose ? <CloseButton label={closeBirthdayLabel(b.name)} onPress={() => onClose(b.id)} /> : null}
        </View>
      ))}
      {notes.map((n) => {
        const left = today ? countdownText(n.untilDate, today) : '';
        return (
          <View key={n.id} style={[styles.box, styles.note]}>
            <Pressable
              onPress={onOpenNote ? () => onOpenNote(n.id) : undefined}
              disabled={!onOpenNote}
              accessibilityRole="button"
              accessibilityLabel={`Good to know: ${n.text}${left ? `, ${left}` : ''}`}
              style={({ pressed }) => [styles.main, pressed && { opacity: 0.6 }]}
            >
              <InfoIcon color={colors.pickGreen} />
              <Text style={styles.text} numberOfLines={1}>
                {n.text}
              </Text>
              {left ? <Text style={styles.count}>{left}</Text> : null}
            </Pressable>
            {onCloseNote ? <CloseButton label={`Hide ${n.text} for today`} onPress={() => onCloseNote(n.id)} /> : null}
          </View>
        );
      })}
    </View>
  );
}

function CloseButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={{ top: 2, bottom: 2 }} accessibilityRole="button" accessibilityLabel={label} style={styles.close}>
      <Text style={styles.closeText}>×</Text>
    </Pressable>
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
  },
  birthday: { backgroundColor: colors.birthday },
  note: { backgroundColor: colors.goodToKnow },
  main: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, paddingVertical: 8, fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
  count: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  // 44 wide and 40 + 2 + 2 high: a 44-point tap area.
  close: { width: 44, alignSelf: 'stretch', minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: fonts.ui400, fontSize: 20, lineHeight: 22, color: colors.mutedStrong },
});
