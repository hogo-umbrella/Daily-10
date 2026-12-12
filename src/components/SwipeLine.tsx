import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { colors, fonts, layout } from "@/theme";
import { CardLine, type CardLineData } from "./CardLine";

/** Width of the revealed Done / Delete button. */
const ACTION_W = 104;
const ROW = layout.cardRow;

export type DragState = {
  /** Index of the lifted line, −1 when nothing is lifted. */
  from: SharedValue<number>;
  /** Index where the lifted line will land. */
  to: SharedValue<number>;
  /** Finger movement since the lift (vertical). */
  fingerY: SharedValue<number>;
  /** Finger position on screen, for auto-scroll near the edges. */
  absY: SharedValue<number>;
  /** Vertical offset of the lifted line (finger plus auto-scroll). */
  offset: SharedValue<number>;
};

type Props = {
  line: CardLineData & { isHabit?: boolean };
  index: number;
  count: number;
  first: boolean;
  drag: DragState;
  reduced: boolean;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  onToggle: (id: string) => void;
  /** Swipe left: Delete (habit lines: Not today). */
  onRemove: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onLift: () => void;
  onDrop: () => void;
  onPressText?: (id: string) => void;
  onPressChoose?: (id: string) => void;
  /** Website: the keyboard points at this line. */
  focused?: boolean;
};

const WEB = Platform.OS === "web";

function haptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/**
 * A filled card line with the gestures from the design system:
 * swipe right = done (again = not done), swipe left = Delete with Undo,
 * press and hold (0.3 s) then drag = change the order.
 */
export function SwipeLine({
  line,
  index,
  count,
  first,
  drag,
  reduced,
  openId,
  setOpenId,
  onToggle,
  onRemove,
  onMove,
  onLift,
  onDrop,
  onPressText,
  onPressChoose,
  focused,
}: Props) {
  const { width } = useWindowDimensions();
  const tx = useSharedValue(0);
  const [lifted, setLifted] = useState(false);
  // Website: the mouse is over the line (a mouse only; a finger on a phone browser swipes).
  const [hovered, setHovered] = useState(false);
  const dur = reduced ? 0 : 180;
  const id = line.id;

  // Only one line is open at a time.
  useEffect(() => {
    if (openId !== id) tx.set(withTiming(0, { duration: dur }));
  }, [openId, id, tx, dur]);

  const commitRight = () => {
    haptic();
    setOpenId(null);
    onToggle(id);
  };
  const commitLeft = () => {
    haptic();
    setOpenId(null);
    onRemove(id);
  };
  const lift = () => {
    haptic();
    setOpenId(null);
    setLifted(true);
    onLift();
  };
  const drop = (from: number, to: number) => {
    setLifted(false);
    if (from !== to) onMove(from, to);
    // Reset after the new order is written, so the lines do not jump back for a moment.
    onDrop();
  };

  const full = width * 0.4;
  const swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      tx.set(e.translationX);
    })
    .onEnd((e) => {
      const x = e.translationX;
      if (x > full || (x > 60 && e.velocityX > 900)) {
        tx.set(withTiming(0, { duration: dur }));
        runOnJS(commitRight)();
      } else if (x < -full || (x < -60 && e.velocityX < -900)) {
        tx.set(
          withTiming(-width, { duration: dur }, () => {
            runOnJS(commitLeft)();
          }),
        );
      } else if (x > 60) {
        tx.set(withTiming(ACTION_W, { duration: dur }));
        runOnJS(setOpenId)(id);
      } else if (x < -60) {
        tx.set(withTiming(-ACTION_W, { duration: dur }));
        runOnJS(setOpenId)(id);
      } else {
        tx.set(withTiming(0, { duration: dur }));
      }
    });

  // Press and hold lifts the line, then the same touch drags it. Moving more than 10 pt before
  // the hold ends fails it, so a slow scroll stays a scroll. (maxDistance is huge on purpose:
  // on iOS it would also end the gesture once the lifted line is dragged.)
  const armed = useSharedValue(false);
  const startY = useSharedValue(0);
  const reorder = Gesture.LongPress()
    .minDuration(300)
    .maxDistance(100000)
    .onTouchesDown((e, state) => {
      armed.set(false);
      startY.set(e.allTouches[0]?.absoluteY ?? 0);
      if (e.numberOfTouches > 1) state.fail();
    })
    .onStart((e) => {
      armed.set(true);
      drag.from.set(index);
      drag.to.set(index);
      drag.fingerY.set(0);
      drag.offset.set(0);
      drag.absY.set(e.absoluteY);
      runOnJS(lift)();
    })
    .onTouchesMove((e, state) => {
      const y = e.allTouches[0]?.absoluteY ?? startY.value;
      if (!armed.value) {
        if (Math.abs(y - startY.value) > 10) state.fail();
        return;
      }
      if (drag.from.value !== index) return;
      drag.fingerY.set(y - startY.value);
      drag.absY.set(y);
    })
    .onFinalize(() => {
      armed.set(false);
      if (drag.from.value !== index) return;
      runOnJS(drop)(index, drag.to.value);
    });

  const gesture = Gesture.Race(reorder, swipe);

  // Website: the grip that shows under the mouse drags the line straight away (no hold).
  const gripDrag = Gesture.Pan()
    .minDistance(2)
    .onStart((e) => {
      drag.from.set(index);
      drag.to.set(index);
      drag.fingerY.set(0);
      drag.offset.set(0);
      drag.absY.set(e.absoluteY);
      runOnJS(lift)();
    })
    .onUpdate((e) => {
      if (drag.from.value !== index) return;
      drag.fingerY.set(e.translationY);
      drag.absY.set(e.absoluteY);
    })
    .onFinalize(() => {
      if (drag.from.value !== index) return;
      runOnJS(drop)(index, drag.to.value);
    });

  // Website: finish, open and drag, on the line under the mouse only (no tooltips).
  const tools =
    WEB && (hovered || lifted) ? (
      <View style={styles.tools}>
        <Pressable
          onPress={() => onToggle(id)}
          accessibilityRole="button"
          accessibilityLabel={line.done ? `${line.text}: not done` : `${line.text}: done`}
          style={({ hovered: h }: { hovered?: boolean }) => [styles.tool, h && styles.toolHover]}
        >
          <Text style={styles.toolText}>{line.done ? "Not done" : "Done"}</Text>
        </Pressable>
        <Pressable
          onPress={() => onPressText?.(id)}
          accessibilityRole="button"
          accessibilityLabel={`Open ${line.text}`}
          style={({ hovered: h }: { hovered?: boolean }) => [styles.tool, h && styles.toolHover]}
        >
          <Text style={styles.toolText}>Open</Text>
        </Pressable>
        <GestureDetector gesture={gripDrag}>
          <View
            accessibilityLabel={`Drag ${line.text} up or down`}
            style={[styles.tool, styles.gripTool]}
          >
            <View style={styles.gripLine} />
            <View style={styles.gripLine} />
          </View>
        </GestureDetector>
      </View>
    ) : undefined;

  // Lines make room for the lifted one; the lifted one follows the finger.
  const rowStyle = useAnimatedStyle(() => {
    const from = drag.from.value;
    const to = drag.to.value;
    if (from === index) {
      return { transform: [{ translateY: drag.offset.value }], zIndex: 10 };
    }
    let shift = 0;
    if (from >= 0) {
      if (from < index && index <= to) shift = -ROW;
      else if (to <= index && index < from) shift = ROW;
    }
    return {
      transform: [
        { translateY: from >= 0 ? withTiming(shift, { duration: dur }) : 0 },
      ],
      zIndex: 0,
    };
  });

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }],
  }));
  const doneBg = useAnimatedStyle(() => ({ opacity: tx.value > 0 ? 1 : 0 }));
  const deleteBg = useAnimatedStyle(() => ({ opacity: tx.value < 0 ? 1 : 0 }));

  const actions = [
    ...(index > 0 ? [{ name: "moveUp", label: "Move up" }] : []),
    ...(index < count - 1 ? [{ name: "moveDown", label: "Move down" }] : []),
    { name: "remove", label: line.isHabit ? "Not today" : "Delete" },
  ];

  return (
    <Animated.View
      style={[styles.wrap, rowStyle]}
      onPointerEnter={WEB ? (e) => {
        if (e.nativeEvent.pointerType === "mouse") setHovered(true);
      } : undefined}
      onPointerLeave={WEB ? () => setHovered(false) : undefined}
    >
      {/* Revealed under the line while swiping. */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.doneBg, doneBg]}>
        <Pressable
          onPress={commitRight}
          style={styles.doneBtn}
          accessibilityRole="button"
          accessibilityLabel={line.done ? "Not done" : "Done"}
        >
          <Text style={styles.actionText}>
            {line.done ? "Not done" : "Done"}
          </Text>
        </Pressable>
      </Animated.View>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.deleteBgWrap,
          line.isHabit && styles.skipBtn,
          deleteBg,
        ]}
      >
        <Pressable
          onPress={commitLeft}
          style={[styles.deleteBtn, line.isHabit && styles.skipBtn]}
          accessibilityRole="button"
          accessibilityLabel={line.isHabit ? "Not today" : "Delete"}
        >
          <Text style={styles.actionText}>
            {line.isHabit ? "Not today" : "Delete"}
          </Text>
        </Pressable>
      </Animated.View>

      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[styles.content, contentStyle, lifted && styles.lifted]}
        >
          <CardLine
            line={line}
            first={first || lifted}
            lifted={lifted && !WEB}
            focused={focused}
            hovered={WEB && hovered && !lifted}
            tools={tools}
            onToggle={onToggle}
            onPressText={(lid) =>
              openId ? setOpenId(null) : onPressText?.(lid)
            }
            onPressChoose={onPressChoose}
            accessibilityActions={actions}
            onAccessibilityAction={(e) => {
              const n = e.nativeEvent.actionName;
              if (n === "moveUp") onMove(index, index - 1);
              else if (n === "moveDown") onMove(index, index + 1);
              else if (n === "remove") onRemove(id);
            }}
          />
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: ROW, overflow: "visible" },
  content: { backgroundColor: colors.card },
  lifted: {
    marginHorizontal: 6,
    borderRadius: 8,
    shadowColor: "rgb(60,40,20)",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 10,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  doneBg: { backgroundColor: colors.green, justifyContent: "center" },
  doneBtn: {
    width: ACTION_W,
    height: ROW,
    justifyContent: "center",
    paddingLeft: 20,
  },
  deleteBgWrap: { alignItems: "flex-end", backgroundColor: colors.delete },
  deleteBtn: {
    width: ACTION_W,
    height: ROW,
    backgroundColor: colors.delete,
    alignItems: "center",
    justifyContent: "center",
  },
  skipBtn: { backgroundColor: colors.mutedStrong },
  actionText: { fontFamily: fonts.ui600, fontSize: 14, color: "#FFFFFF" },
  tools: { flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 4 },
  tool: {
    height: 32,
    minWidth: 32,
    paddingHorizontal: 8,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  toolHover: { backgroundColor: colors.greenTint },
  toolText: { fontFamily: fonts.ui500, fontSize: 13, color: colors.green },
  gripTool: { gap: 4, cursor: "grab" } as object,
  gripLine: { width: 16, height: 2, borderRadius: 1, backgroundColor: colors.muted },
});

export const LINE_HEIGHT = ROW;
