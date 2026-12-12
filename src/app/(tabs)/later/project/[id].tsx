import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, SecondaryButton, TextButton } from '@/components/Buttons';
import { Field } from '@/components/Field';
import { OkidoLarge, OkidoLine } from '@/components/Okido';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { STEP_BORDER, STEP_INK, StepList } from '@/components/StepList';
import { TopBar } from '@/components/TopBar';
import { UndoBar } from '@/components/UndoBar';
import { handOffUndo, useLaterUndo } from '@/components/useLaterUndo';
import { useReducedMotion } from '@/components/useReducedMotion';
import { notifyChanged, repo, useDataVersion, useTodayKey } from '@/data';
import { addDays, formatShortDay } from '@/lib/dates';
import { canAddStep, firstOpenStep, linesFreeText, pickDayOptions } from '@/lib/later';
import { allStepsDone, OKIDO_LATER, projectDoneTitle, projectStandsStill } from '@/lib/okidoLater';
import { clickWords } from '@/lib/webWords';
import { colors, fonts, layout, type } from '@/theme';

/** A project card (App-Project-Card) with its step sheet (App-Project-Step). */
export default function ProjectCardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProjectCard id={id} onClose={() => router.back()} />;
}

/** Website on a laptop: the card beside the project list, closed with Close or Esc (design DProject). */
function Beside({ children }: { children: ReactNode }) {
  return <View style={styles.beside}>{children}</View>;
}

function CloseBar({ onClose }: { onClose: () => void }) {
  return (
    <View style={styles.closeBar}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close project" style={styles.besideClose}>
        <Text style={styles.closeText}>Close</Text>
        <View style={styles.kbd}>
          <Text style={styles.kbdText}>Esc</Text>
        </View>
      </Pressable>
    </View>
  );
}

export function ProjectCard({ id, onClose, beside = false }: { id?: string; onClose: () => void; beside?: boolean }) {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const u = useLaterUndo(today);

  const { project, steps, activity } = useMemo(() => {
    void version;
    return {
      project: id ? repo.getProject(id) : null,
      steps: id ? repo.projectSteps(id) : [],
      activity: id ? repo.projectActivity(id) : null,
    };
  }, [id, version]);
  const next = firstOpenStep(steps);
  // Okido 13: open steps and none ticked in three weeks (a parked card is left alone).
  const standsStill = !!activity && project?.status === 'active' && projectStandsStill(activity, today);

  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [stepFor, setStepFor] = useState<string | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // "+ Add a step": a field in place of the line; done adds and stays open, empty done closes.
  const [adding, setAdding] = useState(false);
  const addRef = useRef<ComponentRef<typeof TextInput>>(null);
  const addDraft = useRef('');

  const Outer = beside ? Beside : Screen;
  const head = beside ? (
    <CloseBar onClose={onClose} />
  ) : (
    <TopBar back={{ label: 'Projects', chevron: false, onPress: onClose }} />
  );

  if (!project) {
    return <Outer>{head}</Outer>;
  }

  // Okido 8: every step ticked. Close hides the project (kept in the data); Add a step goes on.
  const finished = allStepsDone(steps);
  const closeProject = () => {
    const before = repo.closeProject(project.id);
    if (!before) return;
    const name = project.name;
    const pid = project.id;
    onClose();
    handOffUndo(`${name} closed`, () => repo.reopenProject(pid, before));
  };

  const plan = (stepId: string, date: string) => {
    const step = steps.find((s) => s.id === stepId);
    const r = repo.planStep(stepId, date, today);
    if (!r || !step) return;
    const where = date === addDays(today, 1) ? "tomorrow's card" : date === today ? "today's card" : `the card of ${formatShortDay(date)}`;
    u.show(`${step.text} is on ${where}`, () => repo.unplanStep(r));
  };

  const submitAdd = () => {
    const t = addDraft.current.trim();
    if (!t) {
      addRef.current?.blur();
      return;
    }
    repo.addStep(project.id, t);
    notifyChanged();
    addDraft.current = '';
    addRef.current?.clear();
    setTimeout(() => {
      if (!addDraft.current) addRef.current?.clear();
    }, 0);
    if (!canAddStep(steps.length + 1)) addRef.current?.blur();
  };

  const stepIndex = stepFor ? steps.findIndex((s) => s.id === stepFor) : -1;
  const sheetStep = stepIndex >= 0 ? steps[stepIndex] : null;

  return (
    <Outer>
      {head}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        scrollEnabled={scrollEnabled}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {standsStill ? (
          <View style={styles.okidoLine}>
            <OkidoLine mood="fedup" text={OKIDO_LATER.standingStill} />
          </View>
        ) : null}
        {finished ? (
          <View style={styles.done}>
            <OkidoLarge
              mood="happy"
              size={116}
              layout="row"
              titleSize={22}
              title={projectDoneTitle(steps.length)}
              subtext={OKIDO_LATER.projectDone.subtext}
            >
              <View style={styles.doneButtons}>
                <PrimaryButton label={OKIDO_LATER.projectDone.close} onPress={closeProject} style={styles.doneButton} />
                {canAddStep(steps.length) ? (
                  <SecondaryButton
                    label={OKIDO_LATER.projectDone.addStep}
                    onPress={() => setAdding(true)}
                    style={styles.doneButton}
                  />
                ) : null}
              </View>
            </OkidoLarge>
          </View>
        ) : null}
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={[type.cardLabel, styles.name]} accessibilityRole="header">
              {project.name}
            </Text>
            {project.by_when ? <Text style={styles.byWhen}>by {project.by_when}</Text> : null}
          </View>
          <StepList
            steps={steps.map((s) => ({
              id: s.id,
              text: s.text,
              done: s.done,
              isNext: s.id === next?.id,
              planned: !s.done && s.planned_date && s.planned_date >= today ? formatShortDay(s.planned_date) : null,
            }))}
            reduced={reduced}
            onPress={(sid) => setStepFor(sid)}
            onToggle={(sid) => {
              const s = steps.find((x) => x.id === sid);
              if (!s) return;
              repo.setStepDone(sid, !s.done);
              notifyChanged();
            }}
            onReorder={(ids) => {
              repo.reorderSteps(ids);
              notifyChanged();
            }}
            setScrollEnabled={setScrollEnabled}
          />
          {canAddStep(steps.length) ? (
            <Pressable
              onPress={() => setAdding(true)}
              accessibilityRole="button"
              accessibilityLabel="Add a step"
              style={styles.addRow}
            >
              <Text style={styles.plus}>+</Text>
              {adding ? (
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
                  placeholder="Add a step"
                  placeholderTextColor={STEP_INK}
                  returnKeyType="done"
                  submitBehavior="submit"
                  autoCapitalize="sentences"
                  selectionColor={colors.green}
                  cursorColor={colors.green}
                  accessibilityLabel="New step"
                  style={styles.addInput}
                />
              ) : (
                <Text style={styles.addText}>Add a step</Text>
              )}
            </Pressable>
          ) : null}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{clickWords(linesFreeText(steps.length), Platform.OS === 'web')}</Text>
          </View>
        </View>

        {next ? (
          <View style={styles.buttons}>
            <PrimaryButton
              label="Next step to tomorrow"
              onPress={() => plan(next.id, addDays(today, 1))}
              style={styles.primary}
            />
            <SecondaryButton label="Pick a day" onPress={() => setPickFor(next.id)} style={styles.secondary} />
          </View>
        ) : null}

        <View style={styles.links}>
          <Pressable onPress={() => setRenaming(true)} accessibilityRole="button" style={styles.linkHit}>
            <Text style={styles.link}>Rename or change the date</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (project.status === 'active') {
                repo.setProjectStatus(project.id, 'parked');
                setNotice(null);
              } else if (!repo.setProjectStatus(project.id, 'active')) {
                setNotice('Three cards are already active. Park one of them first.');
              } else setNotice(null);
              notifyChanged();
            }}
            accessibilityRole="button"
            style={styles.linkHit}
          >
            <Text style={styles.link}>{project.status === 'active' ? 'Park this card' : 'Make this card active'}</Text>
          </Pressable>
        </View>
        {project.status === 'parked' || notice ? (
          <Text style={styles.notice}>{notice ?? 'This card is parked.'}</Text>
        ) : null}
      </ScrollView>

      {u.undo ? (
        <View style={styles.undo}>
          <UndoBar key={u.undo.key} message={u.undo.message} onUndo={u.onUndo} onTimeout={u.clear} />
        </View>
      ) : null}

      <StepSheet
        key={sheetStep?.id ?? 'none'}
        visible={!!sheetStep}
        projectName={project.name}
        title={sheetStep ? `Step ${stepIndex + 1} of ${steps.length}` : ''}
        text={sheetStep?.text ?? ''}
        canPlan={!!sheetStep && sheetStep.id === next?.id}
        onClose={() => setStepFor(null)}
        onSave={(text) => {
          if (sheetStep) repo.updateStepText(sheetStep.id, text);
          setStepFor(null);
          notifyChanged();
        }}
        onTomorrow={() => {
          if (!sheetStep) return;
          setStepFor(null);
          plan(sheetStep.id, addDays(today, 1));
        }}
        onPickDay={() => {
          if (!sheetStep) return;
          const sid = sheetStep.id;
          setStepFor(null);
          setTimeout(() => setPickFor(sid), 300);
        }}
        onDelete={() => {
          if (!sheetStep) return;
          const before = sheetStep;
          setStepFor(null);
          repo.deleteStep(before.id);
          u.show(`${before.text} deleted`, () => repo.restoreStep(before));
        }}
      />

      <Sheet visible={!!pickFor} onClose={() => setPickFor(null)} accessibilityLabel="Pick a day" style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text style={type.title} accessibilityRole="header">
            Pick a day
          </Text>
          <Pressable onPress={() => setPickFor(null)} accessibilityRole="button" style={styles.closeHit}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        <View style={styles.chips}>
          {pickDayOptions(today).map((o) => (
            <Pressable
              key={o.key}
              onPress={() => {
                const sid = pickFor;
                setPickFor(null);
                if (sid) plan(sid, o.key);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.chip, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.chipText}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>

      <RenameSheet
        key={renaming ? 'open' : 'closed'}
        visible={renaming}
        name={project.name}
        byWhen={project.by_when ?? ''}
        onClose={() => setRenaming(false)}
        onSave={(name, byWhen) => {
          repo.updateProject(project.id, name, byWhen);
          setRenaming(false);
          notifyChanged();
        }}
      />
    </Outer>
  );
}

function StepSheet({
  visible,
  projectName,
  title,
  text,
  canPlan,
  onClose,
  onSave,
  onTomorrow,
  onPickDay,
  onDelete,
}: {
  visible: boolean;
  projectName: string;
  title: string;
  text: string;
  canPlan: boolean;
  onClose: () => void;
  onSave: (text: string) => void;
  onTomorrow: () => void;
  onPickDay: () => void;
  onDelete: () => void;
}) {
  const draft = useRef(text);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel={title}
      style={styles.sheet}
      above={<Text style={styles.above}>{projectName}</Text>}
    >
      <View style={styles.sheetHead}>
        <Text style={type.title} accessibilityRole="header">
          {title}
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.closeHit}>
          <Text style={styles.close}>Close</Text>
        </Pressable>
      </View>
      <Field
        label="Step"
        defaultValue={text}
        onChangeText={(t) => {
          draft.current = t;
        }}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
      />
      {canPlan ? (
        <View style={styles.planRow}>
          <SecondaryButton label="To tomorrow's card" onPress={onTomorrow} style={styles.planBtn} />
          <SecondaryButton label="Pick a day" onPress={onPickDay} style={styles.planBtn} />
        </View>
      ) : null}
      <PrimaryButton label="Save step" onPress={() => onSave(draft.current)} />
      <TextButton label="Delete this step" onPress={onDelete} />
    </Sheet>
  );
}

function RenameSheet({
  visible,
  name,
  byWhen,
  onClose,
  onSave,
}: {
  visible: boolean;
  name: string;
  byWhen: string;
  onClose: () => void;
  onSave: (name: string, byWhen: string) => void;
}) {
  const nameRef = useRef(name);
  const byRef = useRef(byWhen);
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="Rename or change the date" style={styles.sheet}>
      <View style={styles.sheetHead}>
        <Text style={type.title} accessibilityRole="header">
          Project card
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.closeHit}>
          <Text style={styles.close}>Close</Text>
        </Pressable>
      </View>
      <Field label="What is it?" defaultValue={name} onChangeText={(t) => (nameRef.current = t)} returnKeyType="done" />
      <Field
        label="Done by (optional)"
        defaultValue={byWhen}
        onChangeText={(t) => (byRef.current = t)}
        returnKeyType="done"
      />
      <PrimaryButton label="Save" onPress={() => onSave(nameRef.current, byRef.current)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  beside: { flex: 1 },
  closeBar: { minHeight: layout.topBar, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  besideClose: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', gap: 8 },
  closeText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  kbd: { borderWidth: 1, borderColor: colors.fieldBorder, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  kbdText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  scroll: { flex: 1, marginHorizontal: -layout.padX },
  content: { paddingHorizontal: layout.padX, paddingTop: 12, paddingBottom: 96, gap: 12 },
  // OkidoLine brings its own 12 above; the content gap already gives the room.
  okidoLine: { marginTop: -12 },
  done: { marginBottom: 4 },
  doneButtons: { flexDirection: 'row', gap: 8, marginTop: 8, alignSelf: 'stretch' },
  doneButton: { flex: 1, paddingHorizontal: 8 },
  card: {
    backgroundColor: colors.project,
    borderRadius: layout.cardRadius,
    paddingTop: 16,
    paddingBottom: 8,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  name: { flex: 1, lineHeight: 15 },
  byWhen: { fontFamily: fonts.ui400, fontSize: 12, color: STEP_INK },
  addRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: STEP_BORDER,
  },
  plus: { width: 12, textAlign: 'center', fontFamily: fonts.ui400, fontSize: 16, color: STEP_INK },
  addText: { fontFamily: fonts.ui400, fontSize: 15, color: STEP_INK },
  addInput: { flex: 1, minHeight: 48, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, padding: 0 },
  footer: {
    minHeight: 32,
    justifyContent: 'center',
    marginHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: STEP_BORDER,
  },
  footerText: { fontFamily: fonts.ui400, fontSize: 13, color: '#4E5A4F' },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 2 },
  primary: { flex: 3, paddingHorizontal: 8 },
  secondary: { flex: 2, paddingHorizontal: 8 },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  linkHit: { minHeight: layout.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink, textDecorationLine: 'underline' },
  notice: { fontFamily: fonts.ui400, fontSize: 13, lineHeight: 18, color: colors.mutedStrong },
  undo: { position: 'absolute', left: layout.padX, right: layout.padX, bottom: 12 },
  sheet: { paddingTop: 22, gap: 14 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeHit: { minHeight: layout.touch, justifyContent: 'center', paddingLeft: 12 },
  close: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  above: { fontFamily: fonts.ui400, fontSize: 14, color: '#FFFFFF', paddingHorizontal: 20, paddingBottom: 14 },
  planRow: { flexDirection: 'row', gap: 6 },
  planBtn: { flex: 1, minHeight: 44, paddingHorizontal: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 44,
    minWidth: 76,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
});
