import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout, rules } from '@/theme';

type Props = {
  /** e.g. "Pick up parcel deleted". Null hides the bar. */
  message: string | null;
  onUndo: () => void;
  /** Called after 5 seconds without Undo. */
  onTimeout: () => void;
};

/** Ink bar with card-coloured text and "Undo" on the right; disappears after 5 seconds. */
export function UndoBar({ message, onUndo, onTimeout }: Props) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onTimeout, rules.undoSeconds * 1000);
    return () => clearTimeout(t);
  }, [message, onTimeout]);

  if (!message) return null;
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={styles.text} numberOfLines={2}>
        {message}
      </Text>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel="Undo"
        style={styles.undo}
      >
        <Text style={styles.undoText}>Undo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: layout.field,
    borderRadius: layout.radius,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
  },
  text: { flex: 1, fontFamily: fonts.ui400, fontSize: 14, color: colors.card },
  undo: { minHeight: layout.touch, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  undoText: { fontFamily: fonts.ui600, fontSize: 14, color: colors.card },
});
