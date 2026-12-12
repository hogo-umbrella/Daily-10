// Drawing pieces for Progress (Progress-Tab.png, docs/06-progress.md): the rings with their
// colours, the tree rings, the level bar, the year's week squares and the number cards.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ProgressRing } from '@/components/ProgressRing';
import { colourWords, drawBand, monthBands, yearBands, type Colour, type Trend, type WeekSquare } from '@/lib/progress';
import { colors, fonts, scoreTextColours } from '@/theme';

/** Ring and track colours by the on-schedule / trend colour. Never black or white in a ring. */
export const RING = {
  green: { stroke: colors.green, track: colors.ringTrack },
  orange: { stroke: colors.progressOrange, track: '#F1DFC9' },
  red: { stroke: colors.progressRed, track: '#EDD3CF' },
  /** Paused: no colour. */
  grey: { stroke: colors.fieldBorder, track: colors.cardLine },
} as const;

/** 2392 → "2,392". */
export function formatCount(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** A big ring (160): "12 of 29" in the centre, a small label inside (Week) or under it (Month / Year). */
export function PeriodRing({
  done,
  total,
  colour,
  label,
  labelInside,
  name,
}: {
  done: number;
  total: number;
  colour: Colour;
  label: string;
  labelInside: boolean;
  /** Screen-reader name: "Habit lines" or "Tasks". */
  name: string;
}) {
  const c = RING[colour];
  const text = `${formatCount(done)} of ${formatCount(total)}`;
  return (
    <View style={styles.ringCol}>
      <ProgressRing
        value={total > 0 ? done / total : 0}
        color={c.stroke}
        track={c.track}
        centre={text}
        label={labelInside ? label : undefined}
        accessibilityLabel={`${name}, ${done} of ${total}, ${colourWords(colour)}`}
      />
      {labelInside ? null : <Text style={styles.under}>{label}</Text>}
    </View>
  );
}

const SIZE = 160;
const C = SIZE / 2;

/**
 * Tree rings: the centre is the first week (a filled disc), each next week a band around it,
 * newest outside; 1.5 px gaps (at most 25% of a band). Month: equal bands, weeks to come as a
 * faint dashed outline. Year: bands grow towards the outside; the circle grows with the year.
 */
export function TreeRings({
  weeks,
  mode,
  radius,
}: {
  weeks: { future: boolean; colour: Colour }[];
  mode: 'month' | 'year';
  radius: number;
}) {
  const bands = mode === 'month' ? monthBands(weeks.length, radius) : yearBands(weeks.length, radius);
  const past = weeks.filter((w) => !w.future);
  const counts = { green: 0, orange: 0, red: 0 };
  past.forEach((w) => (counts[w.colour] += 1));
  const parts = [
    counts.green ? `${counts.green} on track` : null,
    counts.orange ? `${counts.orange} a bit behind` : null,
    counts.red ? `${counts.red} behind` : null,
  ].filter(Boolean);
  const last = past[past.length - 1];
  const label =
    `Habit lines, week by week. ${past.length} ${past.length === 1 ? 'week' : 'weeks'}` +
    (parts.length ? `: ${parts.join(', ')}` : '') +
    (last ? `. This week ${colourWords(last.colour)}.` : '.');
  return (
    <View style={styles.ringCol}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.treeBox}>
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          {weeks.map((w, i) => {
            const b = bands[i];
            if (!b) return null;
            // Keys carry the kind: react-native-svg keeps a removed prop (the dash) on a reused circle.
            if (w.future) {
              return (
                <Circle
                  key={`${mode}-future-${i}`}
                  cx={C}
                  cy={C}
                  r={Math.max(0.5, b.outer - 1)}
                  fill="none"
                  stroke={colors.hairline}
                  strokeWidth={1.5}
                  strokeDasharray="3 4"
                />
              );
            }
            const d = drawBand(b, i);
            const fill = RING[w.colour].stroke;
            if (d.kind === 'disc') return <Circle key={`${mode}-disc-${i}`} cx={C} cy={C} r={Math.max(0.3, d.r)} fill={fill} />;
            if (d.width <= 0) return null;
            return <Circle key={`${mode}-ring-${i}`} cx={C} cy={C} r={d.r} fill="none" stroke={fill} strokeWidth={d.width} />;
          })}
        </Svg>
      </View>
      <Text style={styles.under}>habit lines, week by week</Text>
    </View>
  );
}

/** Small strength circle (40) in the trend colour. */
export function StrengthCircle({ strength, colour }: { strength: number; colour: Colour | 'grey' }) {
  const c = RING[colour];
  return <ProgressRing value={strength / 100} size={40} stroke={5} color={c.stroke} track={c.track} />;
}

/** Colour of the trend arrow (text: the darker orange on the website). */
export function trendColour(t: Trend): string {
  return scoreTextColours[t.colour];
}

/** Spoken trend words. */
export function trendSpoken(t: Trend): string {
  if (t.downWeeks === 2) return 'lower two weeks in a row';
  if (t.downWeeks === 1) return 'a little lower than last week';
  return t.arrow === '→' ? 'holding' : 'getting stronger';
}

// ---------- resolution screen ----------

const LEVEL_SEGMENTS = [
  { from: 0, to: 25, color: colors.ringTrack },
  { from: 25, to: 50, color: colors.lightGreen },
  { from: 50, to: 80, color: '#6F8C74' },
  { from: 80, to: 100, color: colors.green },
];

/** Starting · Building · Steady · Second nature, with a marker at today's strength. */
export function LevelBar({ strength, label }: { strength: number; label: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(strength)));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={styles.levelLabels}>
        {['Starting', 'Building', 'Steady', 'Second nature'].map((l) => (
          <Text key={l} style={styles.levelLabel}>
            {l}
          </Text>
        ))}
      </View>
      <View style={styles.levelTrack}>
        {LEVEL_SEGMENTS.map((s, i) => (
          <View
            key={s.from}
            style={{
              width: `${s.to - s.from}%`,
              backgroundColor: s.color,
              borderTopLeftRadius: i === 0 ? 5 : 0,
              borderBottomLeftRadius: i === 0 ? 5 : 0,
              borderTopRightRadius: i === 3 ? 5 : 0,
              borderBottomRightRadius: i === 3 ? 5 : 0,
            }}
          />
        ))}
        <View style={[styles.marker, { left: `${pct}%` }]} />
      </View>
    </View>
  );
}

/** One square per week, a row per quarter. */
export function WeekGrid({
  quarters,
  size,
  label,
}: {
  quarters: { label: string; squares: { monday: string; square: WeekSquare }[] }[];
  size: number;
  label: string;
}) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: 6 }}>
      {quarters.map((q) => (
        <View key={q.label} style={styles.quarter}>
          <Text style={styles.quarterLabel}>{q.label}</Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {q.squares.map((s) => (
              <View key={s.monday} style={[{ width: size, height: size, borderRadius: 4 }, squareStyle(s.square)]} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function squareStyle(s: WeekSquare) {
  switch (s) {
    case 'green':
      return { backgroundColor: colors.green };
    case 'partly':
      return { backgroundColor: colors.lightGreen };
    case 'empty':
      return { borderWidth: 1, borderColor: colors.hairline };
    case 'future':
      return { borderWidth: 1, borderColor: colors.hairline, borderStyle: 'dashed' as const };
    default:
      return null;
  }
}

export function Legend() {
  const item = (style: object, text: string) => (
    <View style={styles.legendItem}>
      <View style={[{ width: 10, height: 10, borderRadius: 3 }, style]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
  return (
    <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {item({ backgroundColor: colors.green }, 'done')}
      {item({ backgroundColor: colors.lightGreen }, 'partly done')}
      {item({ borderWidth: 1, borderColor: colors.hairline }, 'not done')}
    </View>
  );
}

export function NumberCard({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <View style={styles.card} accessible accessibilityLabel={`${label}: ${value} ${unit}`}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={styles.cardValueRow}>
        <Text style={styles.cardValue}>{formatCount(value)}</Text>
        <Text style={styles.cardUnit}>{` ${unit}`}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ringCol: { alignItems: 'center', gap: 8 },
  treeBox: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  under: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  levelLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10 },
  levelLabel: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  levelTrack: { height: 10, flexDirection: 'row' },
  marker: {
    position: 'absolute',
    top: -4,
    marginLeft: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.card,
    borderWidth: 3,
    borderColor: colors.ink,
  },
  quarter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quarterLabel: { width: 58, fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingVertical: 16,
    paddingHorizontal: 14,
    shadowColor: colors.hairline,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 1,
  },
  cardLabel: { fontFamily: fonts.ui400, fontSize: 12, color: colors.mutedStrong },
  cardValueRow: { paddingTop: 8 },
  cardValue: { fontFamily: fonts.serif500, fontSize: 30, color: colors.ink },
  cardUnit: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
});
