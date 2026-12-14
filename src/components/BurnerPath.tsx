// The front burner's to-dos as a path (design App-Burners-Path, screens 1, 7b, 8a): dots, not
// numbers. Done = filled green circle with a tick, struck through; next = green ring with a dot,
// semibold; other open ones = a small hollow dot. The line is green up to "next", pale after it.
// Press and hold, then drag, to change the order (the iPhone); VoiceOver has Move up / Move down.
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { todoA11yLabel } from '@/lib/burners';
import { colors, fonts } from '@/theme';

export const PATH = {
  green: colors.green,
  pale: '#CBD2BF',
  dot: '#8C9A86',
  action: '#3A4A3D',
  todayText: '#34503A',
  row: 52,
  /** Finished: the whole path is green and a little tighter (8a). */
  rowTight: 42,
} as const;

export type PathTodo = {
  id: string;
  text: string;
  done: boolean;
  isNext: boolean;
  /** "today", "Thu" (burners.pathDayLabel), or null. */
  day: string | null;
};

type Props = {
  todos: PathTodo[];
  /** Website with a mouse (tablet and laptop): hovering a row shows Put on today, Tomorrow and a grip to drag. */
  hoverTools?: boolean;
  /** Website keys: the to-do ↑ ↓ point at (a green ring). */
  focusedId?: string | null;
  onToday?: (id: string) => void;
  onTomorrow?: (id: string) => void;
  reduced: boolean;
  /** Finished: tighter rows, no "+ Add a to-do" on the path. */
  finished?: boolean;
  onPress: (id: string) => void;
  onToggle: (id: string) => void;
  onReorder: (orderedIds: string[]) => void;
  onAdd?: () => void;
  /** Shown in place of the "+ Add a to-do" row (the field while typing). */
  addRow?: ReactNode;
  setScrollEnabled?: (on: boolean) => void;
};

type Drag = { from: SharedValue<number>; to: SharedValue<number>; dy: SharedValue<number> };

// Holding to drag is for touch screens; the phone browser uses Move up / Move down in the sheet.
const CAN_DRAG = Platform.OS !== 'web';

export function BurnerPath({
  todos,
  reduced,
  finished = false,
  hoverTools = false,
  focusedId = null,
  onToday,
  onTomorrow,
  onPress,
  onToggle,
  onReorder,
  onAdd,
  addRow,
  setScrollEnabled,
}: Props) {
  const drag: Drag = { from: useSharedValue(-1), to: useSharedValue(-1), dy: useSharedValue(0) };
  const rowH = finished ? PATH.rowTight : PATH.row;
  const count = todos.length;
  const nextIndex = todos.findIndex((t) => t.isNext);
  // Line from the first marker's middle to the last row's middle (the add row while it is shown).
  const lastIndex = finished ? count - 1 : count;
  const lineLen = Math.max(0, lastIndex * rowH);
  const greenLen = finished ? lineLen : Math.max(0, (nextIndex < 0 ? 0 : nextIndex) * rowH);

  const drop = (from: number, to: number) => {
    setScrollEnabled?.(true);
    if (from !== to && to >= 0) {
      const ids = todos.map((t) => t.id);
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
      {lineLen > 0 ? (
        <>
          <View pointerEvents="none" style={[styles.line, { top: rowH / 2, height: lineLen, backgroundColor: PATH.pale }]} />
          {greenLen > 0 ? (
            <View pointerEvents="none" style={[styles.line, { top: rowH / 2, height: greenLen, backgroundColor: PATH.green }]} />
          ) : null}
        </>
      ) : null}
      {todos.map((t, i) => (
        <PathRow
          key={t.id}
          todo={t}
          index={i}
          count={count}
          rowH={rowH}
          drag={drag}
          reduced={reduced}
          onPress={onPress}
          onToggle={onToggle}
          onLift={() => setScrollEnabled?.(false)}
          onDrop={drop}
          hoverTools={hoverTools}
          focused={focusedId === t.id}
          onToday={onToday}
          onTomorrow={onTomorrow}
        />
      ))}
      {finished ? null : addRow ?? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel="Add a to-do"
          style={({ pressed }) => [styles.row, { height: rowH }, pressed && { opacity: 0.6 }]}
        >
          <View style={styles.marker}>
            <View style={styles.addCircle}>
              <Text style={styles.addPlus}>+</Text>
            </View>
          </View>
          <Text style={styles.addText}>Add a to-do</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The marker on the path for one to-do. */
function Marker({ done, isNext }: { done: boolean; isNext: boolean }) {
  if (done) {
    return (
      <View style={styles.doneDot}>
        <Text style={styles.tick}>✓</Text>
      </View>
    );
  }
  if (isNext) {
    return (
      <View style={styles.nextRing}>
        <View style={styles.nextDot} />
      </View>
    );
  }
  return <View style={styles.openDot} />;
}

function PathRow({
  todo,
  index,
  count,
  rowH,
  drag,
  reduced,
  onPress,
  onToggle,
  onLift,
  onDrop,
  hoverTools,
  focused,
  onToday,
  onTomorrow,
}: {
  hoverTools: boolean;
  focused: boolean;
  onToday?: (id: string) => void;
  onTomorrow?: (id: string) => void;
  todo: PathTodo;
  index: number;
  count: number;
  rowH: number;
  drag: Drag;
  reduced: boolean;
  onPress: (id: string) => void;
  onToggle: (id: string) => void;
  onLift: () => void;
  onDrop: (from: number, to: number) => void;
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
    .enabled(CAN_DRAG)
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
      const dy = Math.min((count - 1 - index) * rowH, Math.max(-index * rowH, y - startY.value));
      drag.dy.set(dy);
      drag.to.set(Math.max(0, Math.min(count - 1, Math.round(index + dy / rowH))));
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
    let shift = 0;
    if (from >= 0) {
      if (from < index && index <= to) shift = -rowH;
      else if (to <= index && index < from) shift = rowH;
    }
    return { transform: [{ translateY: from >= 0 ? withTiming(shift, { duration: dur }) : 0 }], zIndex: 0 };
  });

  // Website: the grip that shows under the mouse drags the row straight away (no hold).
  const gripDrag = Gesture.Pan()
    .minDistance(2)
    .onStart(() => {
      drag.from.set(index);
      drag.to.set(index);
      drag.dy.set(0);
      runOnJS(lift)();
    })
    .onUpdate((e) => {
      if (drag.from.value !== index) return;
      const dy = Math.min((count - 1 - index) * rowH, Math.max(-index * rowH, e.translationY));
      drag.dy.set(dy);
      drag.to.set(Math.max(0, Math.min(count - 1, Math.round(index + dy / rowH))));
    })
    .onFinalize(() => {
      if (drag.from.value !== index) return;
      runOnJS(drop)(index, drag.to.value);
    });
  const [hovered, setHovered] = useState(false);
  const showTools = hoverTools && hovered && !lifted;

  const actions = [
    ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
    ...(index < count - 1 ? [{ name: 'moveDown', label: 'Move down' }] : []),
  ];

  return (
    <Animated.View
      style={style}
      onPointerEnter={
        hoverTools
          ? (e) => {
              if (e.nativeEvent.pointerType === 'mouse') setHovered(true);
            }
          : undefined
      }
      onPointerLeave={hoverTools ? () => setHovered(false) : undefined}
    >
      {showTools || (hoverTools && lifted) ? (
        <GestureDetector gesture={gripDrag}>
          <View style={[styles.hoverGrip, { height: rowH }]} accessibilityLabel={`Drag ${todo.text} up or down`}>
            <View style={styles.gripLine} />
            <View style={styles.gripLine} />
          </View>
        </GestureDetector>
      ) : null}
      <GestureDetector gesture={hold}>
        <View style={[styles.row, { height: rowH }, showTools && styles.hoverRow, lifted && styles.lifted]}>
          {focused ? <View pointerEvents="none" style={styles.focusRing} /> : null}
          <Pressable
            onPress={() => onToggle(todo.id)}
            hitSlop={{ top: 8, bottom: 8, left: 12, right: 4 }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: todo.done }}
            accessibilityLabel={todo.text}
            style={styles.marker}
          >
            <Marker done={todo.done} isNext={todo.isNext} />
          </Pressable>
          <Pressable
            onPress={() => onPress(todo.id)}
            accessibilityRole="button"
            accessibilityLabel={todoA11yLabel(todo.text, index, count, todo)}
            accessibilityHint="Opens the to-do"
            accessibilityActions={actions}
            onAccessibilityAction={(e) => onDrop(index, e.nativeEvent.actionName === 'moveUp' ? index - 1 : index + 1)}
            style={styles.textHit}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={[styles.text, todo.isNext && styles.nextText, todo.done && styles.doneText]}
            >
              {todo.text}
            </Text>
            {todo.day && !lifted && !(showTools && !todo.done) ? (
              <Text style={[styles.day, todo.day === 'today' && styles.today]} maxFontSizeMultiplier={1.3}>
                {todo.day}
              </Text>
            ) : null}
          </Pressable>
          {showTools && !todo.done ? (
            <View style={styles.tools}>
              <Pressable
                onPress={() => onToday?.(todo.id)}
                accessibilityRole="button"
                accessibilityLabel={`Put ${todo.text} on today`}
                style={({ hovered: h }: { hovered?: boolean }) => [styles.toolDark, h && { opacity: 0.85 }]}
              >
                <Text style={styles.toolDarkText}>Put on today</Text>
              </Pressable>
              <Pressable
                onPress={() => onTomorrow?.(todo.id)}
                accessibilityRole="button"
                accessibilityLabel={`Put ${todo.text} on tomorrow`}
                style={({ hovered: h }: { hovered?: boolean }) => [styles.toolLight, h && { backgroundColor: colors.card }]}
              >
                <Text style={styles.toolLightText}>Tomorrow</Text>
              </Pressable>
            </View>
          ) : null}
          {lifted && !hoverTools ? (
            <View style={styles.grip} accessibilityElementsHidden importantForAccessibility="no">
              <View style={styles.gripLine} />
              <View style={styles.gripLine} />
            </View>
          ) : null}
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', left: 15, width: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  lifted: {
    marginHorizontal: -8,
    paddingLeft: 8,
    paddingRight: 4,
    backgroundColor: colors.card,
    borderRadius: 10,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 15,
    elevation: 8,
    transform: [{ rotate: '-0.6deg' }],
  },
  marker: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  doneDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: PATH.green, alignItems: 'center', justifyContent: 'center' },
  tick: { fontFamily: fonts.ui600, fontSize: 13, color: colors.card },
  nextRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: PATH.green,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: PATH.green },
  openDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: PATH.dot, backgroundColor: colors.bg },
  textHit: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
  nextText: { fontFamily: fonts.ui600 },
  doneText: { color: colors.muted, textDecorationLine: 'line-through' },
  day: { fontFamily: fonts.ui600, fontSize: 13, color: colors.mutedStrong },
  today: { color: PATH.todayText },
  addCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PATH.dot,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlus: { fontFamily: fonts.ui400, fontSize: 16, lineHeight: 18, color: PATH.action },
  addText: { fontFamily: fonts.ui400, fontSize: 15, color: PATH.action },
  // Website hover (Web-Burners-Path laptop): a tinted row, the grip 30 to the left of it.
  hoverRow: { backgroundColor: '#ECE6DA', borderRadius: 8, marginHorizontal: -12, paddingHorizontal: 12 },
  hoverGrip: { position: 'absolute', left: -30, top: 0, width: 28, alignItems: 'center', justifyContent: 'center', gap: 4, zIndex: 2, cursor: 'grab' } as object,
  focusRing: { position: 'absolute', left: -12, right: -12, top: 2, bottom: 2, borderWidth: 2, borderColor: colors.green, borderRadius: 8 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolDark: { height: 34, paddingHorizontal: 12, borderRadius: 7, backgroundColor: colors.ink, justifyContent: 'center' },
  toolDarkText: { fontFamily: fonts.ui600, fontSize: 13, color: colors.card },
  toolLight: { height: 34, paddingHorizontal: 12, borderRadius: 7, borderWidth: 1, borderColor: colors.ink, justifyContent: 'center' },
  toolLightText: { fontFamily: fonts.ui600, fontSize: 13, color: colors.ink },
  grip: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center', gap: 4 },
  gripLine: { width: 16, height: 2, borderRadius: 1, backgroundColor: '#8C847A' },
});
