import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { notifyChanged, repo, useDataVersion } from '@/data';
import { fromLabel, laterPlaceText, rowNote } from '@/lib/later';
import { splitNext } from '@/lib/rules';
import { colors, fonts } from '@/theme';
import { LaterAddField } from './LaterAddField';
import { DELETE, LATER_BORDER, TO_SOMEDAY, TO_TODAY } from './LaterParts';
import { LaterTaskCard } from './LaterTaskCard';
import { TaskSheet } from './TaskSheet';
import { UndoBar } from './UndoBar';
import { useLaterUndo } from './useLaterUndo';

/**
 * Website on a laptop: Later › Next beside Today (design DToday). The same rows and actions as
 * Later › Next; clicking a task opens its sheet with "To today".
 */
export function NextAside({ today, reduced }: { today: string; reduced: boolean }) {
  const version = useDataVersion();
  const u = useLaterUndo(today);
  const next = useMemo(() => {
    void version;
    return splitNext(repo.listTasks('next'), today);
  }, [version, today]);
  const rhythms = useMemo(() => {
    void version;
    return repo.ruleRhythms();
  }, [version]);
  const rows = [...next.main, ...next.bundle];
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const task = sheetFor ? repo.getTask(sheetFor) : null;
  const close = () => setSheetFor(null);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          Next
        </Text>
        <Pressable
          onPress={() => router.navigate({ pathname: '/later', params: { list: 'Next', at: String(Date.now()) } } as unknown as Href)}
          accessibilityRole="link"
        >
          <Text style={styles.link}>All of Later ›</Text>
        </Pressable>
      </View>
      <View style={styles.card}>
        <LaterTaskCard
          rows={rows.map((t) => ({
            id: t.id,
            text: t.text,
            note: rowNote(fromLabel(t.came_from_date), t.repeat_rule_id ? rhythms.get(t.repeat_rule_id) : null, t.source),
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
        <LaterAddField
          label="Add a task"
          background={colors.next}
          onAdd={(text) => {
            repo.addListTask('next', text);
            notifyChanged();
          }}
        />
      </View>
      {u.undo ? (
        <View style={styles.undo}>
          <UndoBar key={u.undo.key} message={u.undo.message} onUndo={u.onUndo} onTimeout={u.clear} />
        </View>
      ) : null}
      <TaskSheet
        visible={!!task}
        kind="later"
        name={task?.text ?? ''}
        subtitle={task ? laterPlaceText('next', task.came_from_date) : null}
        primaryLabel="To today"
        onPrimary={() => {
          if (!task) return;
          close();
          u.move(task.id, 'today');
        }}
        onClose={close}
        onRename={(text) => {
          if (task) repo.renameTask(task.id, text, today);
          notifyChanged();
        }}
        moveTargets={[{ key: 'someday', label: 'Someday' }]}
        onMove={(target) => {
          if (!task) return;
          close();
          u.move(task.id, target);
        }}
        onDelete={() => {
          if (!task) return;
          close();
          u.remove(task.id);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.serif500, fontSize: 24, color: colors.ink },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  card: { gap: 8 },
  undo: { marginTop: 8 },
});
