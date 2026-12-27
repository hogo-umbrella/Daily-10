import { useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { HIGHLIGHT_ASK, HIGHLIGHT_SWAP, TOMORROW_NUDGE } from '@/lib/okidoTasks';
import type { RepeatPattern } from '@/lib/repeat';
import type { MoveTarget } from '@/lib/tasks';
import { colors, fonts, layout } from '@/theme';
import { PrimaryButton } from './Buttons';
import { MoveDatePanel } from './MoveDatePanel';
import { OkidoPanel } from './Okido';
import { RepeatPanel } from './RepeatPanel';
import { Sheet } from './Sheet';
import { Switch } from './Switch';

export type TaskSheetKind = 'day' | 'habit' | 'later';

type Props = {
  visible: boolean;
  kind: TaskSheetKind;
  name: string;
  /** Habit: "A habit, from your resolution Move". Later: "On Next, from Tue 16". */
  subtitle?: string | null;
  /** Primary button: "Mark as done" / "Mark as not done" / "To today". */
  primaryLabel: string;
  onPrimary: () => void;
  onClose: () => void;
  /** Not given for a habit with a fixed name: that name is changed with its rhythm. */
  onRename?: (text: string) => void;
  highlight?: boolean;
  onHighlight?: (on: boolean) => void;
  /**
   * Okido 11: the switch was turned on while the day already has a highlight. The alert
   * panel "One highlight a day. Swap it?" shows under the switch (in place of the old error).
   */
  highlightConflict?: boolean;
  /** The switch was turned on for a task outside a project: "Is this one for Hogo?" */
  highlightAsk?: boolean;
  onHighlightYes?: () => void;
  onHighlightNo?: () => void;
  onSwapHighlight?: () => void;
  onKeepHighlight?: () => void;
  /**
   * Okido 15: "Fourth time to tomorrow." when this task was moved to tomorrow three times or
   * more. Tomorrow then shows the panel first; "Move anyway" moves it, "Make it smaller" opens Rename.
   */
  tomorrowNudge?: string | null;
  /** Right side of "Repeat…", e.g. "Never", "Every month on the 1st". */
  repeatText?: string;
  /** The day the Repeat choices are worked out from, the current rule, and saving it. */
  repeatDay?: string;
  repeatRule?: RepeatPattern | null;
  onRepeatDone?: (rule: RepeatPattern | null) => void;
  moveTargets?: { key: MoveTarget; label: string }[];
  /** `date` is set for 'date' (Date…, picked in the "Move to a date" panel). */
  onMove?: (target: MoveTarget, date?: string) => void;
  /** Someday only: a "Project" chip after the others (the task becomes a back-burner title, like the swipe). */
  onProject?: () => void;
  /** For Date…: today, the day the task is on now, and which days have tasks (the dots). */
  today?: string;
  currentDay?: string | null;
  daysWithTasks?: (from: string, until: string) => Set<string>;
  onDelete?: () => void;
  /** Habit sheet: "Not today · Skip" and "Rhythm… · <rhythm>". */
  onSkip?: () => void;
  rhythmText?: string;
  onRhythm?: () => void;
};

/**
 * The task sheet (App-Task-Sheet): everything you can do with a task.
 * Three versions: an ordinary task on a day, a habit line (shorter), a task in Later.
 */
export function TaskSheet(props: Props) {
  const { visible, kind, name, subtitle, primaryLabel, onPrimary, onClose } = props;
  const [editing, setEditing] = useState(false);
  // Uncontrolled field (fast typing never loses letters); the text is kept in a ref.
  const draft = useRef(name);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [shownFor, setShownFor] = useState<string | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [nudgeOpen, setNudgeOpen] = useState(false);

  // Start fresh each time the sheet opens for a task.
  const key = visible ? name : null;
  if (key !== shownFor) {
    setShownFor(key);
    setEditing(false);
    setRepeatOpen(false);
    setDateOpen(false);
    setNudgeOpen(false);
  }

  const startRename = () => {
    draft.current = name;
    setEditing(true);
  };

  const onChip = (key: MoveTarget) => {
    if (key === 'date') setDateOpen(true);
    else if (key === 'tomorrow' && props.tomorrowNudge) setNudgeOpen(true);
    else props.onMove?.(key);
  };

  const saveRename = () => {
    if (!editing) return;
    const v = draft.current.trim();
    if (v && v !== name) props.onRename?.(v);
    setEditing(false);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel={repeatOpen ? 'Repeat' : dateOpen ? 'Move to a date' : name}
      style={[styles.sheet, (repeatOpen || dateOpen) && styles.repeatSheet]}
    >
      {dateOpen && props.today ? (
        <MoveDatePanel
          name={name}
          today={props.today}
          currentDay={props.currentDay ?? null}
          daysWithTasks={props.daysWithTasks}
          onCancel={() => setDateOpen(false)}
          onMove={(day) => props.onMove?.('date', day)}
        />
      ) : repeatOpen && props.repeatDay ? (
        <RepeatPanel
          day={props.repeatDay}
          rule={props.repeatRule ?? null}
          onBack={() => setRepeatOpen(false)}
          onDone={(r) => {
            props.onRepeatDone?.(r);
            setRepeatOpen(false);
          }}
        />
      ) : (
      <>
      <View style={styles.head}>
        {editing ? (
          <TextInput
            ref={inputRef}
            defaultValue={name}
            onChangeText={(t) => {
              draft.current = t;
            }}
            autoFocus
            onFocus={() => {
              // Rename opens the keyboard with the cursor after the name, nothing selected
              // (feedback round 1, item 1), so typing adds to the end.
              setTimeout(() => {
                const end = draft.current.length;
                // The website's field is a browser input, with its own name for this.
                const field = inputRef.current as unknown as HTMLInputElement | null;
                if (Platform.OS === 'web') field?.setSelectionRange(end, end);
                else inputRef.current?.setSelection(end, end);
              }, 60);
            }}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            onSubmitEditing={saveRename}
            onBlur={saveRename}
            autoCapitalize="sentences"
            keyboardType="default"
            selectionColor={colors.green}
            cursorColor={colors.green}
            accessibilityLabel="Task name"
            style={[styles.name, styles.nameInput]}
          />
        ) : (
          <Text style={styles.name} accessibilityRole="header">
            {name}
          </Text>
        )}
        {props.onRename && !editing ? (
          <Pressable
            onPress={startRename}
            accessibilityRole="button"
            accessibilityLabel={`Rename ${name}`}
            hitSlop={{ left: 8, right: 8 }}
            style={styles.side}
          >
            <Text style={styles.link}>Rename…</Text>
          </Pressable>
        ) : null}
        {Platform.OS === 'web' && !editing ? (
          // Website: a Close button (owner's choice, 12 Dec 2026); on the phone you swipe the sheet down.
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ hovered }: { hovered?: boolean }) => [styles.close, hovered && styles.closeHover]}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        ) : null}
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      <PrimaryButton label={primaryLabel} onPress={onPrimary} />

      {kind === 'habit' ? (
        <View>
          <Row label="Not today" value="Skip" onPress={props.onSkip} />
          <Row label="Rhythm…" value={props.rhythmText} onPress={props.onRhythm} />
        </View>
      ) : (
        <View>
          {kind === 'day' && props.onHighlight ? (
            <>
              <View style={styles.row}>
                <Text style={styles.label}>Today’s highlight</Text>
                <Switch
                  value={!!props.highlight || !!props.highlightAsk}
                  onChange={props.onHighlight}
                  accessibilityLabel="Today’s highlight"
                />
              </View>
              {props.highlightAsk ? (
                <View style={styles.panel} accessibilityLiveRegion="polite">
                  <OkidoPanel
                    mood="alert"
                    text={HIGHLIGHT_ASK.text}
                    primary={{ label: HIGHLIGHT_ASK.primary, onPress: () => props.onHighlightYes?.() }}
                    secondary={{ label: HIGHLIGHT_ASK.secondary, onPress: () => props.onHighlightNo?.() }}
                  />
                </View>
              ) : null}
              {props.highlightConflict ? (
                <View style={styles.panel} accessibilityLiveRegion="polite">
                  <OkidoPanel
                    mood="alert"
                    text={HIGHLIGHT_SWAP.text}
                    primary={{ label: HIGHLIGHT_SWAP.primary, onPress: () => props.onSwapHighlight?.() }}
                    secondary={{ label: HIGHLIGHT_SWAP.secondary, onPress: () => props.onKeepHighlight?.() }}
                  />
                </View>
              ) : null}
            </>
          ) : null}
          <Row
            label="Repeat…"
            value={props.repeatText ?? 'Never'}
            onPress={props.onRepeatDone && props.repeatDay ? () => setRepeatOpen(true) : undefined}
          />
        </View>
      )}

      {kind !== 'habit' && props.moveTargets?.length ? (
        <View style={styles.row}>
          <Text style={styles.label}>Move to</Text>
          <View style={styles.chips}>
            {props.moveTargets.map((m) => (
              <Pressable
                key={m.key}
                onPress={() => onChip(m.key)}
                accessibilityRole="button"
                accessibilityLabel={`Move to ${m.label}`}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <Text style={styles.chipText}>{m.label}</Text>
              </Pressable>
            ))}
            {props.onProject ? (
              <Pressable
                onPress={props.onProject}
                accessibilityRole="button"
                accessibilityLabel="Move to Project (the back burner)"
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <Text style={styles.chipText}>Project</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {nudgeOpen && props.tomorrowNudge ? (
        <View accessibilityLiveRegion="polite">
          <OkidoPanel
            mood="unimpressed"
            text={props.tomorrowNudge}
            primary={{
              label: TOMORROW_NUDGE.primary,
              onPress: () => {
                setNudgeOpen(false);
                startRename();
              },
            }}
            secondary={{
              label: TOMORROW_NUDGE.secondary,
              onPress: () => {
                setNudgeOpen(false);
                props.onMove?.('tomorrow');
              },
            }}
          />
        </View>
      ) : null}

      {kind !== 'habit' && props.onDelete ? (
        <Pressable
          onPress={props.onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${name}`}
          style={styles.row}
        >
          <Text style={[styles.label, { color: colors.delete }]}>Delete</Text>
        </Pressable>
      ) : null}
      </>
      )}
    </Sheet>
  );
}

function Row({ label, value, onPress }: { label: string; value?: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label} ${value}` : label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{label}</Text>
      <View style={styles.value}>
        {value ? (
          <Text style={styles.valueText} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        <Text style={styles.chevron}>›</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 16, gap: 14 },
  repeatSheet: { paddingTop: 12 },
  head: {
    minHeight: layout.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  name: { flex: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  nameInput: {
    minHeight: 44,
    borderWidth: 2,
    borderColor: colors.green,
    borderRadius: layout.radius,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  closeHover: { backgroundColor: colors.card },
  closeText: { fontFamily: fonts.ui400, fontSize: 24, lineHeight: 26, color: colors.ink },
  subtitle: { marginTop: -6, fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  value: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  valueText: { flexShrink: 1, fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.ink },
  panel: { marginTop: 2, marginBottom: 6 },
  chips: { flexDirection: 'row', gap: 8, flexShrink: 1, flexWrap: 'wrap', justifyContent: 'flex-end' },
  chip: {
    height: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 22,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  pressed: { opacity: 0.6 },
});
