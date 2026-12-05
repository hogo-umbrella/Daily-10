import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { EndLine, MenuHeader, MenuRow, SwipeLeftRow, menuStyles } from '@/components/MenuParts';
import { RepeatPanel } from '@/components/RepeatPanel';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { UndoBar } from '@/components/UndoBar';
import { useReducedMotion } from '@/components/useReducedMotion';
import { menu, notifyChanged, useDataVersion, useTodayKey } from '@/data';
import type { RepeatingItem, StoppedRule } from '@/data/menuRepo';
import { findMenuSection } from '@/lib/menu';
import { colors, fonts } from '@/theme';

let undoSeq = 0;

/** Menu → Repeating tasks: tap to change the rhythm, swipe left to stop (App-Menu sixth phone). */
export default function Repeating() {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const list = useMemo(() => {
    void version;
    return menu.listRepeating(today);
  }, [version, today]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<RepeatingItem | null>(null);
  const [undo, setUndo] = useState<{ key: number; message: string; stopped: StoppedRule } | null>(null);
  const clear = useCallback(() => setUndo(null), []);

  const stop = (item: RepeatingItem) => {
    const s = menu.stopRule(item.id, today);
    notifyChanged();
    if (s) setUndo({ key: ++undoSeq, message: `${item.text} stopped repeating`, stopped: s });
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Repeating tasks" description={findMenuSection('repeating')?.description} />
        <View style={{ height: 4 }} />
        {list.length === 0 ? <Text style={styles.empty}>Nothing repeats yet.</Text> : null}
        {list.map((item) => (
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
              value={item.rhythm}
              onPress={() => (openId ? setOpenId(null) : setEditing(item))}
            />
          </SwipeLeftRow>
        ))}
        {list.length ? <EndLine /> : null}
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
      <Sheet visible={!!editing} onClose={() => setEditing(null)} accessibilityLabel="Repeat" style={styles.sheet}>
        {editing ? (
          <RepeatPanel
            day={today}
            rule={editing.rule}
            onBack={() => setEditing(null)}
            onDone={(pattern) => {
              menu.changeRuleRhythm(editing.id, pattern, today);
              setEditing(null);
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
  undo: { position: 'absolute', left: 20, right: 20, bottom: 34 },
  sheet: { paddingTop: 12, gap: 14 },
});
