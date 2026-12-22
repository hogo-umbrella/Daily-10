// Sheets of Later › Projects (design App-Burners-Path): a to-do (7a), swap or finish first (5),
// park or finish, choose your next front burner (8b), pick a day, rename.
import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BURNER_TEXT, chooseNextSubtitle, swapNote } from '@/lib/burners';
import { pickDayOptions } from '@/lib/later';
import { colors, fonts, layout, type } from '@/theme';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { DateField } from './DateField';
import { Field } from './Field';
import { OkidoImage } from './Okido';
import { Sheet } from './Sheet';

const ROW_INK = colors.ink;

/** A row that opens another step or acts: 48 high, hairline on top, sign on the right. */
function SheetRow({ label, sign = '›', onPress, hint }: { label: string; sign?: string; onPress: () => void; hint?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.rowText}>{label}</Text>
      <Text style={styles.rowSign}>{sign}</Text>
    </Pressable>
  );
}

function DangerButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.danger, pressed && { opacity: 0.6 }]}>
      <Text style={styles.dangerText}>{label}</Text>
    </Pressable>
  );
}

function PlainButton({ label, onPress, color = ROW_INK }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.danger, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.plainText, { color }]}>{label}</Text>
    </Pressable>
  );
}

// ---------- a project's name, changed in place ----------

/**
 * Tap the name (or "Rename…") to type a new one. Done, Enter, leaving the field, another row or
 * closing the sheet all save; an empty name keeps the old one.
 */
function useNameEdit(name: string, onRename: (name: string) => void) {
  const [editing, setEditing] = useState(false);
  // The typed text; null = nothing to save (so closing and leaving the field never save twice).
  const draft = useRef<string | null>(null);
  const commit = () => {
    const v = draft.current?.trim();
    draft.current = null;
    setEditing(false);
    if (v && v !== name) onRename(v);
  };
  const head = (
    <View style={styles.head}>
      {editing ? (
        <TextInput
          defaultValue={name}
          onChangeText={(t) => {
            draft.current = t;
          }}
          autoFocus
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          onSubmitEditing={commit}
          onBlur={commit}
          autoCapitalize="sentences"
          selectionColor={colors.green}
          cursorColor={colors.green}
          accessibilityLabel="Project name"
          style={[type.title, styles.headTitle, styles.nameInput]}
        />
      ) : (
        <>
          <Text style={[type.title, styles.headTitle]} accessibilityRole="header" numberOfLines={2} onPress={() => setEditing(true)}>
            {name}
          </Text>
          <Pressable
            onPress={() => setEditing(true)}
            accessibilityRole="button"
            accessibilityLabel={`Rename ${name}`}
            style={styles.headAction}
          >
            <Text style={styles.headActionText}>Rename…</Text>
          </Pressable>
        </>
      )}
    </View>
  );
  return { head, commit };
}

// ---------- a to-do (7a) ----------

type TodoSheetProps = {
  visible: boolean;
  projectName: string;
  text: string;
  done: boolean;
  isNext: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** Move up / Move down buttons (website without a drag: phone width and tablet). */
  showMove?: boolean;
  onClose: () => void;
  onRename: (text: string) => void;
  onToday: () => void;
  onTomorrow: () => void;
  onPickDay: () => void;
  onMakeNext: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
};

/** Tap a to-do: its text, Put on today / Tomorrow, Pick a day…, Make it next, Delete this to-do. */
export function TodoSheet(p: TodoSheetProps) {
  const draft = useRef(p.text);
  const save = () => {
    if (draft.current.trim() && draft.current.trim() !== p.text) p.onRename(draft.current);
  };
  const close = () => {
    save();
    p.onClose();
  };
  const run = (fn: () => void) => {
    save();
    fn();
  };
  // The phone browser has no hold-and-drag: Move up / Move down here (Web-Burners-Path, phone width).
  const web = Platform.OS === 'web' && p.showMove !== false;
  return (
    <Sheet visible={p.visible} onClose={close} accessibilityLabel={`To-do in ${p.projectName}`} style={styles.sheet}>
      <Field
        label={`To-do in ${p.projectName}`}
        defaultValue={p.text}
        onChangeText={(t) => {
          draft.current = t;
        }}
        onSubmitEditing={save}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
      />
      {!p.done ? (
        <View style={styles.pair}>
          <PrimaryButton label="Put on today" onPress={() => run(p.onToday)} style={styles.half} />
          <SecondaryButton label="Tomorrow" onPress={() => run(p.onTomorrow)} style={styles.half} />
        </View>
      ) : null}
      <View>
        {!p.done ? <SheetRow label="Pick a day…" onPress={() => run(p.onPickDay)} /> : null}
        {!p.done && !p.isNext ? (
          <SheetRow label="Make it next" sign="↑" onPress={() => run(p.onMakeNext)} hint="Moves it to the first open place on the path" />
        ) : null}
      </View>
      {web ? (
        <View style={styles.pair}>
          <SecondaryButton label="↑ Move up" onPress={() => run(() => p.onMove(-1))} style={[styles.half, !p.canMoveUp && styles.off]} />
          <SecondaryButton label="↓ Move down" onPress={() => run(() => p.onMove(1))} style={[styles.half, !p.canMoveDown && styles.off]} />
        </View>
      ) : null}
      {!p.done ? <Text style={styles.note}>{BURNER_TEXT.todoNote}</Text> : null}
      <DangerButton label="Delete this to-do" onPress={p.onDelete} />
    </Sheet>
  );
}

// ---------- a back-burner title while a front burner exists (5) ----------

type SwapProps = {
  visible: boolean;
  name: string;
  frontName: string;
  onClose: () => void;
  onRename: (name: string) => void;
  onSwap: () => void;
  onFinishFirst: () => void;
  onDelete: () => void;
};

export function SwapSheet({ visible, name, frontName, onClose, onRename, onSwap, onFinishFirst, onDelete }: SwapProps) {
  const { head, commit } = useNameEdit(name, onRename);
  const run = (fn: () => void) => () => {
    commit();
    fn();
  };
  return (
    <Sheet visible={visible} onClose={run(onClose)} accessibilityLabel={name} style={styles.sheet}>
      {head}
      <View style={styles.panel}>
        <View style={styles.panelTop}>
          <OkidoImage mood="alert" size={34} decorative />
          <Text style={styles.panelText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {BURNER_TEXT.swapPanel}
          </Text>
        </View>
        <View style={styles.pair}>
          <PrimaryButton label="Swap" onPress={run(onSwap)} style={[styles.half, styles.panelButton]} />
          <SecondaryButton label="Keep" onPress={run(onClose)} style={[styles.half, styles.panelButton]} />
        </View>
      </View>
      <Text style={styles.note}>{swapNote(frontName)}</Text>
      <SheetRow label={`Finish ${frontName} first…`} onPress={run(onFinishFirst)} />
      <DangerButton label="Delete this project" onPress={run(onDelete)} />
    </Sheet>
  );
}

// ---------- Park or finish… ----------

type ParkProps = {
  visible: boolean;
  name: string;
  /** "Finish Renovation first…": after parking or finishing, this one comes forward. */
  thenName?: string | null;
  onClose: () => void;
  onPark: () => void;
  onFinished: () => void;
  onRename: (name: string) => void;
  onDoneBy: () => void;
  onDelete: () => void;
};

export function ParkOrFinishSheet({ visible, name, thenName, onClose, onPark, onFinished, onRename, onDoneBy, onDelete }: ParkProps) {
  const { head, commit } = useNameEdit(name, onRename);
  const run = (fn: () => void) => () => {
    commit();
    fn();
  };
  return (
    <Sheet visible={visible} onClose={run(onClose)} accessibilityLabel={`${name}: park or finish`} style={styles.sheet}>
      {head}
      {thenName ? <Text style={styles.sub}>Then {thenName} comes forward.</Text> : null}
      <View>
        <SheetRow label="Park it" onPress={run(onPark)} hint="Back to the back burner, its to-dos kept" />
        <SheetRow label="It is finished" onPress={run(onFinished)} hint="Closes the project" />
        {thenName ? null : <SheetRow label="Done by…" onPress={run(onDoneBy)} />}
      </View>
      <Text style={styles.note}>Parking keeps its to-dos for when it comes back. A finished project is closed and kept.</Text>
      <DangerButton label="Delete this project" onPress={run(onDelete)} />
    </Sheet>
  );
}

// ---------- choose one (8b), and the two-in-front choice ----------

type ChooseProps = {
  visible: boolean;
  title: string;
  subtitle: string;
  options: { id: string; name: string }[];
  confirmLabel: string;
  onConfirm: (id: string) => void;
  onNotNow: () => void;
};

export function ChooseOneSheet({ visible, title, subtitle, options, confirmLabel, onConfirm, onNotNow }: ChooseProps) {
  const [picked, setPicked] = useState<string | null>(options[0]?.id ?? null);
  const selected = options.some((o) => o.id === picked) ? picked : (options[0]?.id ?? null);
  return (
    <Sheet visible={visible} onClose={onNotNow} accessibilityLabel={title} style={styles.sheet}>
      <ChooseBody
        title={title}
        subtitle={subtitle}
        options={options}
        selected={selected}
        onSelect={setPicked}
        confirmLabel={confirmLabel}
        onConfirm={() => selected && onConfirm(selected)}
        footer={<PlainButton label={BURNER_TEXT.notNow} onPress={onNotNow} />}
      />
    </Sheet>
  );
}

/** The single choice itself (used in a sheet, and on the page for two in front). */
export function ChooseBody({
  title,
  subtitle,
  options,
  selected,
  onSelect,
  confirmLabel,
  onConfirm,
  footer,
}: {
  title: string;
  subtitle: string;
  options: { id: string; name: string }[];
  selected: string | null;
  onSelect: (id: string) => void;
  confirmLabel: string;
  onConfirm: () => void;
  footer?: ReactNode;
}) {
  return (
    <>
      <Text style={type.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.sub, styles.subUnder]}>{subtitle}</Text>
      <View accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.id === selected;
          return (
            <Pressable
              key={o.id}
              onPress={() => onSelect(o.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={styles.option}
            >
              <View style={[styles.radio, on && styles.radioOn]} />
              <Text style={[styles.optionText, on && styles.optionOn]} numberOfLines={1}>
                {o.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <PrimaryButton label={confirmLabel} onPress={onConfirm} disabled={!selected} />
      {footer}
    </>
  );
}

export function chooseNextTitles(closedName: string | null) {
  return { title: BURNER_TEXT.chooseNext, subtitle: chooseNextSubtitle(closedName) };
}

// ---------- Pick a day… ----------

export function PickDaySheet({ visible, today, onClose, onPick }: { visible: boolean; today: string; onClose: () => void; onPick: (day: string) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="Pick a day" style={styles.sheet}>
      <View style={styles.head}>
        <Text style={type.title} accessibilityRole="header">
          Pick a day
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.headAction}>
          <Text style={styles.headActionText}>Close</Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {pickDayOptions(today).map((o) => (
          <Pressable
            key={o.key}
            onPress={() => onPick(o.key)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.chip, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.chipText}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

// ---------- Done by (front burner only) ----------

/** "Done by" is for the front burner only (owner, 14 Dec 2026: optional). */
export function DoneBySheet({
  visible,
  byWhen,
  today,
  onClose,
  onSave,
}: {
  visible: boolean;
  byWhen: string | null;
  today: string;
  onClose: () => void;
  onSave: (byWhen: string | null) => void;
}) {
  const [by, setBy] = useState(byWhen);
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="Done by" style={styles.sheet}>
      <View style={styles.head}>
        <Text style={type.title} accessibilityRole="header">
          Done by
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.headAction}>
          <Text style={styles.headActionText}>Close</Text>
        </Pressable>
      </View>
      <DateField label="Date (optional)" value={by} today={today} onChange={setBy} />
      <PrimaryButton label="Save" onPress={() => onSave(by)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 22, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 12 },
  headTitle: { flex: 1 },
  nameInput: {
    minHeight: 44,
    borderWidth: 2,
    borderColor: colors.green,
    borderRadius: layout.radius,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  headAction: { minHeight: layout.touch, justifyContent: 'center', paddingLeft: 12 },
  headActionText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  sub: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
  subUnder: { marginTop: -6 },
  pair: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, paddingHorizontal: 8 },
  off: { opacity: 0.35 },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  rowText: { fontFamily: fonts.ui500, fontSize: 15, color: ROW_INK },
  rowSign: { fontFamily: fonts.ui400, fontSize: 18, color: colors.muted },
  note: { fontFamily: fonts.ui400, fontSize: 13, lineHeight: 19, color: colors.mutedStrong, paddingHorizontal: 2 },
  danger: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dangerText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.delete },
  plainText: { fontFamily: fonts.ui500, fontSize: 15 },
  panel: { backgroundColor: colors.card, borderRadius: 10, padding: 14, gap: 12 },
  panelTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  panelText: { flex: 1, fontFamily: fonts.serif400, fontSize: 17, color: colors.ink },
  panelButton: { minHeight: 48 },
  option: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.muted },
  radioOn: { borderWidth: 6, borderColor: colors.green },
  optionText: { flex: 1, fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
  optionOn: { fontFamily: fonts.ui600 },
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
