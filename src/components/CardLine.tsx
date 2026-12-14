import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
} from 'react-native';
import { colors, fonts, layout } from '@/theme';
import { useReducedMotion } from './useReducedMotion';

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
  /** The task comes from a project's to-do: the mark "Renovation ›" (docs/11-burners.md rule 4). */
  project?: string;
  /** Tapping the mark: Later › Projects. */
  onPressProject?: () => void;
};

type Props = {
  line: CardLineData;
  first?: boolean;
  onToggle?: (id: string) => void;
  onPressText?: (id: string) => void;
  onPressChoose?: (id: string) => void;
  /** Lifted for reordering: shows the two-line grip on the right. */
  lifted?: boolean;
  /** Extra VoiceOver / TalkBack actions on the line (Move up, Move down, Delete). */
  accessibilityActions?: AccessibilityActionInfo[];
  onAccessibilityAction?: (e: AccessibilityActionEvent) => void;
  /** Website: the keyboard points at this line (green 2 px ring). */
  focused?: boolean;
  /** Website: the mouse is over this line (faint tint, and `tools` on the right). */
  hovered?: boolean;
  tools?: ReactNode;
};

/**
 * The circle. Website: ticking it grows the filled circle from 60 % in 0.15 s (owner's web
 * decision, 12 Dec 2026); no movement with reduced motion, and never in the iPhone app.
 */
function TickCircle({ done }: { done: boolean }) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const was = useRef(done);
  useEffect(() => {
    if (Platform.OS === 'web' && done && !was.current && !reduced) {
      scale.setValue(0.6);
      Animated.timing(scale, { toValue: 1, duration: 150, useNativeDriver: false }).start();
    }
    was.current = done;
  }, [done, reduced, scale]);
  return <Animated.View style={[styles.circle, done && styles.circleDone, { transform: [{ scale }] }]} />;
}

/** One 56-high line on a day card. */
export function CardLine({
  line,
  first,
  onToggle,
  onPressText,
  onPressChoose,
  lifted,
  accessibilityActions,
  onAccessibilityAction,
  focused,
  hovered,
  tools,
}: Props) {
  const done = !!line.done;
  return (
    <View style={[styles.row, !first && styles.border, hovered && styles.hovered]}>
      <Pressable
        onPress={() => onToggle?.(line.id)}
        hitSlop={{ top: 16, bottom: 16, left: 20, right: 6 }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={line.text}
        style={styles.circleHit}
      >
        <TickCircle done={done} />
      </Pressable>
      <Pressable
        style={styles.textHit}
        onPress={() => onPressText?.(line.id)}
        accessibilityRole="button"
        accessibilityLabel={`${line.text}${line.highlight ? ', highlight' : ''}${done ? ', done' : ''}`}
        accessibilityHint="Opens the task sheet"
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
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
      {line.project && !tools ? (
        <Pressable
          onPress={line.onPressProject}
          hitSlop={{ top: 9, bottom: 9, left: 4, right: 4 }}
          accessibilityRole="link"
          accessibilityLabel={`Project ${line.project}`}
          accessibilityHint="Opens Later, Projects"
          style={({ pressed }) => [styles.mark, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.markText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {line.project} ›
          </Text>
        </Pressable>
      ) : line.rhythm && !tools ? (
        <Text style={styles.rhythm}>{line.rhythm}</Text>
      ) : null}
      {tools}
      {focused ? <View pointerEvents="none" style={styles.focusRing} /> : null}
      {lifted ? (
        <View style={styles.grip} accessibilityElementsHidden importantForAccessibility="no">
          <View style={styles.gripLine} />
          <View style={styles.gripLine} />
        </View>
      ) : null}
    </View>
  );
}

type EmptyProps = {
  first?: boolean;
  /** The first free line shows a faint "Add a task". */
  showAdd?: boolean;
  /** While typing in the bar above the keyboard, the text shows on this line with a caret. */
  draft?: string | null;
  onPress?: () => void;
};

/** An empty line on the card. */
export function EmptyCardLine({ first, showAdd, draft, onPress }: EmptyProps) {
  if (draft != null) {
    return (
      <View style={[styles.row, !first && styles.border]} accessibilityElementsHidden>
        <View style={styles.circle} />
        <View style={styles.draftWrap}>
          <Text style={[styles.text, { flexShrink: 1 }]} numberOfLines={1}>
            {draft}
          </Text>
          <View style={styles.caret} />
        </View>
      </View>
    );
  }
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
    minHeight: layout.cardRow,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 6,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.cardLine },
  hovered: { backgroundColor: '#FBF8F1' },
  focusRing: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: colors.green,
    borderRadius: 2,
  },
  circleHit: { width: CIRCLE, height: layout.cardRow, justifyContent: 'center' },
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
  textHit: { flex: 1, minHeight: layout.cardRow, justifyContent: 'center', paddingLeft: 12 },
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
  mark: {
    height: 26,
    maxWidth: 140,
    paddingHorizontal: 9,
    borderRadius: 13,
    backgroundColor: colors.project,
    justifyContent: 'center',
    marginLeft: 8,
    marginRight: 8,
  },
  markText: { fontFamily: fonts.ui600, fontSize: 12, color: '#3A4A3D' },
  draftWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 12 },
  caret: { width: 2, height: 20, marginLeft: 1, backgroundColor: colors.green },
  grip: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', gap: 4 },
  gripLine: { width: 16, height: 2, borderRadius: 1, backgroundColor: colors.muted },
  placeholder: { marginLeft: 12, fontFamily: fonts.ui400, fontSize: 15, color: colors.placeholder },
});
