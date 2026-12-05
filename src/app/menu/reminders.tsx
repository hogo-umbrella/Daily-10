import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EndLine, MenuHeader, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { Switch } from '@/components/Switch';
import { TimeSheet } from '@/components/TimeSheet';
import { menu, notifyChanged, useDataVersion } from '@/data';
import { findMenuSection } from '@/lib/menu';
import type { ReminderKind } from '@/lib/reminders';
import { requestPermission } from '@/notifications';
import { colors, fonts, layout } from '@/theme';

const ROWS: { kind: ReminderKind; name: string; note: string }[] = [
  { kind: 'morning', name: 'Morning', note: 'Your card for today' },
  { kind: 'evening', name: 'Evening check', note: 'What is still open' },
];

/** Menu → Reminders: Morning and Evening check, each a time and a switch (App-Menu eighth phone). */
export default function Reminders() {
  const version = useDataVersion();
  const list = useMemo(() => {
    void version;
    return menu.getReminders();
  }, [version]);
  const [editing, setEditing] = useState<ReminderKind | null>(null);
  const [denied, setDenied] = useState(false);

  const toggle = async (kind: ReminderKind, on: boolean) => {
    menu.setReminder(kind, { enabled: on });
    notifyChanged();
    if (on) setDenied(!(await requestPermission()));
  };

  const editingRow = ROWS.find((r) => r.kind === editing);

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Reminders" description={findMenuSection('reminders')?.description} />
        <View style={{ height: 4 }} />
        {ROWS.map((r) => {
          const s = list.find((x) => x.kind === r.kind)!;
          return (
            <View key={r.kind} style={styles.row}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Text style={styles.name}>{r.name}</Text>
                <Text style={styles.note}>{r.note}</Text>
              </View>
              <View style={styles.right}>
                <Pressable
                  onPress={() => setEditing(r.kind)}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.name} time, ${s.time}`}
                  accessibilityHint="Change the time"
                  style={styles.time}
                >
                  <Text style={styles.timeText}>{s.time}</Text>
                </Pressable>
                <Switch value={s.enabled} onChange={(v) => toggle(r.kind, v)} accessibilityLabel={r.name} />
              </View>
            </View>
          );
        })}
        <EndLine />
        {denied ? (
          <Text style={styles.denied}>Notifications for Daily 10 are off in the phone’s Settings, so nothing is sent.</Text>
        ) : null}
      </ScrollView>
      <TimeSheet
        visible={!!editing}
        title={editingRow?.name ?? ''}
        time={list.find((x) => x.kind === editing)?.time ?? ''}
        onClose={() => setEditing(null)}
        onSave={(t) => {
          if (editing) menu.setReminder(editing, { time: t });
          setEditing(null);
          notifyChanged();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  name: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  note: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  right: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: {
    height: layout.touch,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: layout.radius,
    backgroundColor: colors.card,
  },
  timeText: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  denied: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong, paddingTop: 12 },
});
