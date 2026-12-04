import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen } from '@/components/Screen';
import { Segments } from '@/components/Segments';
import { TopBar } from '@/components/TopBar';
import { colors, fonts } from '@/theme';

// Placeholder content from Progress-Tab.png (Week). Real calculations come in Phase 8.
const PERIODS = ['Week', 'Month', 'Year'] as const;
type Period = (typeof PERIODS)[number];

const RESOLUTIONS = [
  { name: 'Move', level: 'Steady', strength: 70, up: true, color: colors.green, count: 4 },
  { name: 'Eat healthy', level: 'Second nature', strength: 84, up: true, color: colors.green, count: 3 },
  { name: 'Sleep', level: 'Building', strength: 48, up: false, color: colors.progressOrange, count: 3 },
  { name: 'Reading', level: 'Building', strength: 41, up: false, color: colors.progressRed, count: 2 },
];

export default function Progress() {
  const [period, setPeriod] = useState<Period>('Week');
  const unit = period.toLowerCase();
  return (
    <Screen>
      <TopBar title="Progress" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Segments
          options={PERIODS}
          value={period}
          onChange={setPeriod}
          variant="switch"
          accessibilityLabel="Period"
        />
        <View style={styles.rings}>
          <ProgressRing
            value={12 / 29}
            centre="12 of 29"
            label="habit lines"
            accessibilityLabel="12 of 29 habit lines"
          />
          <ProgressRing
            value={18 / 46}
            centre="18 of 46"
            label="tasks"
            accessibilityLabel="18 of 46 tasks"
          />
        </View>
        <Text style={styles.section}>Resolutions</Text>
        {RESOLUTIONS.map((r) => (
          <View key={r.name} style={styles.row}>
            <ProgressRing value={r.strength / 100} size={40} stroke={5} color={r.color} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.resName}>{r.name}</Text>
              <Text style={styles.level}>
                {`${r.level} · ${r.strength} `}
                <Text style={{ color: r.color }}>{r.up ? '↑' : '↘'}</Text>
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.count}>{r.count}</Text>
              <Text style={styles.countLabel}>{`times this ${unit}`}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingTop: 6, paddingBottom: 24 },
  rings: { flexDirection: 'row', justifyContent: 'center', gap: 22, paddingTop: 18, paddingBottom: 6 },
  section: {
    fontFamily: fonts.ui600,
    fontSize: 13,
    color: colors.mutedStrong,
    paddingTop: 22,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    borderTopWidth: 1,
    borderTopColor: colors.cardLine,
  },
  resName: { fontFamily: fonts.serif500, fontSize: 18, color: colors.ink },
  level: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  count: { fontFamily: fonts.ui600, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  countLabel: { fontFamily: fonts.ui400, fontSize: 11, color: colors.mutedStrong },
});
