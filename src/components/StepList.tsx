import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, fonts } from '@/theme';

export type StepLine = {
  id: string;
  text: string;
  done: boolean;
  /** The next open step: tinted, with "next" on the right. */
  isNext: boolean;
  /** Small note for a step that is already on a day ("Sat 6"). */
  planned?: string | null;
};

type Props = {
  steps: StepLine[];
  reduced: boolean;
  onPress: (id: string) => void;
  onToggle: (id: string) => void;
  onReorder: (orderedIds: string[]) => void;
  setScrollEnabled?: (on: boolean) => void;
};

export const STEP_INK = '#3A4A3D';
export const STEP_BORDER = '#C5CBB6';

type Drag = {
  from: SharedValue<number>;
  to: SharedValue<number>;
  dy: SharedValue<number>;
  heights: SharedValue<number[]>;
};

/** Where the lifted step lands: the slot whose middle the lifted step's middle has passed. */
function targetIndex(heights: number[], from: number, dy: number): number {
  'worklet';
  const tops: number[] = [];
  let y = 0;
  for (let i = 0; i < heights.length; i++) {
    tops.push(y);
    y += heights[i] ?? 48;
  }
  const mid = tops[from] + (heights[from] ?? 48) / 2 + dy;
  let to = 0;
  for (let i = 0; i < heights.length; i++) {
    if (mid > tops[i] + (heights[i] ?? 48) / 2) to = i;
  }
  if (mid < tops[0] + (heights[0] ?? 48) / 2) to = 0;
  return to;
}

/**
 * The steps on a project card. Tap a step to change it; press and hold, then drag to
 * change the order (no buttons).
 */
export function StepList({ steps, reduced, onPress, onToggle, onReorder, setScrollEnabled }: Props) {
  const drag: Drag = {
    from: useSharedValue(-1),
    to: useSharedValue(-1),
    dy: useSharedValue(0),
    heights: useSharedValue<number[]>([]),
  };
  // Row heights by step id (a done step can take two lines); kept in card order for the worklets.
  const heightById = useRef(new Map<string, number>());
  const order = steps.map((s) => s.id).join(',');
  const syncHeights = () => drag.heights.set(steps.map((s) => heightById.current.get(s.id) ?? 48));
  useEffect(() => {
    drag.heights.set(order.split(',').map((id) => heightById.current.get(id) ?? 48));
  }, [order, drag.heights]);
  const drop = (from: number, to: number) => {
    setScrollEnabled?.(true);
    if (from !== to && to >= 0) {
      const ids = steps.map((s) => s.id);
      const [it] = ids.splice(from, 1);
      ids.splice(to, 0, it);
      onReorder(ids);
    }
    drag.from.set(-1);
    drag.to.set(-1);
    drag.dy.set(0);
  };
  return (
    <View>
      {steps.map((s, i) => (
        <StepRow
          key={s.id}
          step={s}
          index={i}
          count={steps.length}
          drag={drag}
          reduced={reduced}
          onPress={onPress}
          onToggle={onToggle}
          onLift={() => setScrollEnabled?.(false)}
          onDrop={drop}
          onMoveA11y={(from, to) => drop(from, to)}
          onHeight={(h) => {
            heightById.current.set(s.id, h);
            syncHeights();
          }}
        />
      ))}
    </View>
  );
}

function StepRow({
  step,
  index,
  count,
  drag,
  reduced,
  onPress,
  onToggle,
  onLift,
  onDrop,
  onMoveA11y,
  onHeight,
}: {
  step: StepLine;
  index: number;
  count: number;
  drag: Drag;
  reduced: boolean;
  onPress: (id: string) => void;
  onToggle: (id: string) => void;
  onLift: () => void;
  onDrop: (from: number, to: number) => void;
  onMoveA11y: (from: number, to: number) => void;
  onHeight: (h: number) => void;
}) {
  const [lifted, setLifted] = useState(false);
  const dur = reduced ? 0 : 160;
  const startY = useSharedValue(0);
  const armed = useSharedValue(false);

  const lift = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setLifted(true);
    onLift();
  };
  const drop = (from: number, to: number) => {
    setLifted(false);
    onDrop(from, to);
  };

  const hold = Gesture.LongPress()
    .minDuration(300)
    .maxDistance(100000)
    .onTouchesDown((e, state) => {
      armed.set(false);
      startY.set(e.allTouches[0]?.absoluteY ?? 0);
      if (e.numberOfTouches > 1) state.fail();
    })
    .onStart(() => {
      armed.set(true);
      drag.from.set(index);
      drag.to.set(index);
      drag.dy.set(0);
      runOnJS(lift)();
    })
    .onTouchesMove((e, state) => {
      const y = e.allTouches[0]?.absoluteY ?? startY.value;
      if (!armed.value) {
        if (Math.abs(y - startY.value) > 10) state.fail();
        return;
      }
      if (drag.from.value !== index) return;
      const h = drag.heights.value;
      let minDy = 0;
      let maxDy = 0;
      for (let i = 0; i < index; i++) minDy -= h[i] ?? 48;
      for (let i = index + 1; i < count; i++) maxDy += h[i] ?? 48;
      const dy = Math.min(maxDy, Math.max(minDy, y - startY.value));
      drag.dy.set(dy);
      drag.to.set(targetIndex(h, index, dy));
    })
    .onFinalize(() => {
      armed.set(false);
      if (drag.from.value !== index) return;
      runOnJS(drop)(index, drag.to.value);
    });

  const style = useAnimatedStyle(() => {
    const from = drag.from.value;
    const to = drag.to.value;
    if (from === index) return { transform: [{ translateY: drag.dy.value }], zIndex: 10 };
    const liftedH = from >= 0 ? (drag.heights.value[from] ?? 48) : 0;
    let shift = 0;
    if (from >= 0) {
      if (from < index && index <= to) shift = -liftedH;
      else if (to <= index && index < from) shift = liftedH;
    }
    return { transform: [{ translateY: from >= 0 ? withTiming(shift, { duration: dur }) : 0 }], zIndex: 0 };
  });

  const actions = [
    ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
    ...(index < count - 1 ? [{ name: 'moveDown', label: 'Move down' }] : []),
  ];

  return (
    <Animated.View
      style={style}
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
    >
      <GestureDetector gesture={hold}>
        <View
          style={[
            styles.row,
            step.isNext && styles.next,
            lifted && styles.lifted,
          ]}
        >
          <Pressable
            onPress={() => onToggle(step.id)}
            hitSlop={{ top: 14, bottom: 14, left: 20, right: 6 }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: step.done }}
            accessibilityLabel={step.text}
            style={styles.circleHit}
          >
            <View style={[styles.circle, step.done && styles.circleDone]} />
          </Pressable>
          <Pressable
            onPress={() => onPress(step.id)}
            accessibilityRole="button"
            accessibilityLabel={`${step.text}${step.done ? ', done' : step.isNext ? ', next' : ''}`}
            accessibilityHint="Opens the step"
            accessibilityActions={actions}
            onAccessibilityAction={(e) =>
              onMoveA11y(index, e.nativeEvent.actionName === 'moveUp' ? index - 1 : index + 1)
            }
            style={styles.textHit}
          >
            <Text style={[styles.text, step.done && styles.doneText]}>{step.text}</Text>
            {step.done ? (
              <Text style={styles.note}>done</Text>
            ) : step.planned ? (
              <Text style={[styles.note, step.isNext && styles.nextNote]}>{step.planned}</Text>
            ) : step.isNext ? (
              <Text style={[styles.note, styles.nextNote]}>next</Text>
            ) : null}
          </Pressable>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: STEP_BORDER,
    backgroundColor: colors.project,
  },
  next: { backgroundColor: '#D5DAC8' },
  lifted: {
    borderRadius: 8,
    borderTopWidth: 0,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  circleHit: { width: 12, minHeight: 48, justifyContent: 'center' },
  circle: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: STEP_INK },
  circleDone: { backgroundColor: STEP_INK },
  textHit: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  text: { flex: 1, fontFamily: fonts.ui400, fontSize: 15, lineHeight: 20, color: colors.ink },
  doneText: { color: '#4E5A4F', textDecorationLine: 'line-through' },
  note: { fontFamily: fonts.ui400, fontSize: 12, color: '#4E5A4F' },
  nextNote: { fontFamily: fonts.ui600, color: '#34503A' },
});
