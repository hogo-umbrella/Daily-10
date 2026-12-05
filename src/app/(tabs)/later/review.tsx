import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DELETE, LATER_BORDER, TO_SOMEDAY, TO_TODAY } from '@/components/LaterParts';
import { LaterTaskCard } from '@/components/LaterTaskCard';
import { Screen } from '@/components/Screen';
import { RepeatDeleteDialog, type RepeatDeleteAsk } from '@/components/RepeatDeleteDialog';
import { TaskSheet } from '@/components/TaskSheet';
import { TopBar } from '@/components/TopBar';
import { UndoBar } from '@/components/UndoBar';
import { useLaterUndo } from '@/components/useLaterUndo';
import { useReducedMotion } from '@/components/useReducedMotion';
import { notifyChanged, repo, useDataVersion, useTodayKey } from '@/data';
import { laterPlaceText, waitLabel, rowNote } from '@/lib/later';
import { splitNext } from '@/lib/rules';
import { colors, fonts, layout, type } from '@/theme';

/** "Waiting over a week": the bundled tasks from Next with how long each has waited. */
export default function Review() {
  const today = useTodayKey();
  const version = useDataVersion();
  const reduced = useReducedMotion();
  const u = useLaterUndo(today);

  const bundle = useMemo(() => {
    void version;
    return splitNext(repo.listTasks('next'), today).bundle;
  }, [version, today]);

  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const sheetTask = sheetFor ? repo.getTask(sheetFor) : null;
  const sheetRepeat = sheetTask?.repeat_rule_id ? repo.repeatInfo(sheetTask.id) : null;
  const [askDelete, setAskDelete] = useState<RepeatDeleteAsk | null>(null);
  const rhythms = useMemo(() => {
    void version;
    return repo.ruleRhythms();
  }, [version]);
  const closeSheet = () => setSheetFor(null);

  return (
    <Screen>
      <TopBar back={{ label: 'Back', onPress: () => router.back() }} />
      <Text style={[type.title, styles.title]} accessibilityRole="header">
        Waiting over a week
      </Text>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {bundle.length ? (
          <LaterTaskCard
            rows={bundle.map((t) => ({
              id: t.id,
              text: t.text,
              note: rowNote(t.came_from_date ? waitLabel(t.came_from_date, today) : null, t.repeat_rule_id ? rhythms.get(t.repeat_rule_id) : null, t.source),
            }))}
            background={colors.next}
            borderColor={LATER_BORDER.next}
            rightActions={[TO_TODAY]}
            leftActions={[TO_SOMEDAY, DELETE]}
            fullRight="today"
            fullLeft="delete"
            onAction={(id, key) => {
              if (key === 'delete') u.remove(id);
              else if (key === 'today' || key === 'someday') u.move(id, key);
            }}
            onPress={setSheetFor}
            onToggle={u.done}
            reduced={reduced}
          />
        ) : null}
        <Text style={styles.caption}>
          Same swipes as on Next. What you keep stays here; it does not go back into the main list.
        </Text>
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
        subtitle={sheetTask ? laterPlaceText('next', sheetTask.came_from_date) : null}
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
        moveTargets={[{ key: 'someday', label: 'Someday' }]}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 2, marginBottom: 6 },
  scroll: { flex: 1, marginHorizontal: -layout.padX },
  content: { paddingHorizontal: layout.padX, paddingTop: 4, paddingBottom: 96, gap: 14 },
  caption: { fontFamily: fonts.ui400, fontSize: 13, lineHeight: 18, color: colors.mutedStrong },
  undo: { position: 'absolute', left: layout.padX, right: layout.padX, bottom: 12 },
});
