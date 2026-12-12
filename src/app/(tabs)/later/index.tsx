import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SecondaryButton } from '@/components/Buttons';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LaterTaskCard } from '@/components/LaterTaskCard';
import { LaterAddField } from '@/components/LaterAddField';
import { LaterRow } from '@/components/LaterRow';
import { OkidoImage, OkidoLarge, OkidoLine } from '@/components/Okido';
import { DELETE, DELETE_WIDE, LATER_BORDER, TO_NEXT, TO_PROJECT, TO_SOMEDAY, TO_TODAY } from '@/components/LaterParts';
import { Screen } from '@/components/Screen';
import { Segments } from '@/components/Segments';
import { Sheet } from '@/components/Sheet';
import { RepeatDeleteDialog, type RepeatDeleteAsk } from '@/components/RepeatDeleteDialog';
import { TaskSheet } from '@/components/TaskSheet';
import { TopBar } from '@/components/TopBar';
import { UndoBar } from '@/components/UndoBar';
import { useLaterUndo } from '@/components/useLaterUndo';
import { useWebKeys } from '@/components/useWebKeys';
import { useWebLayout } from '@/components/useWebLayout';
import { ProjectCard } from './project/[id]';
import { useReducedMotion } from '@/components/useReducedMotion';
import { notifyChanged, repo, useDataVersion, useTodayKey } from '@/data';
import { bundleLabel, deleteProjectText, fromLabel, laterPlaceText, rowNote } from '@/lib/later';
import { OKIDO_LATER, oldestParked, parkedLine, reviewClearedNow } from '@/lib/okidoLater';
import { splitNext } from '@/lib/rules';
import { colors, fonts, layout, LATER_SPACING } from '@/theme';

const LISTS = ['Next', 'Someday', 'Projects'] as const;
type List = (typeof LISTS)[number];

/** Later: Next, Someday and Projects (App-Later-Next, App-Later-Someday). */
export default function Later() {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  // `list` picks the tab; `at` changes on every request from Today ("Show", "Open Next"), so the
  // same list asked for again still switches to it.
  const params = useLocalSearchParams<{ list?: string; at?: string }>();
  const [list, setList] = useState<List>(
    LISTS.includes(params.list as List) ? (params.list as List) : 'Next',
  );
  const u = useLaterUndo(today, true);
  const clearUndo = u.clear;
  // Switch tab when Today asks again (React's "adjust state while rendering" pattern).
  const request = `${params.list ?? ''}|${params.at ?? ''}`;
  const [seenRequest, setSeenRequest] = useState(request);
  if (request !== seenRequest) {
    setSeenRequest(request);
    if (LISTS.includes(params.list as List)) setList(params.list as List);
  }
  useEffect(() => {
    if (LISTS.includes(params.list as List)) clearUndo();
  }, [params.list, params.at, clearUndo]);

  const data = useMemo(() => {
    void version;
    return {
      next: splitNext(repo.listTasks('next'), today),
      someday: repo.listTasks('someday'),
      projects: repo.listProjects(),
    };
  }, [version, today]);

  // ----- task sheet (Later version) -----
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const sheetTask = sheetFor ? repo.getTask(sheetFor) : null;
  const sheetRepeat = sheetTask?.repeat_rule_id ? repo.repeatInfo(sheetTask.id) : null;
  const [askDelete, setAskDelete] = useState<RepeatDeleteAsk | null>(null);
  const rhythms = useMemo(() => {
    void version;
    return repo.ruleRhythms();
  }, [version]);
  const sheetList = sheetTask?.list === 'someday' ? 'someday' : 'next';
  const closeSheet = () => setSheetFor(null);

  // ----- Someday → Project, delete project -----
  const [pickProjectFor, setPickProjectFor] = useState<string | null>(null);
  const [deleteFor, setDeleteFor] = useState<string | null>(null);
  const deleting = deleteFor ? data.projects.find((p) => p.id === deleteFor) : undefined;

  const onTaskAction = (id: string, key: string) => {
    if (key === 'delete') u.remove(id);
    else if (key === 'project') setPickProjectFor(id);
    else if (key === 'today' || key === 'next' || key === 'someday') u.move(id, key);
  };

  // ----- laptop: a project opens beside the list (design DProject) -----
  const beside = useWebLayout() === 'laptop';
  const [openProject, setOpenProject] = useState<string | null>(null);
  const shownProject = beside && list === 'Projects' && openProject && data.projects.some((p) => p.id === openProject) ? openProject : null;
  useWebKeys((a) => {
    if (a !== 'clearFocus' || !shownProject) return false;
    setOpenProject(null);
    return true;
  });

  const emptyNext = data.next.main.length === 0 && data.next.bundle.length === 0;

  // ----- Okido -----
  // 14: the task parked in Someday the longest, from six months on.
  const parked = useMemo(() => oldestParked(data.someday, today), [data.someday, today]);
  // A6: "Add to Someday" opens the Someday add field (reset when the list changes).
  const [openSomedayAdd, setOpenSomedayAdd] = useState(0);
  // 7: the Review row was just cleared; shown in its place until the user leaves Later.
  const navigation = useNavigation();
  const [reviewCleared, setReviewCleared] = useState(false);
  const prevBundle = useRef(data.next.bundle.length);
  useEffect(() => {
    const count = data.next.bundle.length;
    const laterOpen = navigation.getParent()?.isFocused() ?? navigation.isFocused();
    setReviewCleared((was) => reviewClearedNow(laterOpen ? prevBundle.current : 0, count, was));
    prevBundle.current = count;
  }, [data.next.bundle.length, navigation]);
  useEffect(() => {
    // The Later tab losing focus is leaving the screen (opening the review list is not).
    const tab = navigation.getParent() ?? navigation;
    return tab.addListener('blur', () => setReviewCleared(false));
  }, [navigation]);

  return (
    <Screen
      asideWide
      aside={
        shownProject ? <ProjectCard key={shownProject} id={shownProject} beside onClose={() => setOpenProject(null)} /> : undefined
      }
    >
      <View style={styles.head}>
        <TopBar title="Later" />
        <Segments
          options={LISTS}
          value={list}
          onChange={(l) => {
            u.clear();
            setOpenSomedayAdd(0);
            setList(l);
          }}
          accessibilityLabel="Lists"
          gap={LATER_SPACING.tabGap}
        />
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.addWrap}>
          {list === 'Projects' ? (
            <LaterAddField key="Projects" label="Add a project" background={colors.project} onPress={() => router.push('/project-new')} />
          ) : (
            <LaterAddField
              key={list}
              label="Add a task"
              background={list === 'Next' ? colors.next : colors.someday}
              openSignal={list === 'Someday' ? openSomedayAdd : 0}
              onAdd={(text) => {
                repo.addListTask(list === 'Next' ? 'next' : 'someday', text);
                notifyChanged();
              }}
            />
          )}
        </View>
        {list === 'Next' ? (
          <>
            {data.next.bundle.length ? (
              <Pressable
                onPress={() => router.push('/later/review')}
                accessibilityRole="button"
                accessibilityLabel={`${bundleLabel(data.next.bundle.length)}. Review`}
                style={({ pressed }) => [styles.bundle, pressed && { opacity: 0.7 }]}
              >
                <View style={styles.bundleIcon}>
                  <OkidoImage mood="fedup" size={24} decorative />
                </View>
                <Text style={styles.bundleText}>{bundleLabel(data.next.bundle.length)}</Text>
                <View style={styles.bundleRight}>
                  <Text style={styles.bundleReview}>Review</Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </Pressable>
            ) : reviewCleared && !emptyNext ? (
              <View style={styles.okidoLine}>
                <OkidoLine mood="happy" text={OKIDO_LATER.reviewCleared} />
              </View>
            ) : null}
            <LaterTaskCard
              rows={data.next.main.map((t) => ({ id: t.id, text: t.text, note: rowNote(fromLabel(t.came_from_date), t.repeat_rule_id ? rhythms.get(t.repeat_rule_id) : null, t.source) }))}
              background={colors.next}
              borderColor={LATER_BORDER.next}
              rightActions={[TO_TODAY]}
              leftActions={[TO_SOMEDAY, DELETE]}
              fullRight="today"
              fullLeft="delete"
              onAction={onTaskAction}
              onPress={setSheetFor}
              onToggle={u.done}
              reduced={reduced}
            />
            {emptyNext ? (
              <View style={styles.large}>
                <OkidoLarge mood="happy" size={136} title={OKIDO_LATER.nextEmpty.title} subtext={OKIDO_LATER.nextEmpty.subtext} />
              </View>
            ) : null}
          </>
        ) : list === 'Someday' ? (
          <>
            {parked?.someday_since ? (
              <View style={styles.okidoLine}>
                <OkidoLine
                  mood="fedup"
                  text={parkedLine(parked.text, parked.someday_since)}
                  action={{ label: OKIDO_LATER.pickUp, onPress: () => u.move(parked.id, 'next') }}
                />
              </View>
            ) : null}
            <LaterTaskCard
              rows={data.someday.map((t) => ({ id: t.id, text: t.text, note: rowNote(null, t.repeat_rule_id ? rhythms.get(t.repeat_rule_id) : null, t.source) }))}
              background={colors.someday}
              borderColor={LATER_BORDER.someday}
              rightActions={data.projects.length ? [TO_NEXT, TO_PROJECT] : [TO_NEXT]}
              leftActions={[DELETE_WIDE]}
              fullRight="next"
              fullLeft="delete"
              onAction={onTaskAction}
              onPress={setSheetFor}
              onToggle={u.done}
              reduced={reduced}
            />
            {data.someday.length === 0 ? (
              <View style={styles.large}>
                <OkidoLarge
                  mood="calm"
                  size={136}
                  title={OKIDO_LATER.somedayEmpty.title}
                  subtext={OKIDO_LATER.somedayEmpty.subtext}
                >
                  <SecondaryButton
                    label={OKIDO_LATER.somedayEmpty.action}
                    onPress={() => setOpenSomedayAdd((n) => n + 1)}
                    style={styles.largeButton}
                  />
                </OkidoLarge>
              </View>
            ) : null}
          </>
        ) : (
          <ProjectList
            projects={data.projects}
            reduced={reduced}
            onDelete={setDeleteFor}
            openProject={beside ? openProject : null}
            onOpen={(id) => {
              if (beside) setOpenProject(id);
              else router.push({ pathname: '/later/project/[id]', params: { id } });
            }}
          />
        )}
      </ScrollView>

      {u.undo ? (
        <View style={styles.undo}>
          <UndoBar key={u.undo.key} message={u.undo.message} onUndo={u.onUndo} onTimeout={u.clear} />
        </View>
      ) : null}

      <TaskSheet
        visible={!!sheetTask}
        kind="later"
        name={sheetTask?.text ?? ''}
        subtitle={sheetTask ? laterPlaceText(sheetList, sheetTask.came_from_date) : null}
        primaryLabel="To today"
        onPrimary={() => {
          if (!sheetTask) return;
          closeSheet();
          u.move(sheetTask.id, 'today');
        }}
        onClose={closeSheet}
        onRename={(text) => {
          if (sheetTask) repo.renameTask(sheetTask.id, text, today);
          notifyChanged();
        }}
        repeatText={sheetRepeat?.sentence ?? 'Never'}
        repeatDay={today}
        repeatRule={sheetRepeat?.rule ?? null}
        onRepeatDone={(rule) => {
          if (!sheetTask) return;
          repo.setTaskRepeat(sheetTask.id, rule, today);
          notifyChanged();
        }}
        moveTargets={sheetList === 'next' ? [{ key: 'someday', label: 'Someday' }] : [{ key: 'next', label: 'Next' }]}
        onMove={(target) => {
          if (!sheetTask) return;
          closeSheet();
          u.move(sheetTask.id, target);
        }}
        onDelete={() => {
          if (!sheetTask) return;
          closeSheet();
          if (sheetRepeat) {
            const ask = { id: sheetTask.id, name: sheetTask.text, sentence: sheetRepeat.sentence };
            // Open the question once the sheet has gone (one modal at a time).
            setTimeout(() => setAskDelete(ask), 320);
            return;
          }
          u.remove(sheetTask.id);
        }}
      />
      <RepeatDeleteDialog ask={askDelete} today={today} onClose={() => setAskDelete(null)} />

      <Sheet
        visible={!!pickProjectFor}
        onClose={() => setPickProjectFor(null)}
        accessibilityLabel="Which project?"
        style={styles.pickSheet}
      >
        <Text style={styles.pickTitle} accessibilityRole="header">
          Which project?
        </Text>
        <View>
          {data.projects.map((p) => {
            const full = p.stepCount >= 10;
            return (
              <Pressable
                key={p.id}
                disabled={full}
                onPress={() => {
                  const id = pickProjectFor;
                  setPickProjectFor(null);
                  if (id) u.toProject(id, p.id, p.name);
                }}
                accessibilityRole="button"
                accessibilityState={{ disabled: full }}
                style={({ pressed }) => [styles.pickRow, pressed && { opacity: 0.6 }]}
              >
                <Text style={[styles.pickName, full && { color: colors.muted }]} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.pickNote}>{full ? 'full' : `${10 - p.stepCount} free`}</Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>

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
    </Screen>
  );
}

function ProjectList({
  projects,
  reduced,
  onDelete,
  onOpen,
  openProject,
}: {
  projects: repo.Project[];
  reduced: boolean;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
  /** Laptop: the project shown beside the list (its row is tinted). */
  openProject?: string | null;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (projects.length === 0) return null;
  return (
    <View style={styles.projectShadow}>
      <View style={styles.projectClip}>
        {projects.map((p, i) => (
          <LaterRow
            key={p.id}
            id={p.id}
            text={p.name}
            note={p.status === 'parked' ? 'parked' : null}
            variant="project"
            background={colors.project}
            borderColor={LATER_BORDER.project}
            first={i === 0}
            leftActions={[DELETE_WIDE]}
            fullLeft="delete"
            onAction={(id) => onDelete(id)}
            onPress={onOpen}
            selected={p.id === openProject}
            openId={openId}
            setOpenId={setOpenId}
            reduced={reduced}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The title bar has 16 of its own room under the word "Later" (44-high bar, 24-point title).
  head: { gap: LATER_SPACING.titleToTabs - 16 },
  scroll: { flex: 1, marginHorizontal: -layout.padX },
  content: { paddingHorizontal: layout.padX, paddingTop: LATER_SPACING.tabsToAdd, paddingBottom: 96, gap: 14 },
  // The gap below the field replaces the list gap (14) once: 32 to the list or empty state.
  addWrap: { marginBottom: LATER_SPACING.addToContent - 14 },
  bundle: {
    minHeight: layout.row,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: layout.radius,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bundleIcon: { marginLeft: -4, marginRight: 6 },
  // OkidoLine brings its own 12 above; the list gap (14) already gives the room.
  okidoLine: { marginTop: -12 },
  large: { paddingTop: 24, paddingHorizontal: 12 },
  largeButton: { marginTop: 18, paddingHorizontal: 22, alignSelf: 'center' },
  bundleText: { flex: 1, fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  bundleRight: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  bundleReview: { fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.ink },
  undo: { position: 'absolute', left: layout.padX, right: layout.padX, bottom: 12 },
  projectShadow: {
    borderRadius: layout.cardRadius,
    backgroundColor: colors.project,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  projectClip: { borderRadius: layout.cardRadius, overflow: 'hidden' },
  pickSheet: { paddingTop: 22, gap: 8 },
  pickTitle: { fontFamily: fonts.serif500, fontSize: 24, color: colors.ink },
  pickRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pickName: { flex: 1, fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  pickNote: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
});
