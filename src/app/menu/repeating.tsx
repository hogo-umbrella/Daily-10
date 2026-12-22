import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { Field } from '@/components/Field';
import { FaintRow, MenuHeader, MenuRow, SwipeLeftRow, menuStyles } from '@/components/MenuParts';
import { RepeatPanel } from '@/components/RepeatPanel';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { UndoBar } from '@/components/UndoBar';
import { RepeatingTaskPanel } from '@/components/RepeatingTaskPanel';
import { useReducedMotion } from '@/components/useReducedMotion';
import { menu, notifyChanged, useDataVersion, useTodayKey } from '@/data';
import type { RepeatingItem, StoppedRule } from '@/data/menuRepo';
import { findMenuSection } from '@/lib/menu';
import { groupByRhythm } from '@/lib/repeat';
import { colors, fonts, layout } from '@/theme';

let undoSeq = 0;

/**
 * Menu → Repeating tasks, grouped by how often, one line per task (owner, 22 Dec 2026). Tap a
 * task for its full name and rhythm, swipe left to stop.
 * Faint line "Add a repeating task" at the top and the bottom (owner, 5 and 22 Dec 2026): type the task, then the
 * Repeat sheet; the rule starts today.
 */
export default function Repeating() {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const list = useMemo(() => {
    void version;
    return menu.listRepeating(today);
  }, [version, today]);
  const groups = useMemo(() => groupByRhythm(list), [list]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<RepeatingItem | null>(null);
  const [undo, setUndo] = useState<{ key: number; message: string; stopped: StoppedRule } | null>(null);
  const clear = useCallback(() => setUndo(null), []);

  // Adding: first the name (system keyboard, done saves), then the Repeat sheet.
  const [naming, setNaming] = useState(false);
  const [draft, setDraft] = useState('');
  const [rhythmFor, setRhythmFor] = useState<string | null>(null);
  const startAdding = () => {
    setDraft('');
    setNaming(true);
  };
  const saveName = () => {
    const v = draft.trim();
    if (!v) return;
    setNaming(false);
    // One sheet at a time: open the Repeat sheet once the name sheet has slid away.
    setTimeout(() => setRhythmFor(v), 320);
  };

  const stop = (item: RepeatingItem) => {
    const s = menu.stopRule(item.id, today);
    notifyChanged();
    if (s) setUndo({ key: ++undoSeq, message: `${item.text} stopped repeating`, stopped: s });
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Repeating tasks" description={findMenuSection('repeating')?.description} />
        {/* At the top too (owner, 22 Dec 2026): the list can get long. */}
        <FaintRow label="Add a repeating task" onPress={startAdding} />
        {list.length === 0 ? <Text style={styles.empty}>Nothing repeats yet.</Text> : null}
        {groups.map((group) => (
          <View key={group.heading} style={styles.group}>
            <Text style={styles.heading} accessibilityRole="header">
              {group.heading}
            </Text>
            {group.items.map((item) => (
              <SwipeLeftRow
                key={item.id}
                id={item.id}
                actionLabel="Stop"
                onAction={() => stop(item)}
                openId={openId}
                setOpenId={setOpenId}
                reduced={reduced}
              >
                <MenuRow
                  title={item.text}
                  value={item.when}
                  oneLine
                  label={`${item.text}, ${item.rhythm}`}
                  onPress={() => (openId ? setOpenId(null) : setEditing(item))}
                />
              </SwipeLeftRow>
            ))}
          </View>
        ))}
        {list.length ? <FaintRow label="Add a repeating task" onPress={startAdding} /> : null}
      </ScrollView>
      {undo ? (
        <View style={styles.undo}>
          <UndoBar
            key={undo.key}
            message={undo.message}
            onUndo={() => {
              menu.undoStopRule(undo.stopped);
              notifyChanged();
              setUndo(null);
            }}
            onTimeout={clear}
          />
        </View>
      ) : null}
      <Sheet visible={!!editing} onClose={() => setEditing(null)} accessibilityLabel="Repeating task" style={styles.sheet}>
        {editing ? (
          <RepeatingTaskPanel
            key={editing.id}
            item={editing}
            today={today}
            onCancel={() => setEditing(null)}
            onDone={(name, pattern) => {
              setEditing(null);
              menu.renameRule(editing.id, name, today);
              // "Does not repeat" stops it, with Undo, like swiping left.
              if (pattern === null) stop(editing);
              else if (pattern) menu.changeRuleRhythm(editing.id, pattern, today);
              notifyChanged();
            }}
          />
        ) : null}
      </Sheet>
      <Sheet visible={naming} onClose={() => setNaming(false)} style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle} accessibilityRole="header">
            New repeating task
          </Text>
          <Pressable onPress={() => setNaming(false)} accessibilityRole="button" style={styles.side}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        <Field
          label="What is the task?"
          value={draft}
          onChangeText={setDraft}
          autoFocus
          autoCapitalize="sentences"
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          onSubmitEditing={saveName}
          keyboardType="default"
        />
        <PrimaryButton label="Repeat…" onPress={saveName} />
      </Sheet>
      <Sheet visible={!!rhythmFor} onClose={() => setRhythmFor(null)} accessibilityLabel="Repeat" style={styles.sheet}>
        {rhythmFor ? (
          <RepeatPanel
            day={today}
            rule={null}
            onBack={() => setRhythmFor(null)}
            onDone={(pattern) => {
              // "Does not repeat" adds nothing here.
              menu.addRepeatingTask(rhythmFor, pattern, today);
              setRhythmFor(null);
              notifyChanged();
            }}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  group: { marginTop: 16 },
  heading: { fontFamily: fonts.ui600, fontSize: 14, lineHeight: 20, color: colors.green, paddingBottom: 6 },
  undo: { position: 'absolute', left: 20, right: 20, bottom: 34 },
  sheet: { paddingTop: 12, gap: 14 },
  sheetHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetTitle: { flexShrink: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  close: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
});
