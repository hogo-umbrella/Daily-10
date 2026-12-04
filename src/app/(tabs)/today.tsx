import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { BirthdayBox } from "@/components/BirthdayBox";
import { ChooseSheet } from "@/components/ChooseSheet";
import {
  DayList,
  type DayListLine,
  type ScrollInfo,
} from "@/components/DayList";
import { Screen } from "@/components/Screen";
import { TaskSheetPlaceholder } from "@/components/TaskSheetPlaceholder";
import { TopBar } from "@/components/TopBar";
import { UndoBar } from "@/components/UndoBar";
import { useReducedMotion } from "@/components/useReducedMotion";
import { notifyChanged, repo, useDataVersion, useTodayKey } from "@/data";
import { addDays, formatDayTitle, fromDateKey } from "@/lib/dates";
import { displayText, moveItem } from "@/lib/rules";
import { colors, fonts, layout } from "@/theme";

type Undo = {
  key: number;
  id: string;
  kind: "delete" | "skip";
  message: string;
};

const BAR_H = 61; // bar above the keyboard: 8 + 44 + 8 + 1 border

/** Today (App-Home, App-Today-Gestures, App-Today-Long, App-Today-Order, Flow-07c-Task). */
export default function Today() {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const { width, height: windowH } = useWindowDimensions();

  // ----- which day -----
  const [date, setDate] = useState(today);
  const [shownToday, setShownToday] = useState(today);
  if (shownToday !== today) {
    // Midnight passed while open: follow the new today if the old today was on screen.
    setShownToday(today);
    if (date === shownToday) setDate(today);
  }

  // ----- data -----
  const lines = useMemo(() => {
    void version;
    repo.ensureDay(date, today);
    return repo.dayLines(date);
  }, [date, today, version]);
  const birthdays = useMemo(() => {
    void version;
    return repo.birthdaysOn(date);
  }, [date, version]);
  const noResolutions = useMemo(() => {
    void version;
    return repo.countResolutions() === 0;
  }, [version]);

  const listLines: DayListLine[] = lines.map((l) => ({
    id: l.id,
    text: displayText(l),
    done: l.done,
    highlight: l.is_highlight,
    needsChoice: l.needsChoice,
    isHabit: !!l.habit_id,
  }));

  // ----- actions -----
  const [undo, setUndo] = useState<Undo | null>(null);
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [chooseFor, setChooseFor] = useState<string | null>(null);

  const toggle = (id: string) => {
    const l = lines.find((x) => x.id === id);
    if (!l) return;
    repo.setDone(id, !l.done);
    notifyChanged();
  };

  const remove = (id: string) => {
    const l = lines.find((x) => x.id === id);
    if (!l) return;
    if (l.habit_id) repo.skipHabitLine(id, true);
    else repo.deleteTask(id);
    notifyChanged();
    setUndo({
      key: Date.now(),
      id,
      kind: l.habit_id ? "skip" : "delete",
      message: `${displayText(l)} is off the card`,
    });
  };

  const onUndo = () => {
    if (!undo) return;
    if (undo.kind === "skip") repo.skipHabitLine(undo.id, false);
    else repo.restoreTask(undo.id);
    notifyChanged();
    setUndo(null);
  };
  const clearUndo = useCallback(() => setUndo(null), []);

  const move = (from: number, to: number) => {
    const ids = lines.map((l) => l.id);
    const target = Math.max(0, Math.min(ids.length - 1, to));
    if (target === from) return;
    repo.reorderDay(moveItem(ids, from, target));
    notifyChanged();
  };

  // ----- scrolling, fades -----
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scroll: ScrollInfo = {
    ref: scrollRef,
    y: useSharedValue(0),
    top: useSharedValue(0),
    height: useSharedValue(0),
    contentHeight: useSharedValue(0),
  };
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const onScroll = useAnimatedScrollHandler((e) => {
    scroll.y.set(e.contentOffset.y);
    scroll.contentHeight.set(e.contentSize.height);
    scroll.height.set(e.layoutMeasurement.height);
  });
  const scrollAreaRef = useRef<ComponentRef<typeof View>>(null);
  const topFade = useAnimatedStyle(() => ({
    opacity: scroll.y.value > 2 ? 1 : 0,
  }));
  const bottomFade = useAnimatedStyle(() => ({
    opacity:
      scroll.y.value + scroll.height.value < scroll.contentHeight.value - 2
        ? 1
        : 0,
  }));

  // ----- adding with the system keyboard -----
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [typing, setTyping] = useState(false);
  // The field is uncontrolled (fast typing never loses letters); the text is mirrored on the card.
  const [draft, setDraft] = useState("");
  const draftRef = useRef("");
  const [kbHeight, setKbHeight] = useState(0);
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const [bottomGap, setBottomGap] = useState(0);
  const cardY = useRef(0);

  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s = Keyboard.addListener(showEvt, (e) =>
      setKbHeight(e.endCoordinates.height),
    );
    const h = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  const onRootLayout = () => {
    rootRef.current?.measureInWindow((_x, y, _w, h) =>
      setBottomGap(Math.max(0, windowH - (y + h))),
    );
  };

  const barBottom = Math.max(0, kbHeight - bottomGap);
  const overlap = typing ? barBottom + BAR_H : 0;

  /** Keep the line being typed visible above the bar. */
  const revealTypingLine = useCallback(
    (count: number) => {
      // After the page has shrunk to end above the bar.
      setTimeout(() => {
        // The line being typed: the first free line, or "+ Add a task" under a full card.
        const target =
          cardY.current +
          (count < 10
            ? (count + 1) * layout.row
            : count * layout.row + layout.touch) +
          8;
        const visibleBottom = scroll.y.value + scroll.height.value;
        if (target > visibleBottom) {
          scrollRef.current?.scrollTo({
            y: target - scroll.height.value + 12,
            animated: !reduced,
          });
        }
      }, 80);
    },
    [reduced, scroll.height, scroll.y, scrollRef],
  );

  const onScrollAreaLayout = (e: LayoutChangeEvent) => {
    scroll.height.set(e.nativeEvent.layout.height);
    if (typing) revealTypingLine(lines.length);
    scrollAreaRef.current?.measureInWindow((_x, y) => {
      scroll.top.set(y);
    });
  };

  useEffect(() => {
    if (typing && kbHeight > 0) revealTypingLine(lines.length);
  }, [typing, kbHeight, lines.length, revealTypingLine]);

  const startAdd = () => {
    inputRef.current?.focus();
  };
  const submit = () => {
    const t = draftRef.current.trim();
    if (!t) {
      // "done" on an empty bar closes the keyboard.
      inputRef.current?.blur();
      return;
    }
    repo.addTask(date, t);
    notifyChanged();
    draftRef.current = "";
    setDraft("");
    // Cleared on the next tick: a clear() inside onSubmitEditing is ignored by the new architecture.
    inputRef.current?.clear();
    setTimeout(() => {
      if (!draftRef.current) inputRef.current?.clear();
    }, 0);
  };

  // ----- swiping between days -----
  const pageX = useSharedValue(0);
  const pendingDir = useSharedValue(0);
  const changeDay = (dir: number) => {
    pendingDir.set(dir);
    setUndo(null);
    setDate((d) => addDays(d, dir));
  };
  useEffect(() => {
    const dir = pendingDir.get();
    pendingDir.set(0);
    if (!dir) return;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (reduced) {
      pageX.set(0);
      return;
    }
    // The new day slides in from the side the finger came from.
    pageX.set(dir > 0 ? width : -width);
    pageX.set(withTiming(0, { duration: 180 }));
  }, [date, reduced, width, pageX, pendingDir, scrollRef]);

  const pageSwipe = Gesture.Pan()
    .activeOffsetX([-30, 30])
    .failOffsetY([-15, 15])
    .onUpdate((e) => {
      pageX.set(reduced ? 0 : e.translationX);
    })
    .onEnd((e) => {
      const x = e.translationX;
      const dir =
        x > 60 || e.velocityX > 800
          ? -1
          : x < -60 || e.velocityX < -800
            ? 1
            : 0;
      if (!dir) {
        pageX.set(withTiming(0, { duration: reduced ? 0 : 160 }));
        return;
      }
      if (reduced) {
        runOnJS(changeDay)(dir);
        return;
      }
      pageX.set(
        withTiming(dir > 0 ? -width : width, { duration: 140 }, () => {
          runOnJS(changeDay)(dir);
        }),
      );
    });
  const pageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pageX.value }],
  }));

  const goToday = () => {
    if (date === today) return;
    setUndo(null);
    setDate(today);
  };

  const chooseLine = chooseFor
    ? lines.find((l) => l.id === chooseFor)
    : undefined;
  const sheetLine = sheetFor ? lines.find((l) => l.id === sheetFor) : undefined;

  return (
    <Screen>
      <View ref={rootRef} onLayout={onRootLayout} style={styles.flex}>
        {/* The bar above the keyboard: only the text being typed. It is always mounted and sits
            behind the page; while typing, the page ends above it so it shows. (Moving or re-layering
            a focused field makes iOS drop the focus.) */}
        <View style={[styles.bar, { bottom: typing ? barBottom : 0 }]}>
          <TextInput
            ref={inputRef}
            defaultValue=""
            onChangeText={(t) => {
              draftRef.current = t;
              setDraft(t);
            }}
            onFocus={() => {
              setTyping(true);
            }}
            onBlur={() => {
              setTyping(false);
            }}
            onSubmitEditing={submit}
            returnKeyType="done"
            submitBehavior="submit"
            autoCapitalize="sentences"
            autoCorrect
            keyboardType="default"
            selectionColor={colors.green}
            cursorColor={colors.green}
            accessibilityLabel="Add a task"
            style={styles.barInput}
          />
        </View>
        <GestureDetector gesture={pageSwipe}>
          <View style={[styles.page_, { marginBottom: overlap }]}>
            <TopBar
              title={formatDayTitle(fromDateKey(date))}
              onPressTitle={date === today ? undefined : goToday}
            />
            <View
              ref={scrollAreaRef}
              onLayout={onScrollAreaLayout}
              style={styles.scrollArea}
            >
              <Animated.ScrollView
                ref={scrollRef}
                onScroll={onScroll}
                scrollEventThrottle={16}
                scrollEnabled={scrollEnabled}
                keyboardShouldPersistTaps="always"
                keyboardDismissMode={
                  Platform.OS === "ios" ? "interactive" : "on-drag"
                }
                contentContainerStyle={styles.content}
                onContentSizeChange={(_w, h) => {
                  scroll.contentHeight.set(h);
                }}
              >
                <Animated.View style={[styles.page, pageStyle]}>
                  <Pressable
                    accessible={false}
                    onPress={() => Keyboard.dismiss()}
                    style={styles.page}
                  >
                    <BirthdayBox names={birthdays} />
                    <View
                      onLayout={(e) => {
                        cardY.current = e.nativeEvent.layout.y;
                      }}
                    >
                      <DayList
                        lines={listLines}
                        scroll={scroll}
                        reduced={reduced}
                        draft={typing ? draft : null}
                        onToggle={toggle}
                        onRemove={remove}
                        onMove={move}
                        onAdd={startAdd}
                        onPressText={(id) => {
                          inputRef.current?.blur();
                          setSheetFor(id);
                        }}
                        onPressChoose={(id) => {
                          inputRef.current?.blur();
                          setChooseFor(id);
                        }}
                        setScrollEnabled={setScrollEnabled}
                      />
                    </View>
                    {noResolutions ? (
                      <Text style={styles.firstRun}>
                        Add your resolutions in Menu → Resolutions and habits.
                      </Text>
                    ) : null}
                  </Pressable>
                </Animated.View>
              </Animated.ScrollView>
              <Animated.View
                pointerEvents="none"
                style={[styles.fadeTop, topFade]}
              >
                <Fade direction="down" height={24} />
              </Animated.View>
              <Animated.View
                pointerEvents="none"
                style={[styles.fadeBottom, bottomFade]}
              >
                <Fade direction="up" height={36} />
              </Animated.View>
            </View>
          </View>
        </GestureDetector>

        {undo ? (
          <View style={styles.undo}>
            <UndoBar
              key={undo.key}
              message={undo.message}
              onUndo={onUndo}
              onTimeout={clearUndo}
            />
          </View>
        ) : null}
      </View>

      <ChooseSheet
        visible={!!chooseLine}
        habitName={chooseLine?.habitText ?? chooseLine?.text ?? ""}
        choices={chooseLine?.habitChoices ?? []}
        onClose={() => setChooseFor(null)}
        onPick={(text) => {
          if (chooseFor) repo.setChoice(chooseFor, text);
          notifyChanged();
          setChooseFor(null);
        }}
        onNotToday={() => {
          if (chooseFor) repo.skipHabitLine(chooseFor, true);
          notifyChanged();
          setChooseFor(null);
        }}
        onJustWrite={() => {
          if (chooseLine)
            repo.setChoice(
              chooseLine.id,
              chooseLine.habitText ?? chooseLine.text,
            );
          notifyChanged();
          setChooseFor(null);
        }}
      />
      <TaskSheetPlaceholder
        name={sheetLine ? displayText(sheetLine) : null}
        onClose={() => setSheetFor(null)}
      />
    </Screen>
  );
}

/** Soft fade in the background colour where the list continues. */
function Fade({
  direction,
  height,
}: {
  direction: "up" | "down";
  height: number;
}) {
  const id = `fade-${direction}`;
  return (
    <Svg width="100%" height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop
            offset="0"
            stopColor={colors.bg}
            stopOpacity={direction === "up" ? 0 : 1}
          />
          <Stop
            offset="1"
            stopColor={colors.bg}
            stopOpacity={direction === "up" ? 1 : 0}
          />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Opaque, so the parked bar behind it stays hidden.
  page_: {
    flex: 1,
    backgroundColor: colors.bg,
    marginHorizontal: -layout.padX,
    paddingHorizontal: layout.padX,
  },
  // Full-width scroll area so the card shadow is not clipped at the sides.
  scrollArea: { flex: 1, marginHorizontal: -layout.padX },
  content: {
    paddingHorizontal: layout.padX,
    paddingTop: 8,
    paddingBottom: 20,
    flexGrow: 1,
  },
  page: { gap: 8, flexGrow: 1 },
  firstRun: {
    marginTop: 8,
    fontFamily: fonts.ui400,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  fadeTop: { position: "absolute", left: 0, right: 0, top: 0, height: 24 },
  fadeBottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
  },
  undo: { position: "absolute", left: 0, right: 0, bottom: 12 },
  bar: {
    position: "absolute",
    left: -layout.padX,
    right: -layout.padX,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    backgroundColor: colors.keyboardBar,
    borderTopWidth: 1,
    borderTopColor: "#C9C2B4",
  },
  barInput: {
    height: 44,
    borderWidth: 2,
    borderColor: colors.green,
    borderRadius: layout.radius,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    fontFamily: fonts.ui400,
    fontSize: 16,
    color: colors.ink,
  },
});
