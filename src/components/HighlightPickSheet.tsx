// Okido item 1, "Choose one": a small sheet with every open line on today's card (habits,
// repeating and one-off tasks, in card order); tapping one makes it
// today's highlight (the usual one-highlight rule in repo.setHighlight still applies).
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { TextButton } from './Buttons';
import { Sheet } from './Sheet';

type Props = {
  visible: boolean;
  tasks: { id: string; text: string }[];
  onPick: (id: string) => void;
  onClose: () => void;
};

export function HighlightPickSheet({ visible, tasks, onPick, onClose }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="Choose today's highlight">
      <Text style={styles.title} accessibilityRole="header">
        Today’s highlight
      </Text>
      <ScrollView style={styles.list} bounces={false} persistentScrollbar showsVerticalScrollIndicator>
        {tasks.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => onPick(t.id)}
            accessibilityRole="button"
            accessibilityLabel={`Make ${t.text} the highlight`}
            style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.greenTint }]}
          >
            <View style={styles.circle} />
            <Text style={styles.optionText}>
              {t.text}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View>
        <TextButton label="Cancel" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.serif500, fontSize: 24, lineHeight: 29, color: colors.ink },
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
  optionText: { flex: 1, fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
});
