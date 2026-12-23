// A small sheet with a short list to pick from: today's highlight (the front burner's to-dos,
// owner, 23 Dec 2026) and the front-burner nudge ("Pick one").
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { TextButton } from './Buttons';
import { Sheet } from './Sheet';

type Props = {
  visible: boolean;
  /** note: a small grey word on the right ("next"). */
  tasks: { id: string; text: string; note?: string }[];
  onPick: (id: string) => void;
  onClose: () => void;
  /** The same short list for another choice (the front-burner nudge: "Pick one"). */
  title?: string;
  subtitle?: string;
  pickLabel?: (text: string) => string;
  /** Rows under the list that open something else ("Something else for Hogo…"). */
  more?: { label: string; onPress: () => void }[];
  /** The button at the bottom: "Cancel", or "Back" on a second step. */
  back?: { label: string; onPress: () => void };
};

export function HighlightPickSheet({ visible, tasks, onPick, onClose, title = 'Today’s highlight', subtitle, pickLabel, more = [], back }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel={title}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      <ScrollView style={styles.list} bounces={false} persistentScrollbar showsVerticalScrollIndicator>
        {tasks.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => onPick(t.id)}
            accessibilityRole="button"
            accessibilityLabel={pickLabel ? pickLabel(t.text) : `Make ${t.text} the highlight`}
            style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.greenTint }]}
          >
            <View style={styles.circle} />
            <Text style={styles.optionText}>
              {t.text}
            </Text>
            {t.note ? <Text style={styles.note}>{t.note}</Text> : null}
          </Pressable>
        ))}
        {more.map((m) => (
          <Pressable
            key={m.label}
            onPress={m.onPress}
            accessibilityRole="button"
            accessibilityLabel={m.label}
            style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.greenTint }]}
          >
            <Text style={styles.optionText}>{m.label}</Text>
            <Text style={styles.note}>›</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View>
        <TextButton label={back?.label ?? 'Cancel'} onPress={back?.onPress ?? onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.serif500, fontSize: 24, lineHeight: 29, color: colors.ink },
  subtitle: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, marginTop: -6 },
  list: { maxHeight: 52 * 7 },
  option: {
    minHeight: 52,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  circle: { width: 11, height: 11, borderRadius: 5.5, borderWidth: 1.5, borderColor: colors.muted },
  note: { fontFamily: fonts.ui400, fontSize: 14, color: colors.muted },
  optionText: { flex: 1, fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
});
