import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PeriodRing, StrengthCircle, TreeRings, trendColour, trendSpoken } from '@/components/ProgressParts';
import { Screen } from '@/components/Screen';
import { Segments } from '@/components/Segments';
import { TopBar } from '@/components/TopBar';
import { useWebKeys } from '@/components/useWebKeys';
import { useWebLayout } from '@/components/useWebLayout';
import { ResolutionProgress } from './[id]';
import { progress, useDataVersion, useTodayKey } from '@/data';
import type { Period, ResolutionRowData } from '@/data/progressRepo';
import { colors, fonts } from '@/theme';

const PERIODS = ['Week', 'Month', 'Year'] as const;

/** Progress (Progress-Tab.png): Week · Month · Year, the rings, and the resolutions. */
export default function Progress() {
  const today = useTodayKey();
  const version = useDataVersion();
  // The switch stays where it was left (also after closing the app).
  const [period, setPeriodState] = useState<Period>(() => progress.getPeriod());
  const setPeriod = (p: Period) => {
    setPeriodState(p);
    progress.savePeriod(p);
  };
  const data = useMemo(() => {
    void version;
    return progress.overview(period, today);
  }, [period, today, version]);
  const unit = period.toLowerCase();
  // Laptop: a resolution opens beside the list; Esc closes it.
  const beside = useWebLayout() === 'laptop';
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = beside && openId && data.resolutions.some((r) => r.id === openId) ? openId : null;
  useWebKeys((a) => {
    if (a !== 'clearFocus' || !shown) return false;
    setOpenId(null);
    return true;
  });

  return (
    <Screen
      asideWide
      aside={shown ? <ResolutionProgress key={shown} id={shown} beside onClose={() => setOpenId(null)} /> : undefined}
    >
      <TopBar title="Progress" />
      <ScrollView
        style={[styles.scroll, beside && styles.scrollBeside]}
        contentContainerStyle={[styles.content, beside && styles.contentBeside]}
        showsVerticalScrollIndicator={false}
      >
        <Segments options={PERIODS} value={period} onChange={setPeriod} variant="switch" accessibilityLabel="Period" />
        <View style={styles.rings}>
          {data.habitRing ? (
            <PeriodRing
              done={data.habitRing.done}
              total={data.habitRing.total}
              colour={data.habitRing.colour}
              label="habit lines"
              labelInside
              name="Habit lines"
            />
          ) : null}
          {data.tree ? <TreeRings weeks={data.tree.weeks} mode={data.tree.mode} radius={data.tree.radius} /> : null}
          <PeriodRing
            done={data.tasksRing.done}
            total={data.tasksRing.total}
            colour={data.tasksRing.colour}
            label="tasks"
            labelInside={period === 'Week'}
            name="Tasks"
          />
        </View>
        {data.hasHabits ? (
          <>
            <Text style={styles.section} accessibilityRole="header">
              Resolutions
            </Text>
            {data.resolutions.map((r) => (
              <ResolutionRow
                key={r.id}
                r={r}
                unit={unit}
                selected={shown === r.id}
                onOpen={() => (beside ? setOpenId(r.id) : router.push(`/progress/${r.id}` as Href))}
              />
            ))}
          </>
        ) : (
          <Text style={styles.empty}>Add a habit in Menu → Resolutions and habits.</Text>
        )}
      </ScrollView>
    </Screen>
  );
}

function ResolutionRow({
  r,
  unit,
  selected,
  onOpen,
}: {
  r: ResolutionRowData;
  unit: string;
  /** Laptop: open beside the list (2 px ink line on the left, design DResolution). */
  selected: boolean;
  onOpen: () => void;
}) {
  const strength = Math.round(r.strength);
  const times = `${r.count} ${r.count === 1 ? 'time' : 'times'} this ${unit}`;
  const spoken = r.paused
    ? `${r.name}, paused, ${times}`
    : `${r.name}, ${r.level}, strength ${strength}, ${trendSpoken(r.trend)}, ${times}`;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={selected ? { selected } : undefined}
      style={({ pressed }) => [styles.row, selected && styles.rowOn, r.paused && styles.paused, pressed && { opacity: 0.6 }]}
    >
      <StrengthCircle strength={r.strength} colour={r.paused ? 'grey' : r.trend.colour} />
      <View style={styles.rowText}>
        <Text style={styles.resName}>{r.name}</Text>
        {r.paused ? (
          <Text style={styles.level}>Paused</Text>
        ) : (
          <Text style={styles.level}>
            {`${r.level} · ${strength} `}
            <Text style={{ color: trendColour(r.trend) }}>{r.trend.arrow}</Text>
          </Text>
        )}
      </View>
      <View style={styles.countCol}>
        <Text style={styles.count}>{r.count}</Text>
        <Text style={styles.countLabel}>{`times this ${unit}`}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  // Laptop: room on the left for the open row's line.
  scrollBeside: { marginLeft: -14 },
  contentBeside: { paddingLeft: 14 },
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
  paused: { opacity: 0.5 },
  rowOn: { borderLeftWidth: 2, borderLeftColor: colors.ink, marginLeft: -14, paddingLeft: 12 },
  rowText: { flex: 1, gap: 2 },
  resName: { fontFamily: fonts.serif500, fontSize: 18, color: colors.ink },
  level: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  countCol: { alignItems: 'flex-end' },
  count: { fontFamily: fonts.ui600, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  countLabel: { fontFamily: fonts.ui400, fontSize: 11, color: colors.mutedStrong },
  empty: {
    paddingTop: 22,
    fontFamily: fonts.ui400,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
  },
});
