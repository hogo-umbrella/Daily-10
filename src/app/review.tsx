import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, SecondaryButton, TextButton } from '@/components/Buttons';
import { OkidoLarge, OkidoLine } from '@/components/Okido';
import { ChooseBody } from '@/components/BurnerSheets';
import { Screen } from '@/components/Screen';
import { UndoBar } from '@/components/UndoBar';
import { useWebKeyEvents } from '@/components/useWebKeys';
import { menu, notifyChanged, repo, review, useTodayKey } from '@/data';
import {
  dayButtonDate,
  reviewRangeText,
  reviewWeekFor,
  wasOnText,
  WEEKDAY_BUTTONS,
  type DayDot,
  type HabitReviewRow,
} from '@/lib/review';
import { progressLine, REVIEW_BURNER_TEXT, reviewBurnerAsks, reviewSwapOptions } from '@/lib/burners';
import { formatShortDay } from '@/lib/dates';
import { pickHabitNudge, weekReviewedMood, weekReviewedText } from '@/lib/okidoReview';
import type { Task } from '@/lib/types';
import { colors, fonts, layout, scoreTextColours } from '@/theme';

/** What was decided for a task: a day (ISO weekday), Already done, Delete, or left on Next. */
type Decision = { kind: 'day'; weekday: number } | { kind: 'done' } | { kind: 'delete' } | { kind: 'next' };

type Step = { kind: 'habits' } | { kind: 'count' } | { kind: 'task'; index: number } | { kind: 'burner' } | { kind: 'reviewed' };

/**
 * The weekly review (App-Weekly-Review). No tab bar. Habit review → how many tasks not done →
 * one task per screen → once "Is this still your front burner?" (only with a front burner,
 * docs/11-burners.md) → Week reviewed. Close on every screen keeps what was decided.
 * Opened from the bar on Today or Menu → Weekly review; `week` is the Monday of the week.
 */
export default function WeeklyReview() {
  const params = useLocalSearchParams<{ week?: string }>();
  const today = useTodayKey();
  const [monday] = useState(() => params.week || reviewWeekFor(today, menu.getReview().weekday));

  const [habits] = useState<HabitReviewRow[]>(() => review.habitRows(monday, today));
  // The tasks are fixed when the review opens, each with the task as it was (so a decision can
  // be changed after Back: the task is put back first).
  const [tasks] = useState<Task[]>(() => review.reviewTasks(monday));
  const snapshots = useRef(new Map(tasks.map((t) => [t.id, t])));
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [step, setStep] = useState<Step>({ kind: 'habits' });
  const [undo, setUndo] = useState<{ key: number; message: string; index: number; id: string } | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
  }, []);

  // Website: opened straight from its address there is nothing to go back to, so go to Today.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/today' as Href));

  const finish = useCallback(() => {
    review.completeReview(monday, today);
    notifyChanged();
    setStep({ kind: 'reviewed' });
  }, [monday, today]);

  // Asked once per review, about the project that was in front when the review opened.
  const [burnerAsk] = useState(() => !!reviewBurnerAsks(repo.listProjects()));
  const afterTasks = () => (burnerAsk ? setStep({ kind: 'burner' }) : finish());

  const goToTask = (index: number) => {
    if (index >= tasks.length) afterTasks();
    else setStep({ kind: 'task', index });
  };

  /** Put the task back as it was, then carry out the new decision. */
  const decide = (id: string, d: Decision) => {
    const before = snapshots.current.get(id);
    if (!before) return;
    repo.restoreTaskSnapshot(before);
    if (d.kind === 'day') repo.putOnDay(id, dayButtonDate(today, d.weekday), today);
    else if (d.kind === 'done') repo.setDone(id, true);
    else if (d.kind === 'delete') repo.deleteTask(id);
    notifyChanged();
    setDecisions((prev) => ({ ...prev, [id]: d }));
  };

  const back = () => {
    if (advanceTimer.current) return;
    if (step.kind === 'count') setStep({ kind: 'habits' });
    else if (step.kind === 'task') setStep(step.index === 0 ? { kind: 'count' } : { kind: 'task', index: step.index - 1 });
    else if (step.kind === 'burner') setStep(tasks.length ? { kind: 'task', index: tasks.length - 1 } : { kind: 'habits' });
  };

  const counter = step.kind === 'task' ? `Not done · ${step.index + 1} of ${tasks.length}` : '';

  return (
    <Screen bottomInset>
      <View style={styles.bar}>
        <View style={styles.side}>
          {step.kind === 'count' || step.kind === 'task' || step.kind === 'burner' ? (
            <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={{ left: 12, right: 12 }} style={styles.sideBtn}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.counter}>{counter}</Text>
        <View style={[styles.side, { alignItems: 'flex-end' }]}>
          {step.kind !== 'reviewed' ? (
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={{ left: 12, right: 12 }} style={styles.sideBtn}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {step.kind === 'habits' ? (
        <HabitReview
          monday={monday}
          rows={habits}
          onNext={() => (tasks.length === 0 ? afterTasks() : setStep({ kind: 'count' }))}
        />
      ) : null}

      {step.kind === 'count' ? <CountScreen count={tasks.length} onStart={() => goToTask(0)} /> : null}

      {step.kind === 'task' && tasks[step.index] ? (
        <TaskScreen
          key={tasks[step.index].id}
          task={tasks[step.index]}
          today={today}
          decision={decisions[tasks[step.index].id]}
          onDay={(weekday) => {
            if (advanceTimer.current) return;
            const index = step.index;
            const t = tasks[index];
            decide(t.id, { kind: 'day', weekday });
            // Show the chosen day for a moment, then the next task.
            if (advanceTimer.current) clearTimeout(advanceTimer.current);
            advanceTimer.current = setTimeout(() => {
              advanceTimer.current = null;
              goToTask(index + 1);
            }, 250);
          }}
          onNext={() => {
            if (advanceTimer.current) return;
            decide(tasks[step.index].id, { kind: 'next' });
            goToTask(step.index + 1);
          }}
          onDone={() => {
            if (advanceTimer.current) return;
            decide(tasks[step.index].id, { kind: 'done' });
            goToTask(step.index + 1);
          }}
          onDelete={() => {
            if (advanceTimer.current) return;
            const t = tasks[step.index];
            decide(t.id, { kind: 'delete' });
            setUndo({ key: Date.now(), message: `${t.text} deleted`, index: step.index, id: t.id });
            goToTask(step.index + 1);
          }}
        />
      ) : null}

      {step.kind === 'burner' ? <BurnerQuestion onDone={finish} /> : null}

      {step.kind === 'reviewed' ? <Reviewed monday={monday} today={today} /> : null}

      {undo ? (
        <View style={styles.undo}>
          <UndoBar
            key={undo.key}
            message={undo.message}
            onUndo={() => {
              decide(undo.id, { kind: 'next' });
              setDecisions((prev) => {
                const next = { ...prev };
                delete next[undo.id];
                return next;
              });
              setStep({ kind: 'task', index: undo.index });
              setUndo(null);
            }}
            onTimeout={() => setUndo(null)}
          />
        </View>
      ) : null}
    </Screen>
  );
}

// ---------- 1 · Habit review ----------

function Dot({ state }: { state: DayDot }) {
  return <View style={[styles.dot, state === 'done' ? styles.dotDone : state === 'missed' ? styles.dotMissed : styles.dotNone]} />;
}

const DOT_WORDS: Record<DayDot, string> = { done: 'done', missed: 'missed', none: 'not planned' };
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function HabitReview({ monday, rows, onNext }: { monday: string; rows: HabitReviewRow[]; onNext: () => void }) {
  // Okido 16: under the habit done on the smallest share of its days, when under half.
  const nudge = useMemo(() => pickHabitNudge(rows), [rows]);
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">
          Habit review
        </Text>
        <Text style={styles.dates}>{reviewRangeText(monday)}</Text>
        <View style={{ height: 14 }} />
        {rows.length === 0 ? <Text style={[styles.habitRow, styles.empty]}>No habit lines this week.</Text> : null}
        {rows.map((r) => (
          <View key={r.habitId}>
          <View
            style={styles.habitRow}
            accessible
            accessibilityLabel={`${r.name}, ${r.done} of ${r.planned}, ${r.colour === 'green' ? 'on track' : r.colour === 'orange' ? 'a bit behind' : 'behind'}. ${r.days
              .map((d, i) => `${DAY_NAMES[i]} ${DOT_WORDS[d]}`)
              .join(', ')}`}
          >
            <Text style={styles.habitName} numberOfLines={1}>
              {r.name}
            </Text>
            <View style={styles.habitRight}>
              <View style={styles.dots}>
                {r.days.map((d, i) => (
                  <Dot key={i} state={d} />
                ))}
              </View>
              <Text style={[styles.habitCount, { color: scoreTextColours[r.colour] }]}>
                {r.done}/{r.planned}
              </Text>
            </View>
          </View>
          {nudge?.habitId === r.habitId ? (
            <View style={styles.nudge}>
              <OkidoLine
                mood="unimpressed"
                text={nudge.text}
                action={{
                  label: 'Adjust',
                  // The habit's rhythm, with the lower number filled in (saved only on Save).
                  onPress: () => router.push(`/menu/habit?id=${r.habitId}&from=review&suggest=${nudge.lower}` as Href),
                }}
              />
            </View>
          ) : null}
          </View>
        ))}
        <View style={styles.endLine} />
      </ScrollView>
      <PrimaryButton label="Next" onPress={onNext} />
    </View>
  );
}

// ---------- 2 · Count ----------

function CountScreen({ count, onStart }: { count: number; onStart: () => void }) {
  return (
    <View style={styles.flex}>
      <View style={styles.flex} />
      <View style={styles.countBlock}>
        <View style={styles.countCircle} accessible accessibilityLabel={`${count} ${count === 1 ? 'task' : 'tasks'} not done`}>
          <Text style={styles.countNumber} maxFontSizeMultiplier={1.1}>
            {count}
          </Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.countTitle}>{count === 1 ? 'task not done' : 'tasks not done'}</Text>
          <Text style={styles.countNote}>Ready to review, one at a time.</Text>
        </View>
      </View>
      <View style={styles.flex} />
      <PrimaryButton label="Start" onPress={onStart} />
    </View>
  );
}

// ---------- 3 · One task per screen ----------

function TaskScreen({
  task,
  today,
  decision,
  onDay,
  onNext,
  onDone,
  onDelete,
}: {
  task: Task;
  today: string;
  decision?: Decision;
  onDay: (weekday: number) => void;
  onNext: () => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const chosen = decision?.kind === 'day' ? decision.weekday : null;
  // Website: 1–7 pick a day, N leaves it on Next, D is Already done (design "weekly review, not done").
  useWebKeyEvents((e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '7') onDay(Number(k));
    else if (k === 'n') onNext();
    else if (k === 'd') onDone();
    else return false;
    return true;
  });
  return (
    <View style={styles.flex}>
      <View style={{ height: 40 }} />
      <View style={styles.taskCard}>
        <Text style={styles.taskName}>{task.text}</Text>
        {task.came_from_date ? <Text style={styles.taskWas}>{wasOnText(task.came_from_date)}</Text> : null}
      </View>
      <View style={{ height: 26 }} />
      <Text style={styles.whenLabel}>When this week?</Text>
      <View style={styles.grid}>
        {WEEKDAY_BUTTONS.map((label, i) => {
          const weekday = i + 1;
          const on = chosen === weekday;
          const date = dayButtonDate(today, weekday);
          return (
            <Pressable
              key={label}
              onPress={() => {
                onDay(weekday);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${DAY_NAMES[i]}, ${formatShortDay(date)}${date === today ? ', today' : ''}`}
              style={({ pressed }) => [styles.dayBtn, on && styles.dayBtnOn, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.dayText, on && styles.dayTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel="Next, leave it on Next"
          style={({ pressed }) => [styles.dayBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.dayText, { fontFamily: fonts.ui400 }]}>Next</Text>
        </Pressable>
      </View>
      {Platform.OS === 'web' ? (
        <View style={styles.keys}>
          <KeyHint keys={['1', '7']} label="a day" />
          <KeyHint keys={['N']} label="Next" />
          <KeyHint keys={['D']} label="Already done" />
        </View>
      ) : null}
      <View style={styles.flex} />
      <SecondaryButton label="Already done" onPress={onDone} />
      <TextButton label="Delete this task" onPress={onDelete} />
    </View>
  );
}

/** Website: "1 – 7 a day" under the day buttons. */
function KeyHint({ keys, label }: { keys: string[]; label: string }) {
  return (
    <View style={styles.keyHint}>
      {keys.map((k, i) => (
        <View key={k} style={styles.keyHintRow}>
          {i > 0 ? <Text style={styles.keyHintText}>–</Text> : null}
          <View style={styles.kbd}>
            <Text style={styles.kbdText}>{k}</Text>
          </View>
        </View>
      ))}
      <Text style={styles.keyHintText}>{label}</Text>
    </View>
  );
}

// ---------- 4 · Is this still your front burner? ----------

function BurnerQuestion({ onDone }: { onDone: () => void }) {
  const [data] = useState(() => {
    const projects = repo.listProjects();
    const front = reviewBurnerAsks(projects);
    return { front, steps: front ? repo.projectSteps(front.id) : [], back: reviewSwapOptions(projects) };
  });
  const [swapping, setSwapping] = useState(false);
  const [picked, setPicked] = useState<string | null>(data.back[0]?.id ?? null);
  const { front } = data;
  if (!front) return null;
  return (
    <View style={styles.flex}>
      <View style={{ height: 40 }} />
      {swapping && data.back.length ? (
        <ScrollView style={styles.flex} contentContainerStyle={styles.chooseBox} showsVerticalScrollIndicator={false}>
          <ChooseBody
            title={REVIEW_BURNER_TEXT.swapTitle}
            subtitle={`${front.name} goes to the back burner. Its to-dos are kept for when it comes back.`}
            options={data.back.map((p) => ({ id: p.id, name: p.name }))}
            selected={picked}
            onSelect={setPicked}
            confirmLabel="Put on the front burner"
            onConfirm={() => {
              if (!picked) return;
              repo.bringForward(picked);
              notifyChanged();
              onDone();
            }}
            footer={<TextButton label="Keep it" onPress={onDone} />}
          />
        </ScrollView>
      ) : (
        <>
          <Text style={styles.title} accessibilityRole="header">
            {REVIEW_BURNER_TEXT.question}
          </Text>
          <View style={{ height: 22 }} />
          <View style={styles.taskCard}>
            <Text style={styles.taskName}>{front.name}</Text>
            <Text style={styles.taskWas}>{progressLine(data.steps)}</Text>
          </View>
          <View style={styles.flex} />
          <PrimaryButton label={REVIEW_BURNER_TEXT.keep} onPress={onDone} />
          {swapping ? null : (
            <SecondaryButton
              label={data.back.length ? REVIEW_BURNER_TEXT.swap : REVIEW_BURNER_TEXT.swapOnlyBack}
              onPress={() => {
                if (data.back.length) {
                  setSwapping(true);
                  return;
                }
                repo.parkProject(front.id);
                notifyChanged();
                onDone();
              }}
              style={{ marginTop: 10 }}
            />
          )}
        </>
      )}
    </View>
  );
}

// ---------- 5 · Week reviewed ----------

function Reviewed({ monday, today }: { monday: string; today: string }) {
  const summary = useMemo(() => review.weekSummary(monday, today), [monday, today]);
  const words = summary.colour === 'green' ? 'on track' : summary.colour === 'orange' ? 'a bit behind' : 'behind';
  // Okido A7 replaces the coloured ring; its mood follows the ring's colour.
  const mood = weekReviewedMood(summary.colour);
  const text = weekReviewedText(mood);
  return (
    <View style={styles.flex}>
      <View style={styles.flex} />
      <View
        style={styles.reviewedBlock}
        accessible
        accessibilityLabel={`${text.title}. ${text.subtext ? `${text.subtext} ` : ''}This week: ${words}, ${summary.done} of ${summary.planned} habit lines.`}
      >
        <OkidoLarge mood={mood} size={190} title={text.title} subtext={text.subtext ?? undefined} titleSize={28} />
      </View>
      <View style={styles.flex} />
      <PrimaryButton label="Back to Today" onPress={() => router.dismissTo('/today' as Href)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { minHeight: layout.topBar, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { minWidth: 60 },
  sideBtn: { minHeight: layout.touch, justifyContent: 'center' },
  backText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  closeText: { fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
  counter: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },

  title: { fontFamily: fonts.serif500, fontSize: 26, lineHeight: 31, color: colors.ink, paddingTop: 6 },
  dates: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, paddingTop: 4 },
  habitRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.cardLine,
  },
  empty: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, paddingVertical: 14 },
  habitName: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  habitRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotDone: { backgroundColor: colors.green },
  dotMissed: { borderWidth: 1.5, borderColor: colors.muted },
  dotNone: { backgroundColor: colors.cardLine },
  habitCount: { minWidth: 38, textAlign: 'right', fontFamily: fonts.ui600, fontSize: 14, fontVariant: ['tabular-nums'] },
  endLine: { borderTopWidth: 1, borderTopColor: colors.cardLine },

  countBlock: { alignItems: 'center', gap: 22 },
  countCircle: {
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
  },
  countNumber: { fontFamily: fonts.serif500, fontSize: 96, lineHeight: 104, letterSpacing: -3, color: colors.bg },
  countTitle: { fontFamily: fonts.serif500, fontSize: 30, color: colors.ink },
  countNote: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong, paddingTop: 8 },

  taskCard: {
    backgroundColor: colors.card,
    borderRadius: 4,
    paddingVertical: 22,
    paddingHorizontal: 20,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  taskName: { fontFamily: fonts.serif500, fontSize: 24, color: colors.ink },
  taskWas: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong, paddingTop: 4 },
  whenLabel: { fontFamily: fonts.ui600, fontSize: 13, color: colors.mutedStrong, paddingBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 12 },
  keyHint: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  keyHintRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  keyHintText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  kbd: { borderWidth: 1, borderColor: colors.fieldBorder, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 0 },
  kbdText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  dayBtn: {
    width: '22.6%',
    flexGrow: 1,
    height: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBtnOn: { backgroundColor: colors.green, borderColor: colors.green },
  dayText: { fontFamily: fonts.ui500, fontSize: 15, color: colors.ink },
  dayTextOn: { fontFamily: fonts.ui600, color: colors.card },

  reviewedBlock: { alignItems: 'center' },
  chooseBox: { gap: 12, paddingBottom: 16 },
  nudge: { marginTop: -12, paddingBottom: 2 },
  undo: { position: 'absolute', left: layout.padX, right: layout.padX, bottom: 90 },
});
