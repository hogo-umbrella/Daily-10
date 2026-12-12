import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  scrollTo,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { cardShadow, colors, fonts, layout, rules } from '@/theme';
import { EmptyCardLine, type CardLineData } from './CardLine';
import { LINE_HEIGHT, SwipeLine, type DragState } from './SwipeLine';

export type DayListLine = CardLineData & { isHabit?: boolean };

export type ScrollInfo = {
  ref: AnimatedRef<Animated.ScrollView>;
  /** Current scroll offset. */
  y: SharedValue<number>;
  /** Top of the scroll area on screen, and its height. */
  top: SharedValue<number>;
  height: SharedValue<number>;
  contentHeight: SharedValue<number>;
};

type Props = {
  lines: DayListLine[];
  scroll: ScrollInfo;
  reduced: boolean;
  /** Text being typed in the bar above the keyboard (null when not typing). */
  draft: string | null;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onAdd: () => void;
  onPressText: (id: string) => void;
  onPressChoose: (id: string) => void;
  setScrollEnabled: (on: boolean) => void;
  /** Website: the line the keyboard points at. */
  focusId?: string | null;
};

const EDGE = 60;
const SPEED = 6;

/**
 * The day card with live lines: ten lines always, more when there are more tasks.
 * Holds the reorder state and auto-scrolls near the top and bottom edge while a line is lifted.
 */
export function DayList({
  lines,
  scroll,
  reduced,
  draft,
  onToggle,
  onRemove,
  onMove,
  onAdd,
  onPressText,
  onPressChoose,
  setScrollEnabled,
  focusId,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const drag: DragState = {
    from: useSharedValue(-1),
    to: useSharedValue(-1),
    fingerY: useSharedValue(0),
    absY: useSharedValue(0),
    offset: useSharedValue(0),
  };
  const scrollStart = useSharedValue(0);
  const count = lines.length;

  // Every frame while a line is lifted: auto-scroll near the edges, then work out where it lands.
  useFrameCallback(() => {
    'worklet';
    if (drag.from.value < 0) return;
    const maxY = Math.max(0, scroll.contentHeight.value - scroll.height.value);
    const rel = drag.absY.value - scroll.top.value;
    let y = scroll.y.value;
    if (rel < EDGE && y > 0) y = Math.max(0, y - SPEED);
    else if (rel > scroll.height.value - EDGE && y < maxY) y = Math.min(maxY, y + SPEED);
    if (y !== scroll.y.value) {
      scrollTo(scroll.ref, 0, y, false);
      scroll.y.set(y);
    }
    const minOff = -drag.from.value * LINE_HEIGHT;
    const maxOff = (count - 1 - drag.from.value) * LINE_HEIGHT;
    const off = Math.min(maxOff, Math.max(minOff, drag.fingerY.value + (y - scrollStart.value)));
    drag.offset.set(off);
    drag.to.set(Math.round(drag.from.value + off / LINE_HEIGHT));
  });

  const slotStyle = useAnimatedStyle(() => ({
    opacity: drag.from.value >= 0 ? 1 : 0,
    transform: [{ translateY: Math.max(0, drag.to.value) * LINE_HEIGHT }],
  }));

  const empties = Math.max(0, rules.maxLines - count);

  return (
    <>
      <View style={styles.card}>
        {/* Tinted slot where the lifted line will land. */}
        <Animated.View pointerEvents="none" style={[styles.slot, slotStyle]} />
        {lines.map((line, i) => (
          <SwipeLine
            key={line.id}
            line={line}
            index={i}
            count={count}
            first={i === 0}
            drag={drag}
            reduced={reduced}
            openId={openId}
            setOpenId={setOpenId}
            onToggle={onToggle}
            onRemove={onRemove}
            onMove={onMove}
            onLift={() => {
              scrollStart.set(scroll.y.value);
              setScrollEnabled(false);
            }}
            onDrop={() => {
              drag.from.set(-1);
              drag.to.set(-1);
              drag.offset.set(0);
              setScrollEnabled(true);
            }}
            onPressText={onPressText}
            onPressChoose={onPressChoose}
            focused={focusId === line.id}
          />
        ))}
        {Array.from({ length: empties }, (_, i) => (
          <EmptyCardLine
            key={`empty-${i}`}
            first={count === 0 && i === 0}
            showAdd={i === 0}
            draft={i === 0 ? draft : null}
            onPress={onAdd}
          />
        ))}
      </View>
      {empties === 0 ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel="Add a task"
          style={styles.addBelow}
        >
          <Text style={styles.plus}>+</Text>
          <Text style={styles.addBelowText}>{draft != null ? draft || 'Add a task' : 'Add a task'}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    ...cardShadow,
  },
  slot: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: LINE_HEIGHT,
    backgroundColor: '#EFEAE0',
  },
  addBelow: {
    minHeight: layout.touch,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingRight: 12,
  },
  plus: {
    width: 11,
    marginLeft: 20,
    marginRight: 10,
    textAlign: 'center',
    fontFamily: fonts.ui400,
    fontSize: 18,
    color: colors.mutedStrong,
  },
  addBelowText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong },
});
