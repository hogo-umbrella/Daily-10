import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { clickWords } from '@/lib/webWords';
import { colors, fonts, layout } from '@/theme';
import { Sheet } from './Sheet';
import { TopBar } from './TopBar';
import { useWebLayout } from './useWebLayout';

/** "‹ Menu", the screen title (Newsreader 24) and the short explanation under it (App-Menu). */
export function MenuHeader({
  title,
  description,
  back = 'Menu',
  onBack,
}: {
  title: string;
  description?: string;
  back?: string;
  onBack?: () => void;
}) {
  // Website on a laptop: the Menu rows stay beside the screen, so "‹ Menu" is not needed.
  const noBack = useWebLayout() === 'laptop' && back === 'Menu' && !onBack;
  return (
    <View>
      {noBack ? null : <TopBar back={{ label: back, onPress: onBack }} right="none" />}
      <Text style={[styles.title, noBack && styles.titleBeside]} accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text style={styles.desc}>{clickWords(description, Platform.OS === 'web')}</Text> : null}
    </View>
  );
}

/** A Menu row: 52 high, line on top, title 16/600 on the left, value and › on the right. */
export function MenuRow({
  title,
  subtitle,
  value,
  onPress,
  color,
  chevron = true,
  style,
  borderTop = true,
  oneLine = false,
  label,
}: {
  title: string;
  /** A small grey line under the title (e.g. "from Claude"). */
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  color?: string;
  chevron?: boolean;
  style?: StyleProp<ViewStyle>;
  borderTop?: boolean;
  /** Always one line: a long title ends in "…", the value keeps its room. */
  oneLine?: boolean;
  /** What VoiceOver reads, when it should say more than the row shows. */
  label?: string;
}) {
  const right = chevron ? (value ? `${value} ›` : '›') : (value ?? '');
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label ?? [title, subtitle, value].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, borderTop && styles.rowBorder, pressed && { opacity: 0.6 }, style]}
    >
      {subtitle ? (
        <View style={styles.rowTitles}>
          <Text style={[styles.rowTitle, color ? { color } : null]}>{title}</Text>
          <Text style={styles.rowSubtitle}>{subtitle}</Text>
        </View>
      ) : (
        <Text style={[styles.rowTitle, oneLine && styles.rowTitleOne, color ? { color } : null]} numberOfLines={oneLine ? 1 : undefined}>
          {title}
        </Text>
      )}
      {right ? (
        <Text style={[styles.rowValue, oneLine && styles.rowValueOne]} numberOfLines={oneLine ? 1 : undefined}>
          {right}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Closing line under the last row. */
export function EndLine() {
  return <View style={styles.rowBorder} />;
}

/** Faint last line: "Add a habit", "Add a resolution", "Add a birthday". */
export function FaintRow({
  label,
  onPress,
  indent = 0,
  height = 48,
  borderTop = false,
  borderBottom = false,
  borderColor = colors.hairline,
}: {
  label: string;
  onPress: () => void;
  indent?: number;
  height?: number;
  borderTop?: boolean;
  borderBottom?: boolean;
  borderColor?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.faint,
        { minHeight: height, paddingLeft: indent },
        borderTop && { borderTopWidth: 1, borderTopColor: borderColor },
        borderBottom && { borderBottomWidth: 1, borderBottomColor: borderColor },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Text style={styles.faintText}>{label}</Text>
    </Pressable>
  );
}

/**
 * A row that can be swiped left to reveal one red action (Delete / Stop); a swipe all the
 * way acts at once. The same action is also offered for VoiceOver.
 */
export function SwipeLeftRow({
  id,
  actionLabel,
  onAction,
  openId,
  setOpenId,
  reduced,
  children,
}: {
  id: string;
  actionLabel: string;
  onAction: () => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  reduced: boolean;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const tx = useSharedValue(0);
  const dur = reduced ? 0 : 180;
  const W = 96;

  useEffect(() => {
    if (openId !== id) tx.set(withTiming(0, { duration: dur }));
  }, [openId, id, tx, dur]);

  const act = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setOpenId(null);
    tx.set(0);
    onAction();
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      tx.set(Math.min(0, e.translationX));
    })
    .onEnd((e) => {
      const x = tx.value;
      if (x < -width * 0.6 || (x < -W - 40 && e.velocityX < -1200)) {
        tx.set(withTiming(-width, { duration: dur }, () => runOnJS(act)()));
      } else if (x < -50) {
        tx.set(withTiming(-W, { duration: dur }));
        runOnJS(setOpenId)(id);
      } else tx.set(withTiming(0, { duration: dur }));
    });

  const content = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  const bg = useAnimatedStyle(() => ({ opacity: tx.value < 0 ? 1 : 0 }));

  return (
    <View
      accessible={false}
      accessibilityActions={[{ name: 'act', label: actionLabel }]}
      onAccessibilityAction={act}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.swipeBg, bg]}>
        <Pressable onPress={act} accessibilityRole="button" accessibilityLabel={actionLabel} style={[styles.swipeAction, { width: W }]}>
          <Text style={styles.swipeText}>{actionLabel}</Text>
        </Pressable>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ backgroundColor: colors.bg }, content]}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

/** "Delete Move?" (App-Resolution-Change): a sheet that asks first, red button and "Keep it". */
export function DeleteSheet({
  visible,
  title,
  text,
  note,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  text: string;
  note?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onCancel} accessibilityLabel={title} style={styles.deleteSheet}>
      <Text style={styles.sheetTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.deleteText}>{text}</Text>
      {note ? <Text style={styles.deleteNote}>{note}</Text> : null}
      <Pressable
        onPress={onConfirm}
        accessibilityRole="button"
        style={({ pressed }) => [styles.danger, pressed && { opacity: 0.8 }]}
      >
        <Text style={styles.dangerText}>{confirmLabel}</Text>
      </Pressable>
      <View style={{ height: 8 }} />
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        style={({ pressed }) => [styles.keep, pressed && { opacity: 0.8 }]}
      >
        <Text style={styles.keepText}>Keep it</Text>
      </Pressable>
    </Sheet>
  );
}

/** Seven round day toggles, 44 each (Weekly review: Day; habit: Set days). */
export function DayCircles({
  selected,
  onToggle,
  letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
}: {
  selected: number[];
  onToggle: (isoDay: number) => void;
  letters?: string[];
}) {
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return (
    <View style={styles.days}>
      {letters.map((l, i) => {
        const on = selected.includes(i + 1);
        return (
          <Pressable
            key={i}
            onPress={() => onToggle(i + 1)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={names[i]}
            style={[styles.day, on && styles.dayOn]}
          >
            <Text style={[styles.dayText, on && styles.dayTextOn]}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small label 13/500 above a field or group ("How often", "Day", "Time"). */
export function GroupLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.groupLabel}>{children}</Text>;
}

/**
 * The bar above a number pad (which has no return key): optional chips (usual times) and
 * Done. Put it last inside a Sheet so it sits on the keyboard.
 */
export function DoneBar({ chips = [], onChip }: { chips?: string[]; onChip?: (c: string) => void }) {
  return (
    <View style={styles.doneBar}>
      <View style={styles.chips}>
        {chips.map((c) => (
          <Pressable
            key={c}
            onPress={() => onChip?.(c)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={styles.chip}
            accessibilityRole="button"
            accessibilityLabel={`Time ${c}`}
          >
            <Text style={styles.chipText}>{c}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => Keyboard.dismiss()} style={styles.doneBtn} accessibilityRole="button">
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </View>
  );
}

export const menuStyles = StyleSheet.create({
  scroll: { paddingBottom: 28, flexGrow: 1 },
});

const styles = StyleSheet.create({
  title: { fontFamily: fonts.serif500, fontSize: 24, color: colors.ink, paddingBottom: 4 },
  // Laptop: no "‹ Menu" above it, so it lines up with the Menu title on the left.
  titleBeside: { minHeight: layout.topBar, paddingTop: 0, paddingBottom: 0, lineHeight: layout.topBar },
  desc: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong, paddingBottom: 6 },
  row: {
    minHeight: layout.row,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.hairline },
  rowTitle: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  rowTitleOne: { flex: 1, fontFamily: fonts.ui500 },
  rowTitles: { flexShrink: 1, gap: 2, paddingVertical: 8 },
  rowSubtitle: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  rowValue: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, textAlign: 'right' },
  rowValueOne: { flexShrink: 0, maxWidth: '55%', fontVariant: ['tabular-nums'] },
  faint: { justifyContent: 'center' },
  faintText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.placeholder },
  swipeBg: { flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: colors.delete },
  swipeAction: { height: '100%', alignItems: 'center', justifyContent: 'center' },
  swipeText: { fontFamily: fonts.ui600, fontSize: 14, color: colors.card },
  deleteSheet: { paddingTop: 16, gap: 0 },
  sheetTitle: { fontFamily: fonts.serif500, fontSize: 22, color: colors.ink, minHeight: 44, textAlignVertical: 'center', paddingTop: 8 },
  deleteText: { fontFamily: fonts.ui400, fontSize: 15, lineHeight: 22, color: colors.ink, paddingBottom: 18 },
  deleteNote: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 21, color: colors.mutedStrong, paddingBottom: 18 },
  danger: {
    minHeight: layout.button,
    borderRadius: layout.radius,
    backgroundColor: colors.delete,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { fontFamily: fonts.ui600, fontSize: 15, color: colors.card },
  keep: {
    minHeight: layout.button,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { backgroundColor: colors.green, borderColor: colors.green },
  dayText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  dayTextOn: { fontFamily: fonts.ui600, color: colors.card },
  doneBar: {
    minHeight: 44,
    marginHorizontal: -layout.padX,
    marginBottom: -20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingRight: 6,
    backgroundColor: colors.keyboardBar,
    borderTopWidth: 1,
    borderTopColor: '#C9C2B4',
  },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.ink, justifyContent: 'center' },
  chipText: { fontFamily: fonts.ui400, fontSize: 13, color: colors.ink },
  doneBtn: { minHeight: layout.touch, paddingHorizontal: 10, justifyContent: 'center' },
  doneText: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  groupLabel: { fontFamily: fonts.ui500, fontSize: 13, color: colors.mutedStrong, paddingBottom: 6 },
});
