import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { menu, notifyChanged, useDataVersion } from '@/data';
import { hideNote, inDaysText, rangeText, summaryText, type GoodToKnow } from '@/lib/goodToKnow';
import { colors, fonts, layout } from '@/theme';
import { PrimaryButton } from './Buttons';
import { Field } from './Field';
import { RangePicker } from './RangePicker';
import { Sheet } from './Sheet';
import { Switch } from './Switch';

/** Which sheet: a new note, or an existing one by id. */
export type GoodToKnowOpen = { kind: 'new' } | { kind: 'note'; id: string } | null;

type Props = {
  open: GoodToKnowOpen;
  today: string;
  onClose: () => void;
  /** After Delete, so the screen can offer Undo. */
  onDeleted?: (note: GoodToKnow) => void;
};

/**
 * "Good to know" sheets (feedback round 1, item 6): "New good to know", the note sheet (Hide for
 * today, Show it…, Repeat…, Delete) and, inside the same sheet, the range picker and Repeat….
 */
export function GoodToKnowSheet({ open, today, onClose, onDeleted }: Props) {
  const [shownFor, setShownFor] = useState<GoodToKnowOpen>(null);
  const [panel, setPanel] = useState<'main' | 'range' | 'repeat'>('main');
  // New note draft.
  const [text, setText] = useState('');
  const [from, setFrom] = useState<string | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const [yearly, setYearly] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const renameDraft = useRef('');
  const renameRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Double-tap guard: the sheet that was already saved.
  const savedFor = useRef<GoodToKnowOpen>(null);

  // Start fresh each time the sheet opens.
  if (open !== shownFor) {
    setShownFor(open);
    setPanel('main');
    setText('');
    setFrom(null);
    setUntil(null);
    setYearly(false);
    setRenaming(false);
  }

  const version = useDataVersion();
  const note = useMemo(() => {
    void version;
    return open?.kind === 'note' ? menu.getGoodToKnow(open.id, today) : null;
  }, [open, today, version]);

  const isNew = open?.kind === 'new';
  const curFrom = isNew ? from : (note?.fromDate ?? null);
  const curUntil = isNew ? until : (note?.untilDate ?? null);
  const curYearly = isNew ? yearly : !!note?.repeatsYearly;

  const save = () => {
    if (savedFor.current === open || !text.trim() || !from || !until) return;
    savedFor.current = open;
    menu.addGoodToKnow({ text, fromDate: from, untilDate: until, repeatsYearly: yearly });
    notifyChanged();
    onClose();
  };

  const saveRename = () => {
    if (!renaming || !note) return;
    const v = renameDraft.current.trim();
    if (v && v !== note.text) {
      menu.updateGoodToKnow(note.id, { text: v });
      notifyChanged();
    }
    setRenaming(false);
  };

  const label = panel === 'range' ? 'When should it show?' : panel === 'repeat' ? 'Repeat' : isNew ? 'New good to know' : (note?.text ?? 'Good to know');

  let body = null;
  if (panel === 'range') {
    body = (
      <RangePicker
        today={today}
        initial={{ from: curFrom, until: curUntil }}
        repeatsYearly={curYearly}
        onCancel={() => setPanel('main')}
        onDone={(f, u) => {
          if (isNew) {
            setFrom(f);
            setUntil(u);
          } else if (note) {
            menu.updateGoodToKnow(note.id, { fromDate: f, untilDate: u });
            notifyChanged();
          }
          setPanel('main');
        }}
      />
    );
  } else if (panel === 'repeat' && note) {
    body = (
      <View style={styles.panel}>
        <Head title="Repeat" right="Cancel" onRight={() => setPanel('main')} />
        {[
          { on: false, label: 'Never' },
          { on: true, label: 'Every year' },
        ].map((o) => {
          const sel = note.repeatsYearly === o.on;
          return (
            <Pressable
              key={o.label}
              onPress={() => {
                menu.updateGoodToKnow(note.id, { repeatsYearly: o.on });
                notifyChanged();
                setPanel('main');
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              style={styles.radioRow}
            >
              <View style={[styles.radio, sel && styles.radioOn]}>{sel ? <View style={styles.radioInner} /> : null}</View>
              <Text style={[styles.rowText, sel && styles.bold]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  } else if (isNew) {
    const ready = !!text.trim() && !!from && !!until;
    body = (
      <View style={styles.panel}>
        <Head title="New good to know" right="Cancel" onRight={onClose} />
        <View style={styles.fieldWrap}>
          <Field
            label="What’s going on?"
            // Uncontrolled, so fast typing never loses letters. The field is built again after
            // the range picker, so it starts from what was typed.
            defaultValue={text}
            onChangeText={setText}
            autoFocus={!text}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            keyboardType="default"
            maxLength={200}
          />
          <Text style={styles.hint}>Not a task. It sits on top of your day, like birthdays.</Text>
        </View>
        <Row
          label="Show it…"
          sub="Pick from and until"
          value={from && until ? rangeText(from, until) : undefined}
          onPress={() => {
            Keyboard.dismiss();
            setPanel('range');
          }}
        />
        <View style={styles.row}>
          <Text style={styles.label}>Every year</Text>
          <Switch value={yearly} onChange={setYearly} accessibilityLabel="Every year" />
        </View>
        {from && until ? <Text style={styles.summary}>{summaryText(from, until, yearly)}</Text> : null}
        <PrimaryButton label="Save" disabled={!ready} onPress={save} />
      </View>
    );
  } else if (note) {
    const inRange = note.fromDate <= today && today <= note.untilDate;
    body = (
      <View style={styles.panel}>
        <View style={styles.head}>
          {renaming ? (
            <TextInput
              ref={renameRef}
              defaultValue={note.text}
              onChangeText={(t) => {
                renameDraft.current = t;
              }}
              autoFocus
              onFocus={() => {
                // Cursor after the text, nothing selected (as Rename… on a task, item 1).
                setTimeout(() => {
                  const end = renameDraft.current.length;
                  // The website's field is a browser input, with its own name for this.
                  const field = renameRef.current as unknown as HTMLInputElement | null;
                  if (Platform.OS === 'web') field?.setSelectionRange(end, end);
                  else renameRef.current?.setSelection(end, end);
                }, 60);
              }}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={saveRename}
              onBlur={saveRename}
              maxLength={200}
              selectionColor={colors.green}
              cursorColor={colors.green}
              accessibilityLabel="Good to know text"
              style={[styles.title, styles.titleInput]}
            />
          ) : (
            <Text style={styles.title} accessibilityRole="header">
              {note.text}
            </Text>
          )}
          {!renaming ? (
            <Pressable
              onPress={() => {
                renameDraft.current = note.text;
                setRenaming(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Rename ${note.text}`}
              hitSlop={8}
              style={styles.side}
            >
              <Text style={styles.link}>Rename…</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.sub}>
          {(note.untilDate < today ? `Ended · ${rangeText(note.fromDate, note.untilDate)}` : inDaysText(note.untilDate, today)) +
            (note.fromClaude ? ' · from Claude' : '')}
        </Text>
        {inRange ? (
          <View style={styles.hideWrap}>
            <PrimaryButton
              label="Hide for today"
              onPress={() => {
                menu.hideGoodToKnow(note.id, today);
                notifyChanged();
                onClose();
              }}
            />
            <Text style={styles.hint}>{hideNote(note.untilDate, today)}</Text>
          </View>
        ) : null}
        <View>
          <Row label="Show it…" value={rangeText(note.fromDate, note.untilDate)} onPress={() => setPanel('range')} />
          <Row label="Repeat…" value={note.repeatsYearly ? 'Every year' : 'Never'} onPress={() => setPanel('repeat')} />
        </View>
        <Pressable
          onPress={() => {
            const gone = menu.deleteGoodToKnow(note.id);
            notifyChanged();
            onClose();
            if (gone) onDeleted?.(gone);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${note.text}`}
          style={styles.row}
        >
          <Text style={[styles.label, { color: colors.delete }]}>Delete</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <Sheet visible={!!open && (isNew || !!note)} onClose={onClose} accessibilityLabel={label} style={styles.sheet}>
      {body}
    </Sheet>
  );
}

function Head({ title, right, onRight }: { title: string; right: string; onRight: () => void }) {
  return (
    <View style={styles.head}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Pressable onPress={onRight} accessibilityRole="button" hitSlop={8} style={styles.side}>
        <Text style={styles.link}>{right}</Text>
      </Pressable>
    </View>
  );
}

function Row({ label, sub, value, onPress }: { label: string; sub?: string; value?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label} ${value}` : label}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View>
        <Text style={styles.label}>{label}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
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
  sheet: { paddingTop: 12 },
  panel: { gap: 14 },
  head: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  titleInput: {
    minHeight: 44,
    borderWidth: 2,
    borderColor: colors.green,
    borderRadius: layout.radius,
    paddingHorizontal: 10,
    backgroundColor: colors.card,
  },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  sub: { marginTop: -8, fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  fieldWrap: { gap: 6 },
  hint: { fontFamily: fonts.ui400, fontSize: 12, color: colors.muted, textAlign: 'left' },
  hideWrap: { gap: 8 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  rowSub: { fontFamily: fonts.ui400, fontSize: 12, color: colors.muted },
  value: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  valueText: { flexShrink: 1, fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.ink },
  summary: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.green },
  radioInner: { width: 11, height: 11, borderRadius: 5.5, backgroundColor: colors.green },
  rowText: { fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
  bold: { fontFamily: fonts.ui600 },
});
