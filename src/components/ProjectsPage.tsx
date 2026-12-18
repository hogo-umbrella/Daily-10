// Later › Projects as "a path and a shelf" (docs/11-burners.md, option 5; design
// App-Burners-Path). The page is the front burner: its name, one line of progress, the path of
// to-dos. The back burner is a plain card at the foot that opens over the path.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { notifyChanged, repo, useDataVersion } from '@/data';
import { addDays, formatDayMonth, formatShortDay } from '@/lib/dates';
import {
  backBurner,
  BURNER_TEXT,
  frontsTitle,
  finishedTexts,
  frontProjects,
  nextTodo,
  pathDayLabel,
  progressLine,
  stepsBackLine,
} from '@/lib/burners';
import { byWhenLabel, deleteProjectText } from '@/lib/later';
import { colors, fonts, layout } from '@/theme';
import { BurnerPath, PATH } from './BurnerPath';
import { ClosedShelf, ShelfPanel } from './BurnerShelf';
import { ChooseBody, ChooseOneSheet, chooseNextTitles, ParkOrFinishSheet, PickDaySheet, RenameSheet, SwapSheet, TodoSheet } from './BurnerSheets';
import { PrimaryButton } from './Buttons';
import { ConfirmDialog } from './ConfirmDialog';
import { OkidoImage, OkidoLarge, OkidoLine } from './Okido';
import type { useLaterUndo } from './useLaterUndo';
import { useWebKeys } from './useWebKeys';
import { useWebLayout } from './useWebLayout';
import { stepFocus } from '@/lib/webKeys';
import { clickWords } from '@/lib/webWords';

type Undo = ReturnType<typeof useLaterUndo>;
type Snapshot = repo.StatusSnapshot;

/** One sheet at a time: open the next once the last has gone. */
const SHEET_GAP = 320;

export function ProjectsPage({ today, reduced, u }: { today: string; reduced: boolean; u: Undo }) {
  const version = useDataVersion();
  const data = useMemo(() => {
    void version;
    const projects = repo.listProjects();
    const fronts = frontProjects(projects);
    const front = fronts[0] ?? null;
    return { projects, fronts, front, back: backBurner(projects), steps: front ? repo.projectSteps(front.id) : [] };
  }, [version]);
  const { fronts, front, back, steps } = data;
  const twoFronts = fronts.length > 1;

  // Website (Web-Burners-Path): a laptop gives the back burner its own column beside the path;
  // tablet and phone width keep the iPhone page. With a mouse (tablet, laptop) a to-do shows
  // Put on today, Tomorrow and a grip on hover.
  const web = useWebLayout();
  const onWeb = Platform.OS === 'web';
  const laptop = web === 'laptop';
  const wideWeb = onWeb && web !== 'phone';
  const shelfWeb = onWeb
    ? {
        note: web === 'tablet' ? BURNER_TEXT.shelfNote : clickWords(BURNER_TEXT.shelfNote, true),
        foldChevron: web === 'phone',
        startButton: web !== 'phone',
        hoverOpen: laptop,
      }
    : undefined;

  // ----- one-time texts and lines that last until you leave -----
  const [firstTime] = useState(() => repo.movedPageShows());
  const [backLine, setBackLine] = useState<{ id: string; text: string } | null>(null);
  const [shelfOpen, setShelfOpen] = useState(false);
  useFocusEffect(
    useCallback(
      () => () => {
        // Leaving Later: the "back as to-dos" line goes, the shelf folds, the one-time text is spent.
        setBackLine(null);
        setShelfOpen(false);
        if (firstTime) repo.markMovedPageSeen();
      },
      [firstTime],
    ),
  );
  useEffect(
    () => () => {
      if (firstTime) repo.markMovedPageSeen();
    },
    [firstTime],
  );

  // ----- sheets -----
  const [todoFor, setTodoFor] = useState<string | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [parkFor, setParkFor] = useState<{ id: string; thenId: string | null } | null>(null);
  const [renameFor, setRenameFor] = useState<{ id: string; withDate: boolean } | null>(null);
  const [deleteFor, setDeleteFor] = useState<string | null>(null);
  const [chooseNext, setChooseNext] = useState<{ closedName: string; undo: Snapshot } | null>(null);
  const [twoPick, setTwoPick] = useState<string | null>(null);
  const later = (fn: () => void) => setTimeout(fn, SHEET_GAP);

  const byId = (id: string | null | undefined) => (id ? data.projects.find((p) => p.id === id) ?? null : null);

  // ----- moving projects -----
  /** Bring one forward; the "Its n steps are back" line when it has to-dos. Returns the snapshot. */
  const forward = (id: string): Snapshot => {
    const p = byId(id);
    const snap = repo.bringForward(id);
    if (firstTime) {
      repo.markMovedPageSeen();
      repo.markMovedChosen();
    }
    const line = p ? stepsBackLine(p.stepCount) : null;
    setBackLine(line ? { id, text: line } : null);
    setShelfOpen(false);
    return snap;
  };
  const showUndo = (message: string, snap: Snapshot) => u.show(message, () => repo.restoreStatuses(snap));

  const start = (id: string) => {
    const p = byId(id);
    const snap = forward(id);
    showUndo(`${p?.name ?? 'It'} is on the front burner`, snap);
  };

  const onShelfTitle = (id: string) => {
    if (!front) {
      start(id);
      return;
    }
    setSwapFor(id);
  };

  const addTitle = (name: string) => {
    repo.addBackBurner(name);
    notifyChanged();
  };

  // ----- the to-dos -----
  const next = nextTodo(steps);
  const finished = steps.length > 0 && steps.every((s) => s.done);
  const [adding, setAdding] = useState(false);
  const addRef = useRef<ComponentRef<typeof TextInput>>(null);
  const addDraft = useRef('');
  const submitAdd = () => {
    const t = addDraft.current.trim();
    if (!t || !front) {
      addRef.current?.blur();
      return;
    }
    repo.addStep(front.id, t);
    notifyChanged();
    addDraft.current = '';
    addRef.current?.clear();
  };
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const plan = (stepId: string, date: string) => {
    const step = steps.find((s) => s.id === stepId);
    const r = repo.planStep(stepId, date, today);
    if (!r || !step) return;
    const where = date === addDays(today, 1) ? "tomorrow's card" : date === today ? "today's card" : `the card of ${formatShortDay(date)}`;
    u.show(`${step.text} is on ${where}`, () => repo.unplanStep(r));
  };

  // ----- website keys: ↑ ↓ point, Space done, Enter put on a day…, ⌥↑ ⌥↓ move, N add, B back burner -----
  const [focusId, setFocusId] = useState<string | null>(null);
  const focus = focusId && steps.some((x) => x.id === focusId) ? focusId : null;
  const toggleStep = (id: string) => {
    const x = steps.find((y) => y.id === id);
    if (!x) return;
    repo.setStepDone(id, !x.done);
    notifyChanged();
  };
  useWebKeys((a) => {
    const ids = steps.map((x) => x.id);
    switch (a) {
      case 'up':
      case 'down':
        if (!front || twoFronts || !ids.length) return false;
        setFocusId(stepFocus(ids, focus, a === 'up' ? -1 : 1));
        return true;
      case 'add':
        if (!front || twoFronts) return false;
        setShelfOpen(false);
        setAdding(true);
        return true;
      case 'backBurner':
        if (!front || twoFronts) return false;
        setShelfOpen((o) => !o);
        return true;
      case 'clearFocus':
        if (shelfOpen) setShelfOpen(false);
        else if (focus) setFocusId(null);
        else return false;
        return true;
      case 'undo':
        if (!u.undo) return false;
        u.onUndo();
        return true;
    }
    if (!focus) return false;
    switch (a) {
      case 'toggle':
        toggleStep(focus);
        return true;
      case 'open':
        setTodoFor(focus);
        return true;
      case 'moveUp':
      case 'moveDown':
        repo.moveStep(focus, a === 'moveUp' ? -1 : 1);
        notifyChanged();
        return true;
    }
    return false;
  });

  const todoIndex = todoFor ? steps.findIndex((s) => s.id === todoFor) : -1;
  const todo = todoIndex >= 0 ? steps[todoIndex] : null;

  // ----- the open shelf floats over the path; with the keyboard it rises above it -----
  const areaRef = useRef<ComponentRef<typeof View>>(null);
  const { height: windowH } = useWindowDimensions();
  const [areaBox, setAreaBox] = useState({ y: 0, h: 0 });
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setKb(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const belowArea = Math.max(0, windowH - (areaBox.y + areaBox.h));
  const shelfLift = Math.max(0, kb - belowArea);

  const front0 = front;
  const backTitles = back.map((p) => ({ id: p.id, name: p.name }));

  // ----- what the page shows -----
  let body: ReactNode;
  if (twoFronts) {
    const selected = fronts.some((p) => p.id === twoPick) ? twoPick : fronts[0].id;
    body = (
      <View style={styles.twoWrap}>
        <View style={styles.emptyHead}>
          <OkidoImage mood="alert" size={104} decorative />
        </View>
        <View style={styles.twoCard}>
          <ChooseBody
            title={frontsTitle(fronts.length)}
            subtitle={BURNER_TEXT.twoFronts.subtext}
            options={fronts.map((p) => ({ id: p.id, name: p.name }))}
            selected={selected}
            onSelect={setTwoPick}
            confirmLabel={BURNER_TEXT.twoFronts.keep}
            onConfirm={() => {
              if (!selected) return;
              const snap = repo.bringForward(selected);
              const p = byId(selected);
              showUndo(`${p?.name ?? 'It'} stays on the front burner`, snap);
            }}
          />
        </View>
      </View>
    );
  } else if (!front0) {
    const texts = firstTime ? BURNER_TEXT.firstTime : laptop ? BURNER_TEXT.emptyBeside : BURNER_TEXT.empty;
    body = laptop ? (
      <View style={styles.emptyLaptop}>
        <OkidoLarge mood="calm" size={120} title={texts.title} subtext={texts.subtext} titleSize={30} />
      </View>
    ) : (
      <View>
        <View style={styles.empty}>
          <OkidoLarge mood="calm" size={104} title={texts.title} subtext={texts.subtext} titleSize={24} />
        </View>
        <View style={styles.choosePanel}>
          <ShelfPanel titles={backTitles} mode="choose" floating onPressTitle={start} onAdd={addTitle} web={shelfWeb} />
        </View>
      </View>
    );
  } else {
    const showFinished = finished && !adding;
    const done = finishedTexts(front0.name, steps.length);
    body = (
      <View style={shelfOpen && !laptop && styles.faded}>
        {backLine && backLine.id === front0.id ? (
          <View style={styles.backLine}>
            <OkidoLine mood="happy" text={backLine.text} />
          </View>
        ) : null}
        <View style={styles.titleBlock}>
          <Text style={[styles.title, laptop && styles.titleLaptop]} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            {front0.name}
          </Text>
          <View style={styles.subRow}>
            <Text style={styles.progress} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {progressLine(steps)}
            </Text>
            {showFinished ? null : (
              <Pressable
                onPress={() => setParkFor({ id: front0.id, thenId: null })}
                accessibilityRole="button"
                hitSlop={{ top: 12, bottom: 12, left: 8 }}
              >
                <Text style={styles.park} maxFontSizeMultiplier={1.4}>
                  {BURNER_TEXT.park}
                </Text>
              </Pressable>
            )}
          </View>
          {front0.by_when ? <Text style={styles.doneBy}>Done {byWhenLabel(front0.by_when, formatDayMonth)}</Text> : null}
        </View>
        <BurnerPath
          todos={steps.map((s) => ({
            id: s.id,
            text: s.text,
            done: s.done,
            isNext: s.id === next?.id,
            day: s.done ? null : pathDayLabel(s.planned_date, today),
          }))}
          finished={showFinished}
          reduced={reduced}
          hoverTools={wideWeb}
          focusedId={onWeb ? focus : null}
          onToday={(id) => plan(id, today)}
          onTomorrow={(id) => plan(id, addDays(today, 1))}
          onPress={(id) => {
            // With a keyboard (tablet, laptop) the clicked to-do is also the one the keys point at.
            if (wideWeb) setFocusId(id);
            setTodoFor(id);
          }}
          onToggle={toggleStep}
          onReorder={(ids) => {
            repo.reorderSteps(ids);
            notifyChanged();
          }}
          onAdd={() => setAdding(true)}
          addRow={
            adding ? (
              <View style={styles.addRow}>
                <View style={styles.addMarker}>
                  <View style={styles.addCircle}>
                    <Text style={styles.addPlus}>+</Text>
                  </View>
                </View>
                <TextInput
                  ref={addRef}
                  autoFocus
                  defaultValue=""
                  onChangeText={(t) => {
                    addDraft.current = t;
                  }}
                  onSubmitEditing={submitAdd}
                  onBlur={() => {
                    addDraft.current = '';
                    setAdding(false);
                  }}
                  placeholder="Add a to-do"
                  placeholderTextColor={colors.placeholder}
                  returnKeyType="done"
                  submitBehavior="submit"
                  // The website keeps the field open after Enter too (react-native-web reads blurOnSubmit).
                  {...WEB_KEEP_OPEN}
                  autoCapitalize="sentences"
                  selectionColor={colors.green}
                  cursorColor={colors.green}
                  accessibilityLabel="New to-do"
                  style={styles.addInput}
                />
              </View>
            ) : undefined
          }
          setScrollEnabled={setScrollEnabled}
        />
        {laptop && !showFinished ? <PathKeys /> : null}
        {showFinished ? (
          <View style={styles.finished}>
            <View style={styles.finishedRow}>
              <OkidoImage mood="happy" size={96} decorative />
              <View style={styles.finishedTexts}>
                <Text style={styles.finishedTitle} accessibilityRole="header">
                  {done.title}
                </Text>
                <Text style={styles.finishedSub}>{done.subtext}</Text>
              </View>
            </View>
            <PrimaryButton
              label={BURNER_TEXT.closeProject}
              onPress={() => {
                const before = repo.closeProject(front0.id);
                if (!before) return;
                notifyChanged();
                const snap: Snapshot = [{ id: front0.id, status: before }];
                if (back.length) later(() => setChooseNext({ closedName: front0.name, undo: snap }));
                else showUndo(`${front0.name} closed`, snap);
              }}
            />
            <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={styles.textButton}>
              <Text style={styles.textButtonLabel}>{BURNER_TEXT.addTodo}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  const showClosedShelf = !!front0 && !twoFronts && !(finished && !adding) && !shelfOpen;
  const swapping = byId(swapFor);
  const parking = byId(parkFor?.id);
  const renaming = byId(renameFor?.id);
  const deleting = byId(deleteFor);
  const nextTitles = chooseNextTitles(chooseNext?.closedName ?? null);

  const sheets = (
    <>
      <TodoSheet
        key={todo?.id ?? 'none'}
        visible={!!todo}
        projectName={front0?.name ?? ''}
        text={todo?.text ?? ''}
        done={!!todo?.done}
        isNext={!!todo && todo.id === next?.id}
        canMoveUp={todoIndex > 0}
        canMoveDown={todoIndex >= 0 && todoIndex < steps.length - 1}
        // Move up / Move down in the sheet where there is no drag: the phone browser and the tablet.
        showMove={onWeb && !laptop}
        onClose={() => setTodoFor(null)}
        onRename={(t) => {
          if (todo) repo.updateStepText(todo.id, t);
          notifyChanged();
        }}
        onToday={() => {
          if (!todo) return;
          setTodoFor(null);
          plan(todo.id, today);
        }}
        onTomorrow={() => {
          if (!todo) return;
          setTodoFor(null);
          plan(todo.id, addDays(today, 1));
        }}
        onPickDay={() => {
          if (!todo) return;
          const id = todo.id;
          setTodoFor(null);
          later(() => setPickFor(id));
        }}
        onMakeNext={() => {
          if (!todo) return;
          setTodoFor(null);
          repo.makeStepNext(todo.id);
          notifyChanged();
        }}
        onMove={(delta) => {
          if (!todo) return;
          repo.moveStep(todo.id, delta);
          notifyChanged();
        }}
        onDelete={() => {
          if (!todo) return;
          const before = todo;
          setTodoFor(null);
          repo.deleteStep(before.id);
          u.show(`${before.text} deleted`, () => repo.restoreStep(before));
        }}
      />

      <PickDaySheet
        visible={!!pickFor}
        today={today}
        onClose={() => setPickFor(null)}
        onPick={(day) => {
          const id = pickFor;
          setPickFor(null);
          if (id) plan(id, day);
        }}
      />

      <SwapSheet
        visible={!!swapping && !!front0}
        name={swapping?.name ?? ''}
        frontName={front0?.name ?? ''}
        onClose={() => setSwapFor(null)}
        onRename={() => {
          const id = swapFor;
          setSwapFor(null);
          if (id) later(() => setRenameFor({ id, withDate: false }));
        }}
        onSwap={() => {
          const id = swapFor;
          setSwapFor(null);
          if (!id) return;
          start(id);
        }}
        onFinishFirst={() => {
          const id = swapFor;
          setSwapFor(null);
          if (id && front0) later(() => setParkFor({ id: front0.id, thenId: id }));
        }}
        onDelete={() => {
          const id = swapFor;
          setSwapFor(null);
          if (id) later(() => setDeleteFor(id));
        }}
      />

      <ParkOrFinishSheet
        visible={!!parking}
        name={parking?.name ?? ''}
        thenName={byId(parkFor?.thenId)?.name ?? null}
        onClose={() => setParkFor(null)}
        onPark={() => {
          if (!parkFor || !parking) return;
          const { id, thenId } = parkFor;
          setParkFor(null);
          const snap = repo.parkProject(id);
          const then = thenId ? forward(thenId) : [];
          if (!thenId) setShelfOpen(false);
          notifyChanged();
          showUndo(`${parking.name} is on the back burner`, [...then, ...snap]);
        }}
        onFinished={() => {
          if (!parkFor || !parking) return;
          const { id, thenId } = parkFor;
          setParkFor(null);
          const before = repo.closeProject(id);
          if (!before) return;
          const snap: Snapshot = [{ id, status: before }];
          if (thenId) {
            const then = forward(thenId);
            showUndo(`${parking.name} closed`, [...then, ...snap]);
          } else if (back.length) {
            notifyChanged();
            later(() => setChooseNext({ closedName: parking.name, undo: snap }));
          } else {
            showUndo(`${parking.name} closed`, snap);
          }
        }}
        onRename={() => {
          const id = parkFor?.id;
          setParkFor(null);
          if (id) later(() => setRenameFor({ id, withDate: true }));
        }}
        onDelete={() => {
          const id = parkFor?.id;
          setParkFor(null);
          if (id) later(() => setDeleteFor(id));
        }}
      />

      <ChooseOneSheet
        key={chooseNext ? 'open' : 'closed'}
        visible={!!chooseNext}
        title={nextTitles.title}
        subtitle={nextTitles.subtitle}
        options={backTitles}
        confirmLabel={BURNER_TEXT.putFront}
        onConfirm={(id) => {
          const c = chooseNext;
          setChooseNext(null);
          const snap = forward(id);
          showUndo(`${byId(id)?.name ?? 'It'} is on the front burner`, [...snap, ...(c?.undo ?? [])]);
        }}
        onNotNow={() => {
          const c = chooseNext;
          setChooseNext(null);
          if (c) showUndo(`${c.closedName} closed`, c.undo);
        }}
      />

      <RenameSheet
        key={renameFor ? `rename-${renameFor.id}` : 'rename'}
        visible={!!renaming}
        name={renaming?.name ?? ''}
        byWhen={renaming?.by_when ?? null}
        withDate={!!renameFor?.withDate}
        today={today}
        onClose={() => setRenameFor(null)}
        onSave={(name, byWhen) => {
          if (renaming) repo.updateProject(renaming.id, name, byWhen);
          setRenameFor(null);
          notifyChanged();
        }}
      />

      <ConfirmDialog
        visible={!!deleting}
        title="Delete this project?"
        text={deleting ? deleteProjectText(deleting.name, deleting.stepCount) : ''}
        confirmLabel="Delete project"
        onConfirm={() => {
          if (deleting) repo.deleteProject(deleting.id);
          setDeleteFor(null);
          notifyChanged();
        }}
        onCancel={() => setDeleteFor(null)}
      />
    </>
  );

  if (laptop) {
    // The shelf's own column (300) beside the path (520); it never covers a to-do.
    let shelf: ReactNode = null;
    if (!front0 && !twoFronts) {
      shelf = <ShelfPanel titles={backTitles} mode="choose" floating onPressTitle={start} onAdd={addTitle} web={shelfWeb} />;
    } else if (shelfOpen && front0) {
      shelf = (
        <ShelfPanel
          titles={backTitles}
          mode="open"
          floating
          onPressTitle={onShelfTitle}
          onAdd={addTitle}
          onFold={() => setShelfOpen(false)}
          maxListHeight={Math.max(160, areaBox.h - 140)}
          web={shelfWeb}
        />
      );
    } else if (back.length || front0) {
      shelf = (
        <View>
          <ClosedShelf count={back.length} onOpen={() => setShelfOpen(true)} />
          <View style={styles.shelfHint}>
            <Text style={styles.hintText}>Click or press </Text>
            <Kbd k="B" />
            <Text style={styles.hintText}> to open.</Text>
          </View>
        </View>
      );
    }
    return (
      <View
        ref={areaRef}
        style={[styles.area, styles.laptopRow]}
        onLayout={() => areaRef.current?.measureInWindow((_x, y, _w, h) => setAreaBox({ y, h }))}
      >
        <ScrollView
          style={[styles.scroll, styles.scrollWide, styles.pathColumn]}
          contentContainerStyle={[styles.content, styles.contentWide, styles.contentLaptop]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
        <View style={styles.shelfColumn}>{shelf}</View>
        {sheets}
      </View>
    );
  }

  return (
    <View
      ref={areaRef}
      style={styles.area}
      onLayout={() => areaRef.current?.measureInWindow((_x, y, _w, h) => setAreaBox({ y, h }))}
    >
      <ScrollView
        style={[styles.scroll, wideWeb && styles.scrollWide]}
        contentContainerStyle={[styles.content, wideWeb && styles.contentWide]}
        scrollEnabled={scrollEnabled && !shelfOpen}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {body}
      </ScrollView>
      {showClosedShelf ? (
        <View style={styles.closedWrap}>
          <ClosedShelf count={back.length} onOpen={() => setShelfOpen(true)} />
        </View>
      ) : null}
      {shelfOpen && front0 ? (
        <>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setShelfOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={BURNER_TEXT.foldAway}
          />
          <View style={[styles.openShelf, wideWeb && styles.openShelfWide, { bottom: shelfLift }]}>
            <ShelfPanel
              titles={backTitles}
              mode="open"
              floating={wideWeb}
              onPressTitle={onShelfTitle}
              onAdd={addTitle}
              onFold={() => setShelfOpen(false)}
              maxListHeight={Math.max(160, areaBox.h - shelfLift - 96)}
              web={shelfWeb}
            />
          </View>
        </>
      ) : null}
      {sheets}
    </View>
  );
}

function Kbd({ k }: { k: string }) {
  return (
    <View style={styles.kbd}>
      <Text style={styles.kbdText}>{k}</Text>
    </View>
  );
}

/** Laptop: the keys of the path, under it (Web-Burners-Path laptop). */
function PathKeys() {
  const items: [string[], string][] = [
    [['↑', '↓'], 'point'],
    [['Space'], 'done'],
    [['Enter'], 'put on a day…'],
    [['⌥', '↑', '⌥', '↓'], 'move'],
    [['N'], 'add'],
    [['B'], 'back burner'],
  ];
  return (
    <View style={styles.keys} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {items.map(([keys, label]) => (
        <View key={label} style={styles.keyItem}>
          {keys.map((k, i) => (
            <Kbd key={`${k}${i}`} k={k} />
          ))}
          <Text style={styles.hintText}> {label}</Text>
        </View>
      ))}
    </View>
  );
}

/** react-native-web ignores submitBehavior; without this Enter would close the field. */
const WEB_KEEP_OPEN = Platform.OS === 'web' ? ({ blurOnSubmit: false } as object) : {};

const styles = StyleSheet.create({
  area: { flex: 1 },
  scroll: { flex: 1, marginHorizontal: -layout.padX },
  content: { paddingHorizontal: layout.padX, paddingTop: 22, paddingBottom: 24 },
  faded: { opacity: 0.45 },
  backLine: { marginTop: -12, marginBottom: 10 },
  titleBlock: { gap: 6, paddingHorizontal: 2, paddingBottom: 16 },
  title: { fontFamily: fonts.serif500, fontSize: 34, lineHeight: 38, color: colors.ink },
  titleLaptop: { fontSize: 40, lineHeight: 44 },
  subRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, minHeight: 24 },
  progress: { flex: 1, fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  park: { fontFamily: fonts.ui500, fontSize: 13, lineHeight: 20, color: PATH.action },
  doneBy: { fontFamily: fonts.ui400, fontSize: 13, color: colors.muted },
  addRow: { height: PATH.row, flexDirection: 'row', alignItems: 'center', gap: 16 },
  addMarker: { width: 32, alignItems: 'center' },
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
  addInput: { flex: 1, height: 44, fontFamily: fonts.ui400, fontSize: 16, color: colors.ink, padding: 0 },
  finished: { paddingTop: 10, gap: 4 },
  finishedRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingBottom: 14, marginLeft: -4 },
  finishedTexts: { flex: 1, gap: 4 },
  finishedTitle: { fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  finishedSub: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { fontFamily: fonts.ui500, fontSize: 15, color: PATH.action },
  empty: { paddingTop: 18, paddingBottom: 30 },
  emptyHead: { alignItems: 'center', paddingTop: 6, paddingBottom: 14 },
  choosePanel: { marginTop: 6 },
  twoWrap: { paddingTop: 6 },
  twoCard: { backgroundColor: colors.card, borderRadius: 12, padding: 20, gap: 12 },
  closedWrap: { paddingBottom: 12, paddingTop: 4 },
  openShelf: { position: 'absolute', left: -layout.padX, right: -layout.padX },
  // Tablet: the open shelf is a lifted card inside the column (Web-Burners-Path-Tablet).
  openShelfWide: { left: 0, right: 0, marginBottom: 12 },
  // Website with a mouse: room on the left for the hover grip (30 left of the row).
  scrollWide: { marginLeft: -44 },
  contentWide: { paddingLeft: 44 },
  laptopRow: { flexDirection: 'row', gap: 64 + 12 },
  // 44 on the left for the grip, 12 on the right for the tinted hover row; the path itself is 520.
  pathColumn: { flex: 1, maxWidth: 44 + 520 + 12, marginRight: -12 },
  contentLaptop: { paddingTop: 30, paddingRight: 12 },
  shelfColumn: { width: 300, paddingTop: 30 },
  emptyLaptop: { paddingTop: 30 },
  shelfHint: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 2 },
  hintText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  keys: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, paddingTop: 18 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  kbd: {
    minWidth: 20,
    height: 22,
    paddingHorizontal: 5,
    borderWidth: 1,
    borderColor: '#A39B8C',
    borderRadius: 4,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbdText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
});
