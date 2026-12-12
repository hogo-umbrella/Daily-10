import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors, fonts, layout } from '@/theme';

export type RowAction = {
  key: string;
  label: string;
  width: number;
  background: string;
  color: string;
};

type Props = {
  id: string;
  text: string;
  /** Small note on the right: "from Mon 15", "2 weeks". */
  note?: string | null;
  /** Card colour (the row covers the revealed buttons with it). */
  background: string;
  /** Border colour between rows; none on the first row. */
  borderColor: string;
  first: boolean;
  /** Projects show names only (no circle) and a chevron. */
  variant?: 'task' | 'project';
  /** Revealed by a swipe to the right, left to right (Next: To today; Someday: To Next, Project). */
  rightActions?: RowAction[];
  /** Revealed by a swipe to the left, left to right (Next: Someday, Delete). */
  leftActions?: RowAction[];
  /** Swiping all the way acts at once with this action (a key of the actions above). */
  fullRight?: string;
  fullLeft?: string;
  onAction: (id: string, key: string) => void;
  onPress: (id: string) => void;
  onToggle?: (id: string) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  reduced: boolean;
  /** Website on a laptop: this project is open beside the list (a darker tint). */
  selected?: boolean;
};

const ROW = layout.row;
/** The open project's row on a laptop (design DProject). */
const SELECTED = '#D5DCC9';
const sum = (a: RowAction[]) => a.reduce((n, x) => n + x.width, 0);

function haptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/**
 * A row on a Later list with the one swipe rule: right moves forward, left removes.
 * A short swipe reveals the buttons; a swipe all the way acts at once.
 */
export function LaterRow({
  id,
  text,
  note,
  background,
  borderColor,
  first,
  variant = 'task',
  rightActions = [],
  leftActions = [],
  fullRight,
  fullLeft,
  onAction,
  onPress,
  onToggle,
  openId,
  setOpenId,
  reduced,
  selected = false,
}: Props) {
  const { width } = useWindowDimensions();
  const tx = useSharedValue(0);
  const dur = reduced ? 0 : 180;
  const rightW = sum(rightActions);
  const leftW = sum(leftActions);
  const firstRightW = rightActions[0]?.width ?? 0;
  const full = width * 0.62;

  // Only one row is open at a time.
  useEffect(() => {
    if (openId !== id) tx.set(withTiming(0, { duration: dur }));
  }, [openId, id, tx, dur]);

  const act = (key: string) => {
    haptic();
    setOpenId(null);
    tx.set(0);
    onAction(id, key);
  };

  const swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      let x = e.translationX;
      if (x > 0 && !rightW) x = 0;
      if (x < 0 && !leftW) x = 0;
      tx.set(x);
    })
    .onEnd((e) => {
      const x = tx.value;
      if (x > 0) {
        if (fullRight && (x > full || (x > rightW + 40 && e.velocityX > 1200))) {
          tx.set(withTiming(width, { duration: dur }, () => runOnJS(act)(fullRight)));
        } else if (x > rightW * 0.9 && rightActions.length > 1) {
          tx.set(withTiming(rightW, { duration: dur }));
          runOnJS(setOpenId)(id);
        } else if (x > 50) {
          tx.set(withTiming(firstRightW, { duration: dur }));
          runOnJS(setOpenId)(id);
        } else tx.set(withTiming(0, { duration: dur }));
      } else if (x < 0) {
        if (fullLeft && (x < -full || (x < -leftW - 40 && e.velocityX < -1200))) {
          tx.set(withTiming(-width, { duration: dur }, () => runOnJS(act)(fullLeft)));
        } else if (x < -50) {
          tx.set(withTiming(-leftW, { duration: dur }));
          runOnJS(setOpenId)(id);
        } else tx.set(withTiming(0, { duration: dur }));
      }
    });

  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  const rightBg = useAnimatedStyle(() => ({ opacity: tx.value > 0 ? 1 : 0 }));
  const leftBg = useAnimatedStyle(() => ({ opacity: tx.value < 0 ? 1 : 0 }));
  // Past all the buttons, only the action that a full swipe takes stays visible.
  const rightExtra = useAnimatedStyle(() => ({ opacity: tx.value > rightW + 24 ? 0 : 1 }));
  const leftExtra = useAnimatedStyle(() => ({ opacity: tx.value < -leftW - 24 ? 0 : 1 }));

  const rightFull = rightActions.find((a) => a.key === fullRight) ?? rightActions[0];
  const leftFull = leftActions.find((a) => a.key === fullLeft) ?? leftActions[leftActions.length - 1];

  const a11yActions = [...rightActions, ...leftActions].map((a) => ({ name: a.key, label: a.label }));

  return (
    <View style={styles.wrap}>
      {rightActions.length ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.rightBg, { backgroundColor: rightFull?.background }, rightBg]}
        >
          {rightActions.map((a) => (
            <Animated.View key={a.key} style={a.key === rightFull?.key ? null : rightExtra}>
              <Pressable
                onPress={() => act(a.key)}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                style={[styles.action, { width: a.width, backgroundColor: a.background }]}
              >
                <Text style={[styles.actionText, { color: a.color }]}>{a.label}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}
      {leftActions.length ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.leftBg, { backgroundColor: leftFull?.background }, leftBg]}
        >
          {leftActions.map((a) => (
            <Animated.View key={a.key} style={a.key === leftFull?.key ? null : leftExtra}>
              <Pressable
                onPress={() => act(a.key)}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                style={[styles.action, { width: a.width, backgroundColor: a.background }]}
              >
                <Text style={[styles.actionText, { color: a.color }]}>{a.label}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}

      <GestureDetector gesture={swipe}>
        <Animated.View
          style={[
            styles.content,
            { backgroundColor: selected ? SELECTED : background },
            !first && { borderTopWidth: 1, borderTopColor: borderColor },
            variant === 'project' && styles.projectContent,
            contentStyle,
          ]}
        >
          {variant === 'task' ? (
            <Pressable
              onPress={() => (openId ? setOpenId(null) : onToggle?.(id))}
              hitSlop={{ top: 16, bottom: 16, left: 16, right: 6 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: false }}
              accessibilityLabel={`${text}, mark as done`}
              style={styles.circleHit}
            >
              <View style={styles.circle} />
            </Pressable>
          ) : null}
          <Pressable
            style={styles.textHit}
            onPress={() => (openId ? setOpenId(null) : onPress(id))}
            accessibilityRole="button"
            accessibilityLabel={note ? `${text}, ${note}` : text}
            accessibilityActions={a11yActions}
            onAccessibilityAction={(e) => act(e.nativeEvent.actionName)}
          >
            <Text
              numberOfLines={1}
              style={[styles.text, variant === 'project' && styles.projectText]}
            >
              {text}
            </Text>
            {note ? <Text style={styles.note}>{note}</Text> : null}
            {variant === 'project' ? <Text style={styles.chevron}>›</Text> : null}
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** The faint last line: "Add a task" (or "New project"); becomes a field while typing. */
export function FaintLine({
  label,
  first,
  borderColor,
  circle = true,
  color = '#6B6253',
  onPress,
  children,
}: {
  label: string;
  first: boolean;
  borderColor: string;
  circle?: boolean;
  color?: string;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.content,
        styles.faint,
        !circle && styles.projectContent,
        !first && { borderTopWidth: 1, borderTopColor: borderColor },
      ]}
    >
      {circle ? (
        <View style={styles.circleHit}>
          <View style={[styles.circle, styles.circleFaint]} />
        </View>
      ) : null}
      {children ?? <Text style={[styles.text, { color }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: ROW },
  rightBg: { flexDirection: 'row', justifyContent: 'flex-start' },
  leftBg: { flexDirection: 'row', justifyContent: 'flex-end' },
  action: { height: '100%', minHeight: ROW, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: fonts.ui600, fontSize: 14 },
  content: {
    minHeight: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  projectContent: { minHeight: 56, paddingLeft: 16, paddingRight: 12 },
  faint: { backgroundColor: 'transparent' },
  circleHit: { width: 11, height: ROW, justifyContent: 'center', marginRight: 12 },
  circle: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.muted,
    backgroundColor: colors.card,
  },
  circleFaint: { borderColor: colors.emptyRing },
  textHit: { flex: 1, minHeight: ROW, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink },
  projectText: { fontFamily: fonts.ui600 },
  note: { fontFamily: fonts.ui400, fontSize: 12, color: '#6B6253' },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.ink },
});
