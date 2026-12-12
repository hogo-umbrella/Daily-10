import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Legend, LevelBar, NumberCard, trendColour, trendSpoken, WeekGrid } from '@/components/ProgressParts';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { progress, useDataVersion, useTodayKey } from '@/data';
import { colors, fonts, layout } from '@/theme';

/** Tap a resolution (Progress-Tab.png, fourth phone): level, the year week by week, runs. */
export default function ResolutionProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ResolutionProgress id={id} onClose={() => router.back()} />;
}

/** Website on a laptop: the resolution beside the list, with × to close (design DResolution). */
function Beside({ children }: { children: ReactNode }) {
  return <View style={styles.beside}>{children}</View>;
}

export function ResolutionProgress({ id, onClose, beside = false }: { id?: string; onClose: () => void; beside?: boolean }) {
  const today = useTodayKey();
  const version = useDataVersion();
  const { width } = useWindowDimensions();
  const d = useMemo(() => {
    void version;
    return id ? progress.resolutionDetail(id, today) : null;
  }, [id, today, version]);

  const Outer = beside ? Beside : Screen;
  if (!d) {
    return <Outer>{beside ? null : <TopBar back={{ label: 'Progress', onPress: onClose }} right="none" />}</Outer>;
  }

  // 13 squares of 18 fit a row; a 53-week year has a row of 14, so the squares shrink a little.
  const most = Math.max(...d.quarters.map((q) => q.squares.length));
  const room = Math.min(width - 2 * layout.padX, 440) - 58 - 10;
  const size = Math.min(18, Math.floor((room - (most - 1) * 4) / most));
  const counts = { green: 0, partly: 0, empty: 0 };
  d.quarters.forEach((q) =>
    q.squares.forEach((s) => {
      if (s.square === 'green' || s.square === 'partly' || s.square === 'empty') counts[s.square] += 1;
    }),
  );
  const gridLabel = `${d.year}, every week: ${counts.green} done, ${counts.partly} partly done, ${counts.empty} not done.`;

  return (
    <Outer>
      {beside ? null : <TopBar back={{ label: 'Progress', onPress: onClose }} right="none" />}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, beside && styles.titleBeside]} accessibilityRole="header">
            {d.name}
          </Text>
          {beside ? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={`Close ${d.name}`}
              style={({ hovered }: { hovered?: boolean }) => [styles.close, hovered && styles.closeHover]}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          ) : null}
        </View>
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
    </Outer>
  );
}

const styles = StyleSheet.create({
  beside: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  titleBeside: { flexShrink: 1, fontSize: 28, paddingTop: 0, minHeight: layout.topBar, lineHeight: layout.topBar },
  close: { width: 36, height: 36, marginTop: 4, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  closeHover: { backgroundColor: colors.card },
  closeText: { fontFamily: fonts.ui400, fontSize: 22, lineHeight: 24, color: colors.ink },
  content: { paddingBottom: 32 },
  title: { flexShrink: 1, fontFamily: fonts.serif500, fontSize: 34, color: colors.ink, paddingTop: 14 },
  sub: { fontFamily: fonts.ui400, fontSize: 15, color: colors.mutedStrong, paddingTop: 2 },
  line: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, paddingTop: 12 },
  yearTitle: { fontFamily: fonts.ui600, fontSize: 14, color: colors.ink, paddingBottom: 14 },
  cards: { flexDirection: 'row', gap: 10 },
});
