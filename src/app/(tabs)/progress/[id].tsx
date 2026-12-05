import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Legend, LevelBar, NumberCard, trendColour, trendSpoken, WeekGrid } from '@/components/ProgressParts';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { progress, useDataVersion, useTodayKey } from '@/data';
import { colors, fonts, layout } from '@/theme';

/** Tap a resolution (Progress-Tab.png, fourth phone): level, the year week by week, runs. */
export default function ResolutionProgress() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useTodayKey();
  const version = useDataVersion();
  const { width } = useWindowDimensions();
  const d = useMemo(() => {
    void version;
    return id ? progress.resolutionDetail(id, today) : null;
  }, [id, today, version]);

  if (!d) {
    return (
      <Screen>
        <TopBar back={{ label: 'Progress' }} right="none" />
      </Screen>
    );
  }

  // 13 squares of 18 fit a row; a 53-week year has a row of 14, so the squares shrink a little.
  const most = Math.max(...d.quarters.map((q) => q.squares.length));
  const room = width - 2 * layout.padX - 58 - 10;
  const size = Math.min(18, Math.floor((room - (most - 1) * 4) / most));
  const counts = { green: 0, partly: 0, empty: 0 };
  d.quarters.forEach((q) =>
    q.squares.forEach((s) => {
      if (s.square === 'green' || s.square === 'partly' || s.square === 'empty') counts[s.square] += 1;
    }),
  );
  const gridLabel = `${d.year}, every week: ${counts.green} done, ${counts.partly} partly done, ${counts.empty} not done.`;

  return (
    <Screen>
      <TopBar back={{ label: 'Progress' }} right="none" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">
          {d.name}
        </Text>
        {d.paused ? (
          <Text style={styles.sub}>Paused</Text>
        ) : (
          <Text style={styles.sub} accessibilityLabel={`${d.level}, ${trendSpoken(d.trend)}`}>
            {`${d.words} `}
            <Text style={{ color: trendColour(d.trend) }}>{d.trend.arrow}</Text>
          </Text>
        )}
        <View style={{ height: 30 }} />
        <LevelBar strength={d.strength} label={`Level ${d.level}. ${d.line}`} />
        <Text style={styles.line}>{d.line}</Text>
        <View style={{ height: 36 }} />
        <Text style={styles.yearTitle}>{`${d.year}, every week`}</Text>
        <WeekGrid quarters={d.quarters} size={size} label={gridLabel} />
        <View style={{ height: 16 }} />
        <Legend />
        <View style={{ height: 36 }} />
        <View style={styles.cards}>
          <NumberCard label={`Done in ${d.year}`} value={d.doneInYear} unit={d.doneInYear === 1 ? 'time' : 'times'} />
          <NumberCard label="Current run" value={d.currentRun} unit={d.currentRun === 1 ? 'week' : 'weeks'} />
          <NumberCard label="Best run" value={d.bestRun} unit={d.bestRun === 1 ? 'week' : 'weeks'} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32 },
  title: { fontFamily: fonts.serif500, fontSize: 34, color: colors.ink, paddingTop: 14 },
  sub: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong, paddingTop: 2 },
  line: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, paddingTop: 12 },
  yearTitle: { fontFamily: fonts.ui600, fontSize: 14, color: colors.ink, paddingBottom: 14 },
  cards: { flexDirection: 'row', gap: 10 },
});
