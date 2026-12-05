import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EndLine, MenuHeader, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { menu, notifyChanged, useDataVersion, useTodayKey } from '@/data';
import { setAsideLine } from '@/lib/resolutions';
import { colors, fonts, layout } from '@/theme';

/** Resolutions set aside for this year, with Bring back (App-Resolution-Change, fifth phone). */
export default function NotThisYear() {
  const today = useTodayKey();
  const version = useDataVersion();
  const list = useMemo(() => {
    void version;
    return menu.listResolutions().filter((r) => r.status === 'not_this_year');
  }, [version]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader
          title="Not this year"
          back="Resolutions and habits"
          description="Resolutions you set aside. Their habits and past weeks are kept."
        />
        <View style={{ height: 4 }} />
        {list.length === 0 ? <Text style={styles.empty}>Nothing here yet.</Text> : null}
        {list.map((r) => (
          <View key={r.id} style={styles.row}>
            <View style={{ flexShrink: 1, gap: 2 }}>
              <Text style={styles.name}>{r.name}</Text>
              <Text style={styles.line}>{setAsideLine(r.habits.length, r.set_aside_at)}</Text>
            </View>
            <Pressable
              onPress={() => {
                menu.setResolutionStatus(r.id, 'active', today);
                notifyChanged();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Bring back ${r.name}`}
              style={styles.side}
            >
              <Text style={styles.bring}>Bring back</Text>
            </Pressable>
          </View>
        ))}
        {list.length ? <EndLine /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  name: { fontFamily: fonts.serif500, fontSize: 19, color: colors.ink },
  line: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  bring: { fontFamily: fonts.ui600, fontSize: 14, color: colors.green },
});
