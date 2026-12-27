import { router, type Href } from "expo-router";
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
import { BirthdayBoxes } from "@/components/BirthdayBox";
import { GoodToKnowSheet, type GoodToKnowOpen } from "@/components/GoodToKnowSheet";
import { MilestoneCard, MomentBar, type Moment } from "@/components/Moments";
import { NextAside } from "@/components/NextAside";
import { ChooseSheet } from "@/components/ChooseSheet";
import { HighlightPickSheet } from "@/components/HighlightPickSheet";
import { OkidoLarge, OkidoLine } from "@/components/Okido";
import { ReviewBar } from "@/components/ReviewBar";
import {
  RepeatDeleteDialog,
  type RepeatDeleteAsk,
} from "@/components/RepeatDeleteDialog";
import {
  DayList,
  type DayListLine,
  type ScrollInfo,
} from "@/components/DayList";
import { Screen } from "@/components/Screen";
import { TaskSheet } from "@/components/TaskSheet";
import { TopBar } from "@/components/TopBar";
import { onTodayTabPress } from "@/components/todayTab";
import { UndoBar } from "@/components/UndoBar";
import { useReducedMotion } from "@/components/useReducedMotion";
import { useWebKeys } from "@/components/useWebKeys";
import { menu, newDayPending, notifyChanged, progress, repo, useDataVersion, useTodayKey } from "@/data";
import * as okido from "@/data/okidoRepo";
import { syncNow, useSyncStatus } from "@/data/sync";
import { addDays, formatDayTitle, fromDateKey } from "@/lib/dates";
import { milestoneText, momentText, shouldShowMoment } from "@/lib/progress";
import { rowNote } from "@/lib/later";
import { frontOf, movedLineShows, nudgeLine, orderPath } from "@/lib/burners";
import { keyboardDismissModeFor } from "@/lib/keyboardDismiss";
import { isMoveToTomorrow, tomorrowNudge } from "@/lib/okidoTasks";
import { asksIfHogo, claudeShowTarget, HIGHLIGHT_PICK, otherHighlightChoices, pickTodayOkido, tickToast, type TodayLineId } from "@/lib/okidoToday";
import { backPhrase, samePattern } from "@/lib/repeat";
import { displayText, moveItem } from "@/lib/rules";
import { moveMessage, type MoveTarget } from "@/lib/tasks";
import { keepFocus, stepFocus } from "@/lib/webKeys";
import { dayFromSearch, dayPath } from "@/lib/webDay";
import { colors, fonts, layout, rules } from "@/theme";

type Undo = {
  key: number;
  message: string;
  /** Puts back exactly what was there before. */
  restore: () => void;
};

/** When the Moment bar last showed for a habit line (no second bar within a minute). */
const momentShownAt = new Map<string, number>();
let momentSeq = 0;

/** Each Undo bar gets a new key so its 5-second timer starts again. */
let undoSeq = 0;
const nextUndoKey = () => ++undoSeq;

const WEB = Platform.OS === "web";
const BAR_H = 61; // bar above the keyboard: 8 + 44 + 8 + 1 border

/** Today (App-Home, App-Today-Gestures, App-Today-Long, App-Today-Order, Flow-07c-Task). */
export default function Today() {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const { width, height: windowH } = useWindowDimensions();

  // ----- which day -----
  // Website: a day in the address (/today?day=…) opens on that day.
  const [date, setDate] = useState(() => (WEB ? dayFromSearch(window.location.search) ?? today : today));
  const [shownToday, setShownToday] = useState(today);
  useEffect(() => {
    // Website: keep the address in step with the day on screen (no new history entry per day).
    if (!WEB || window.location.pathname !== "/today") return;
    const path = dayPath(date, today);
    if (window.location.pathname + window.location.search !== path) window.history.replaceState(window.history.state, "", path);
  }, [date, today]);
  if (shownToday !== today) {
    // Midnight passed while open: follow the new today if the old today was on screen.
    setShownToday(today);
    if (date === shownToday) setDate(today);
  }

  // ----- data -----
  const lines = useMemo(() => {
    void version;
    // A new day that is still bringing in the other devices' changes gets its lines right after.
    if (!newDayPending()) repo.ensureDay(date, today);
    return repo.dayLines(date);
  }, [date, today, version]);
  const birthdays = useMemo(() => {
    void version;
    return repo.birthdaysOn(date);
  }, [date, version]);
  // "Good to know" notes above the card (feedback round 1, item 6).
  const notes = useMemo(() => {
    void version;
    return menu.goodToKnowOn(date, today);
  }, [date, today, version]);
  const [noteOpen, setNoteOpen] = useState<GoodToKnowOpen>(null);
  const rhythms = useMemo(() => {
    void version;
    return repo.ruleRhythms();
  }, [version]);

  // Tasks that come from a project's to-do carry the mark "Renovation ›" (docs/11-burners.md).
  const marks = useMemo(() => {
    void version;
    return repo.dayProjectMarks(date);
  }, [date, version]);
  const openProjects = useCallback(
    () => router.navigate({ pathname: "/later", params: { list: "Projects", at: String(Date.now()) } }),
    [],
  );

  const listLines: DayListLine[] = lines.map((l) => ({
    id: l.id,
    text: displayText(l),
    done: l.done,
    highlight: l.is_highlight,
    needsChoice: l.needsChoice,
    isHabit: !!l.habit_id,
    rhythm: rowNote(null, l.repeat_rule_id ? rhythms.get(l.repeat_rule_id) : null, l.source) ?? undefined,
    project: marks.get(l.id)?.name,
    onPressProject: marks.has(l.id) ? openProjects : undefined,
  }));

  // ----- actions -----
  const [undo, setUndo] = useState<Undo | null>(null);
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [chooseFor, setChooseFor] = useState<string | null>(null);
  // Website: the line the keyboard points at (↑ ↓). Forgotten when that line is gone.
  const [focusId, setFocusId] = useState<string | null>(null);
  const focus = focusId && lines.some((l) => l.id === focusId) ? focusId : null;

  // ----- Moments: the bar after ticking a habit line, milestones -----
  const [moment, setMoment] = useState<Moment | null>(null);
  const clearMoment = useCallback(() => setMoment(null), []);
  const milestone = useMemo(() => {
    void version;
    return date === today ? progress.nextMilestone(today) : null;
  }, [date, today, version]);
  useEffect(() => {
    // When Today opens (and at a new day): look for milestones reached meanwhile.
    if (progress.checkMilestones(today) > 0) notifyChanged();
  }, [today]);

  const toggle = (id: string) => {
    const l = lines.find((x) => x.id === id);
    if (!l) return;
    const ticking = !l.done && !!l.habit_id;
    // Milestones reached before this tick are settled first, so the tick's own ones show.
    if (ticking) progress.checkMilestones(today);
    const before = ticking ? progress.statsForHabit(l.habit_id!, today) : null;
    repo.setDone(id, !l.done);
    if (ticking && before) {
      const now = Date.now();
      if (shouldShowMoment(momentShownAt.get(id), now)) {
        momentShownAt.set(id, now);
        const after = progress.statsForHabit(l.habit_id!, today);
        if (after) {
          const t = momentText(after.name, after.yearCount, before.strength, after.strength);
          setMoment({ key: ++momentSeq, ...t });
        }
      }
      progress.checkMilestones(today);
    }
    // Okido 6: ticking the highlight gets its own toast (it wins over a habit line's bar).
    if (tickToast({ done: l.done, highlight: l.is_highlight, isHabit: !!l.habit_id }) === "highlight") {
      setMoment({ key: ++momentSeq, title: "Highlight done", sub: "The rest is a bonus.", mood: "happy" });
    }
    notifyChanged();
  };

  /** Run an action that can be undone for 5 seconds (the task as it was is kept). */
  const withUndo = (id: string, message: string, action: () => void) => {
    const before = repo.getTask(id);
    if (!before) return;
    action();
    notifyChanged();
    setUndo({
      key: nextUndoKey(),
      message,
      restore: () => repo.restoreTaskSnapshot(before),
    });
  };

  const remove = (id: string) => {
    const l = lines.find((x) => x.id === id);
    if (!l) return;
    if (l.repeat_rule_id) {
      // A copy of a repeating task: only this day's copy goes (the rule carries on).
      const r = repo.deleteOnlyThisCopy(id);
      if (!r) return;
      notifyChanged();
      setUndo({
        key: nextUndoKey(),
        message: `${displayText(l)} is off the card`,
        restore: () => repo.undoDeleteOnlyThisCopy(r),
      });
      return;
    }
    withUndo(id, `${displayText(l)} is off the card`, () => {
      if (l.habit_id) repo.skipHabitLine(id, true);
      else repo.deleteTask(id);
    });
  };

  const onUndo = () => {
    if (!undo) return;
    undo.restore();
    notifyChanged();
    setUndo(null);
  };
  const clearUndo = useCallback(() => setUndo(null), []);

  const move = (from: number, to: number) => {
    const ids = lines.map((l) => l.id);
    const target = Math.max(0, Math.min(ids.length - 1, to));
    if (target === from) return;
    // Any line can go anywhere on its own day (owner, 24 Dec 2026).
    repo.dragDay(date, today, moveItem(ids, from, target));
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
            ? (count + 1) * layout.cardRow
            : count * layout.cardRow + layout.touch) +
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
  // One ✓ saves the task and closes the keyboard (feedback round 1, item 2); ✓ on an empty
  // field only closes it. A second ✓ within half a second is ignored, so nothing is saved twice.
  const lastSubmit = useRef(0);
  const submit = () => {
    const now = Date.now();
    if (now - lastSubmit.current < 500) return;
    lastSubmit.current = now;
    const t = draftRef.current.trim();
    inputRef.current?.blur();
    if (!t) return;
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
    setFocusId(null);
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
    setFocusId(null);
    setDate(today);
  };

  // Website keys (lib/webKeys; 1 2 3 and M are in the tab layout). Each does what a swipe or tap does.
  useWebKeys((a) => {
    const ids = lines.map((l) => l.id);
    switch (a) {
      case "prevDay":
        changeDay(-1);
        return true;
      case "nextDay":
        changeDay(1);
        return true;
      case "today":
        goToday();
        return true;
      case "up":
      case "down":
        setFocusId(stepFocus(ids, focus, a === "up" ? -1 : 1));
        return true;
      case "add":
        startAdd();
        return true;
      case "undo":
        if (!undo) return false;
        onUndo();
        return true;
    }
    if (!focus) return false;
    const i = ids.indexOf(focus);
    switch (a) {
      case "toggle":
        toggle(focus);
        return true;
      case "open":
        setSheetFor(focus);
        return true;
      case "moveUp":
      case "moveDown":
        move(i, a === "moveUp" ? i - 1 : i + 1);
        return true;
      case "remove":
        setFocusId(keepFocus(ids, ids.filter((x) => x !== focus), focus));
        remove(focus);
        return true;
      case "clearFocus":
        setFocusId(null);
        return true;
    }
    return false;
  });

  // Tapping the Today tab always comes back to today's card, at the top.
  const todayRef = useRef(today);
  useEffect(() => {
    todayRef.current = today;
  }, [today]);
  useEffect(
    () =>
      onTodayTabPress(() => {
        setUndo(null);
        setFocusId(null);
        pageX.set(0);
        setDate(todayRef.current);
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      }),
    [pageX, scrollRef],
  );

  const chooseLine = chooseFor
    ? lines.find((l) => l.id === chooseFor)
    : undefined;
  const sheetLine = sheetFor ? lines.find((l) => l.id === sheetFor) : undefined;
  // Okido 11: the switch was turned on while the day already has a highlight (Swap / Keep).
  const [highlightConflict, setHighlightConflict] = useState(false);
  // Highlights are for Hogo (owner, 23 Dec 2026): a task outside a project is asked about first.
  const [highlightAsk, setHighlightAsk] = useState(false);
  const applyHighlight = (id: string, on: boolean) => {
    const r = repo.setHighlight(id, on);
    setHighlightConflict(!r.ok);
    notifyChanged();
  };
  const habit = sheetLine?.habit_id ? repo.habitInfo(sheetLine.habit_id) : null;
  const repeat = sheetLine?.repeat_rule_id ? repo.repeatInfo(sheetLine.id) : null;
  // "Delete" on a repeating task asks first: Only today's / Stop repeating / Cancel.
  const [askDelete, setAskDelete] = useState<RepeatDeleteAsk | null>(null);
  const closeSheet = () => {
    setSheetFor(null);
    setHighlightConflict(false);
    setHighlightAsk(false);
  };
  const sheetMove = (target: MoveTarget, day?: string) => {
    if (!sheetLine) return;
    const name = displayText(sheetLine);
    closeSheet();
    const before = repo.getTask(sheetLine.id);
    const r = repo.moveTask(sheetLine.id, target, today, day);
    if (!r || !before) return;
    // Okido 15: every move to tomorrow is counted (Undo puts the count back with the task).
    if (isMoveToTomorrow(target, before, r.landedOn, today)) repo.recordMoveToTomorrow(sheetLine.id);
    notifyChanged();
    setUndo({
      key: nextUndoKey(),
      message: moveMessage(name, target, r.landedOn),
      restore: () => repo.restoreTaskSnapshot(before),
    });
  };

  // ----- Okido under the card (phase 2; design/okido/okido-lines.json) -----
  const sync = useSyncStatus();
  // The highlight sheet: the front burner's to-dos first, then ("other") the loose tasks on the card.
  const [pickHighlight, setPickHighlight] = useState<"project" | "other" | null>(null);
  useEffect(() => {
    // Remember today's highlight: tomorrow's line 17 needs it after midnight moved it to Next.
    if (date !== today) return;
    const h = lines.find((l) => l.is_highlight && !l.habit_id);
    okido.rememberHighlight(today, h?.id ?? null);
  }, [date, today, lines]);
  const okidoState = useMemo(() => {
    void version;
    if (date !== today) return null;
    const claude = okido.claudeAddedSinceOpen();
    // Front and back burner: the one-time line after the move, and the quiet nudge.
    const front = frontOf(repo.listProjects());
    const moved = movedLineShows({
      movedCount: repo.burnersMovedCount(),
      ...repo.movedLineState(),
      today,
      isToday: true,
      hasFront: !!front,
    });
    const nudge = nudgeLine({
      isToday: true,
      front: front?.name ?? null,
      openTodos: front?.openCount ?? 0,
      linkedOnToday: front ? repo.projectOnDay(front.id, today) : false,
      hiddenToday: repo.nudgeHiddenOn(today),
    });
    const view = pickTodayOkido({
      isToday: true,
      lines: lines.map((l) => ({ done: l.done, isHabit: !!l.habit_id, highlight: l.is_highlight, skipped: l.skipped })),
      maxLines: rules.maxLines,
      yesterdayHighlightOpen: !!okido.openYesterdayHighlight(today),
      syncFailed: sync.signedIn && !!sync.error && !sync.busy,
      claudeAdded: claude.length,
      daysSincePreviousOpen: okido.daysSincePreviousOpen(today),
      nextCount: okido.nextCount(),
      nextSeenToday: okido.nextSeenOn(today),
      daysSinceInstall: okido.daysSinceInstall(today),
      web: WEB,
      projectsMoved: moved,
      frontBurnerNudge: nudge,
      frontTodos: front?.openCount ?? 0,
    });
    return { view, claude, front };
  }, [date, today, version, lines, sync.signedIn, sync.error, sync.busy]);
  const okidoView = okidoState?.view ?? null;
  const okidoLineId = okidoView?.kind === "line" ? okidoView.line.id : null;
  useEffect(() => {
    // The one-time line lasts its first day only.
    if (okidoLineId === "moved") repo.markMovedLineShown(today);
  }, [okidoLineId, today]);
  // "Pick one" on the nudge: the front burner's open to-dos; tapping one puts it on today.
  const [pickTodo, setPickTodo] = useState(false);
  const frontTodos = useMemo(() => {
    void version;
    const f = okidoState?.front;
    return f ? orderPath(repo.projectSteps(f.id)).filter((s) => !s.done).map((s) => ({ id: s.id, text: s.text })) : [];
  }, [okidoState?.front, version]);
  const frontName = okidoState?.front?.name ?? null;
  const otherOptions = otherHighlightChoices(lines).map((l) => ({ id: l.id, text: displayText(l) }));
  const closeHighlight = () => setPickHighlight(null);

  const okidoAction = (id: TodayLineId) => {
    switch (id) {
      case "17": {
        // To today: on today's card, as the highlight when today has none.
        const t = okido.openYesterdayHighlight(today);
        if (!t) return;
        repo.putOnDay(t.id, today, today);
        if (!lines.some((l) => l.is_highlight)) repo.setHighlight(t.id, true);
        notifyChanged();
        return;
      }
      case "18":
        void syncNow();
        return;
      case "2": {
        const target = claudeShowTarget(okidoState?.claude ?? []);
        okido.markClaudeShown();
        notifyChanged();
        if (target?.kind === "day") {
          if (target.date !== date) {
            setUndo(null);
            setDate(target.date);
          }
        } else if (target) {
          router.navigate({ pathname: "/later", params: { list: target.kind === "next" ? "Next" : "Someday", at: String(Date.now()) } });
        }
        return;
      }
      case "4":
        okido.markNextSeen(today);
        notifyChanged();
        router.navigate({ pathname: "/later", params: { list: "Next", at: String(Date.now()) } });
        return;
      case "1":
        setPickHighlight("project");
        return;
      case "moved":
        repo.markMovedChosen();
        notifyChanged();
        openProjects();
        return;
      case "fb":
        setPickTodo(true);
        return;
    }
  };

  return (
    // Website on a laptop: Later › Next beside the card (design DToday).
    <Screen aside={WEB ? <NextAside today={today} reduced={reduced} /> : undefined}>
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
            onKeyPress={(e) => {
              // Website: Esc stops typing (the text stays, as when the phone's keyboard closes).
              if (WEB && e.nativeEvent.key === "Escape") inputRef.current?.blur();
            }}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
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
              titleExtra={
                WEB ? (
                  <>
                    {date !== today ? <DayButton label="Today" onPress={goToday} /> : null}
                    <DayButton label="‹" name="Previous day" onPress={() => changeDay(-1)} />
                    <DayButton label="›" name="Next day" onPress={() => changeDay(1)} />
                  </>
                ) : undefined
              }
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
                keyboardDismissMode={keyboardDismissModeFor(Platform.OS)}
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
                    {milestone ? (
                      <MilestoneCard
                        name={milestone.name}
                        title={milestoneText(milestone.kind, milestone.value, milestone.name).title}
                        sub={milestone.sub}
                        onNice={() => {
                          progress.markMilestoneSeen(milestone.id);
                          notifyChanged();
                        }}
                      />
                    ) : null}
                    {date === today ? <ReviewBar reduced={reduced} /> : null}
                    <BirthdayBoxes
                      birthdays={birthdays}
                      notes={notes}
                      today={today}
                      onClose={(id) => {
                        repo.dismissBirthday(id, date);
                        notifyChanged();
                      }}
                      onCloseNote={(id) => {
                        menu.hideGoodToKnow(id, date);
                        notifyChanged();
                      }}
                      onOpenNote={(id) => setNoteOpen({ kind: 'note', id })}
                    />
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
                        focusId={focus}
                      />
                      {okidoView?.kind === "line" ? (
                        <OkidoLine
                          mood={okidoView.line.mood}
                          text={okidoView.line.text}
                          action={
                            okidoView.line.action
                              ? { label: okidoView.line.action.label, onPress: () => okidoAction(okidoView.line.id) }
                              : undefined
                          }
                          onHide={
                            okidoView.line.id === "fb"
                              ? () => {
                                  repo.hideNudgeFor(today);
                                  notifyChanged();
                                }
                              : undefined
                          }
                        />
                      ) : null}
                      {okidoView?.kind === "allDone" ? (
                        <View style={styles.allDone}>
                          <OkidoLarge
                            mood="happy"
                            size={124}
                            layout="row"
                            titleSize={24}
                            title={okidoView.title}
                            subtext={okidoView.subtext}
                          />
                        </View>
                      ) : null}
                    </View>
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

        {moment && !undo ? (
          <View style={styles.moment} pointerEvents="none">
            <MomentBar key={moment.key} moment={moment} reduced={reduced} onDone={clearMoment} />
          </View>
        ) : null}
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
      <HighlightPickSheet
        visible={!!pickHighlight}
        title={pickHighlight === "other" ? HIGHLIGHT_PICK.otherTitle : HIGHLIGHT_PICK.title}
        subtitle={
          pickHighlight === "other"
            ? HIGHLIGHT_PICK.otherSubtitle
            : !frontName
              ? HIGHLIGHT_PICK.noFront
              : frontTodos.length
                ? HIGHLIGHT_PICK.from(frontName)
                : HIGHLIGHT_PICK.noTodos(frontName)
        }
        tasks={pickHighlight === "other" ? otherOptions : frontTodos.map((s, i) => (i === 0 ? { ...s, note: "next" } : s))}
        more={
          pickHighlight === "other"
            ? []
            : [
                ...(frontTodos.length
                  ? []
                  : [
                      {
                        label: frontName ? HIGHLIGHT_PICK.addTodo : HIGHLIGHT_PICK.chooseProject,
                        onPress: () => {
                          closeHighlight();
                          openProjects();
                        },
                      },
                    ]),
                ...(otherOptions.length ? [{ label: HIGHLIGHT_PICK.other, onPress: () => setPickHighlight("other") }] : []),
              ]
        }
        back={pickHighlight === "other" ? { label: "Back", onPress: () => setPickHighlight("project") } : undefined}
        onClose={closeHighlight}
        onPick={(id) => {
          if (pickHighlight === "other") repo.setHighlight(id, true);
          else repo.highlightStep(id, today, today);
          notifyChanged();
          closeHighlight();
        }}
      />
      <HighlightPickSheet
        visible={pickTodo}
        title={okidoState?.front?.name ?? "Pick one"}
        subtitle="Put one on today."
        tasks={frontTodos}
        pickLabel={(t) => `Put ${t} on today`}
        onClose={() => setPickTodo(false)}
        onPick={(id) => {
          repo.planStep(id, today, today);
          notifyChanged();
          setPickTodo(false);
        }}
      />
      <GoodToKnowSheet
        open={noteOpen}
        today={today}
        onClose={() => setNoteOpen(null)}
        onDeleted={(n) =>
          setUndo({
            key: nextUndoKey(),
            message: `${n.text} deleted`,
            restore: () => menu.restoreGoodToKnow(n),
          })
        }
      />
      <TaskSheet
        visible={!!sheetLine}
        kind={sheetLine?.habit_id ? "habit" : "day"}
        name={sheetLine ? displayText(sheetLine) : ""}
        subtitle={
          sheetLine?.habit_id && habit
            ? `A habit, from your resolution ${habit.resolutionName}`
            : null
        }
        primaryLabel={sheetLine?.done ? "Mark as not done" : "Mark as done"}
        onPrimary={() => {
          if (sheetLine) toggle(sheetLine.id);
          closeSheet();
        }}
        onClose={closeSheet}
        onRename={
          // A habit with options: the text chosen for this day can be changed, the habit keeps its name.
          sheetLine?.habit_id && !sheetLine.choice_text && !sheetLine.needsChoice
            ? undefined
            : (text) => {
                if (!sheetLine) return;
                if (sheetLine.habit_id) repo.setChoice(sheetLine.id, text);
                else repo.renameTask(sheetLine.id, text, today);
                notifyChanged();
              }
        }
        highlight={sheetLine?.is_highlight}
        highlightConflict={highlightConflict}
        onHighlight={(on) => {
          if (!sheetLine) return;
          const ask = on && asksIfHogo(sheetLine);
          setHighlightAsk(ask);
          setHighlightConflict(false);
          if (!ask) applyHighlight(sheetLine.id, on);
        }}
        highlightAsk={highlightAsk}
        onHighlightYes={() => {
          setHighlightAsk(false);
          if (sheetLine) applyHighlight(sheetLine.id, true);
        }}
        onHighlightNo={() => setHighlightAsk(false)}
        onSwapHighlight={() => {
          if (!sheetLine) return;
          repo.swapHighlight(sheetLine.id);
          setHighlightConflict(false);
          notifyChanged();
        }}
        onKeepHighlight={() => setHighlightConflict(false)}
        tomorrowNudge={sheetLine ? tomorrowNudge(sheetLine.tomorrow_moves) : null}
        repeatText={repeat?.sentence ?? "Never"}
        repeatDay={date}
        repeatRule={repeat?.rule ?? null}
        onRepeatDone={(rule) => {
          if (!sheetLine) return;
          const name = displayText(sheetLine);
          const isNew = !!rule && !(repeat && samePattern(repeat.rule, rule));
          repo.setTaskRepeat(sheetLine.id, rule, today);
          notifyChanged();
          if (isNew && rule) {
            // Okido 3: the sheet closes and a calm toast says when it comes back.
            closeSheet();
            setUndo(null);
            setMoment({ key: ++momentSeq, title: `${name} repeats`, sub: backPhrase(rule), mood: "calm" });
          }
        }}
        moveTargets={[
          { key: "tomorrow", label: "Tomorrow" },
          { key: "next", label: "Next" },
          { key: "date", label: "Date…" },
        ]}
        onMove={sheetMove}
        today={today}
        currentDay={date}
        daysWithTasks={repo.daysWithTasks}
        onDelete={() => {
          if (!sheetLine) return;
          const l = sheetLine;
          closeSheet();
          if (repeat) {
            const ask = { id: l.id, name: displayText(l), sentence: repeat.sentence };
            // Open the question once the sheet has gone (one modal at a time).
            setTimeout(() => setAskDelete(ask), 320);
            return;
          }
          withUndo(l.id, `${displayText(l)} deleted`, () => repo.deleteTask(l.id));
        }}
        onSkip={() => {
          if (!sheetLine) return;
          const l = sheetLine;
          closeSheet();
          withUndo(l.id, `${displayText(l)} is off the card`, () =>
            repo.skipHabitLine(l.id, true),
          );
        }}
        rhythmText={habit?.rhythm}
        onRhythm={() => {
          if (!sheetLine?.habit_id) return;
          const habitId = sheetLine.habit_id;
          closeSheet();
          // The habit's edit screen in the Menu.
          setTimeout(() => router.push(`/menu/habit?id=${habitId}&from=today` as Href), 280);
        }}
      />
      <RepeatDeleteDialog
        ask={askDelete}
        today={today}
        onClose={() => setAskDelete(null)}
      />
    </Screen>
  );
}

/** Website: ‹ › and Today next to the date (owner's choice, 12 Dec 2026). */
function DayButton({ label, name, onPress }: { label: string; name?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
      style={({ hovered }: { hovered?: boolean }) => [
        styles.dayButton,
        label.length > 1 && styles.dayButtonWide,
        hovered && styles.dayButtonHover,
      ]}
    >
      <Text style={label.length > 1 ? styles.dayButtonText : styles.dayButtonArrow}>{label}</Text>
    </Pressable>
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
  dayButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  dayButtonWide: { width: "auto", paddingHorizontal: 12 },
  dayButtonHover: { backgroundColor: colors.card },
  dayButtonArrow: { fontFamily: fonts.ui400, fontSize: 20, lineHeight: 22, color: colors.ink },
  dayButtonText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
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
  fadeTop: { position: "absolute", left: 0, right: 0, top: 0, height: 24 },
  fadeBottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
  },
  // Okido A4: below the card, which stays untouched (03-today-four-moments, phone 4).
  allDone: { marginTop: 40, paddingLeft: 8 },
  undo: { position: "absolute", left: 0, right: 0, bottom: 12 },
  moment: { position: "absolute", left: 0, right: 0, bottom: 16 },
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
