import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GoodToKnowSheet, type GoodToKnowOpen } from '@/components/GoodToKnowSheet';
import { EndLine, FaintRow, GroupLabel, MenuHeader, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { UndoBar } from '@/components/UndoBar';
import { menu, notifyChanged, useDataVersion, useTodayKey } from '@/data';
import { rangeText, splitForList, type GoodToKnow } from '@/lib/goodToKnow';
import { findMenuSection } from '@/lib/menu';
import { colors, fonts } from '@/theme';

let undoSeq = 0;

/**
 * Menu → Good to know (feedback round 1, item 6), built like Birthdays: the explainer, the grey
 * "Add a good to know" field, then the saved notes. One-time notes that have ended stay, greyed,
 * under "Ended" until deleted.
 */
export default function GoodToKnowPage() {
  const today = useTodayKey();
  const version = useDataVersion();
  const { current, ended } = useMemo(() => {
    void version;
    return splitForList(menu.listGoodToKnow(today), today);
  }, [version, today]);
  const [open, setOpen] = useState<GoodToKnowOpen>(null);
  const [undo, setUndo] = useState<{ key: number; note: GoodToKnow } | null>(null);
  const clear = useCallback(() => setUndo(null), []);

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Good to know" description={findMenuSection('good-to-know')?.description} />
        <View style={{ height: 4 }} />
        <FaintRow label="Add a good to know" onPress={() => setOpen({ kind: 'new' })} />
        {current.map((n) => (
          <NoteRow key={n.id} note={n} onPress={() => setOpen({ kind: 'note', id: n.id })} />
        ))}
        {current.length ? <EndLine /> : null}
        {ended.length ? (
          <View style={styles.ended}>
            <GroupLabel>Ended</GroupLabel>
            {ended.map((n) => (
              <NoteRow key={n.id} note={n} dim onPress={() => setOpen({ kind: 'note', id: n.id })} />
            ))}
            <EndLine />
          </View>
        ) : null}
      </ScrollView>
      {undo ? (
        <View style={styles.undo}>
          <UndoBar
            key={undo.key}
            message={`${undo.note.text} deleted`}
            onUndo={() => {
              menu.restoreGoodToKnow(undo.note);
              notifyChanged();
              setUndo(null);
            }}
            onTimeout={clear}
          />
        </View>
      ) : null}
      <GoodToKnowSheet open={open} today={today} onClose={() => setOpen(null)} onDeleted={(note) => setUndo({ key: ++undoSeq, note })} />
    </Screen>
  );
}

function NoteRow({ note, dim, onPress }: { note: GoodToKnow; dim?: boolean; onPress: () => void }) {
  const range = rangeText(note.fromDate, note.untilDate, note.repeatsYearly) + (note.fromClaude ? ' · from Claude' : '');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${note.text}, ${range}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.texts}>
        <Text style={[styles.title, dim && styles.dim]} numberOfLines={2}>
          {note.text}
        </Text>
        <Text style={[styles.range, dim && styles.dim]}>{range}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  undo: { position: 'absolute', left: 20, right: 20, bottom: 34 },
  row: {
    minHeight: 60,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  range: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  dim: { color: colors.muted },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.ink },
  ended: { marginTop: 24 },
});
