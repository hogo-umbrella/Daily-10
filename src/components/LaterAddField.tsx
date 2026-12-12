import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fonts, layout, LATER_SPACING } from '@/theme';

type Props = {
  label: string;
  background: string;
  /** Types the task in place; one ✓ saves it and closes the keyboard. */
  onAdd?: (text: string) => void;
  /** Instead of typing: opens something (Projects: the New project card). */
  onPress?: () => void;
  /** Opens the field for typing whenever this number goes up (Okido A6 "Add to Someday"). */
  openSignal?: number;
};

/**
 * The "Add a task" / "Add a project" field on top of a Later tab (feedback round 1, item 3),
 * in the list's own colour. Typing (item 2): ✓ with text saves and closes the keyboard, ✓ on an
 * empty field only closes it, a quick second ✓ is ignored, and text left by tapping outside
 * stays for the next time.
 */
export function LaterAddField({ label, background, onAdd, onPress, openSignal = 0 }: Props) {
  const [typing, setTyping] = useState(false);
  const [kept, setKept] = useState('');
  const draft = useRef('');
  const lastSubmit = useRef(0);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Opened from outside: start typing (the field focuses itself when it appears).
  const [seenSignal, setSeenSignal] = useState(openSignal);
  if (openSignal !== seenSignal) {
    setSeenSignal(openSignal);
    if (openSignal && !onPress) setTyping(true);
  }

  const submit = () => {
    const now = Date.now();
    if (now - lastSubmit.current < 500) return;
    lastSubmit.current = now;
    const t = draft.current.trim();
    if (t) onAdd?.(t);
    draft.current = '';
    setKept('');
    inputRef.current?.blur();
  };

  return (
    <View style={[styles.shadow, { backgroundColor: background }]}>
      <Pressable
        onPress={() => {
          if (onPress) onPress();
          else {
            draft.current = kept;
            setTyping(true);
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.field}
      >
        <View style={styles.circleHit}>
          <View style={styles.circle} />
        </View>
        {typing ? (
          <TextInput
            ref={inputRef}
            autoFocus
            defaultValue={kept}
            onChangeText={(t) => {
              draft.current = t;
            }}
            onFocus={() => {
              draft.current = kept;
            }}
            onSubmitEditing={submit}
            onBlur={() => {
              setKept(draft.current);
              setTyping(false);
            }}
            placeholder={label}
            placeholderTextColor={colors.placeholder}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            autoCapitalize="sentences"
            selectionColor={colors.green}
            cursorColor={colors.green}
            accessibilityLabel={label}
            style={styles.input}
          />
        ) : (
          <Text style={styles.label} numberOfLines={1}>
            {kept || label}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    borderRadius: layout.cardRadius,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  field: {
    height: LATER_SPACING.addHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  circleHit: { width: 11, justifyContent: 'center', marginRight: 12 },
  circle: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5, borderColor: colors.emptyRing, backgroundColor: colors.card },
  label: { flex: 1, fontFamily: fonts.ui400, fontSize: 15, color: '#6B6253' },
  input: { flex: 1, height: LATER_SPACING.addHeight, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, padding: 0 },
});
