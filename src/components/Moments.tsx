// Moments on Today (Progress-Moments.png): the two-second dark bar after ticking a habit line,
// and the green milestone card shown once with "Nice". Quiet: no sound, no confetti.
// Okido (A2, 3, 6): the bar carries the flat Okido in place of the green circle with the tick.
import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import type { OkidoMood } from '@/lib/okido';
import { MOMENT_MS } from '@/lib/progress';
import { OkidoImage, OkidoToastIcon } from './Okido';
import { colors, fonts } from '@/theme';

/** mood: Okido in the bar (happy after a tick, calm after setting a repeat). */
export type Moment = { key: number; title: string; sub: string; mood?: OkidoMood };

/** "Move · 87 times this year" / "Strength 70 → 71", for two seconds. */
export function MomentBar({ moment, reduced, onDone }: { moment: Moment; reduced: boolean; onDone: () => void }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${moment.title}. ${moment.sub}.`);
    const t = setTimeout(onDone, MOMENT_MS);
    return () => clearTimeout(t);
  }, [moment, onDone]);
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(180)}
      exiting={reduced ? undefined : FadeOut.duration(220)}
      style={styles.bar}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* The 48 pt image has built-in margin: it may overlap the padding, so the bar keeps its height. */}
      <View style={styles.okido}>
        <OkidoToastIcon mood={moment.mood ?? 'happy'} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title} numberOfLines={1}>
          {moment.title}
        </Text>
        <Text style={styles.sub}>{moment.sub}</Text>
      </View>
    </Animated.View>
  );
}

/** Small tree rings in paper colour, the last ring faint (from the design). */
function RingsIcon() {
  const r = [3.78, 6.94, 10.1, 13.26, 16.42];
  return (
    <Svg width={44} height={44} viewBox="0 0 44 44">
      {r.map((x, i) => (
        <Circle
          key={x}
          cx={22}
          cy={22}
          r={x}
          fill="none"
          stroke={colors.bg}
          strokeOpacity={i === r.length - 1 ? 0.25 : 0.93}
          strokeWidth={2.83}
        />
      ))}
      <Circle cx={22} cy={22} r={1.8} fill={colors.bg} />
    </Svg>
  );
}

/** A real milestone, once: green card on top of Today, "Nice" closes it for good. */
export function MilestoneCard({
  name,
  title,
  sub,
  onNice,
}: {
  name: string;
  title: string;
  sub: string;
  onNice: () => void;
}) {
  return (
    <View style={styles.card} accessibilityRole="summary">
      {/* Okido A8: the 3D happy Okido at the top right of the card (04-other-moments, phone 4). */}
      <View style={styles.okidoCorner} pointerEvents="none">
        <OkidoImage mood="happy" size={92} force3d decorative />
      </View>
      <View style={styles.besideOkido}>
        <View style={styles.cardHead} accessible accessibilityLabel={name}>
          <RingsIcon />
          <Text style={styles.cardName}>{name}</Text>
        </View>
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      <Text style={styles.cardSub}>{sub}</Text>
      <View style={{ flexDirection: 'row', paddingTop: 4 }}>
        <Pressable
          onPress={onNice}
          accessibilityRole="button"
          accessibilityLabel="Nice"
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => [styles.nice, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.niceText}>Nice</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.ink,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 8,
  },
  okido: { marginVertical: -6 },
  title: { fontFamily: fonts.ui600, fontSize: 15, color: colors.bg },
  sub: { fontFamily: fonts.ui400, fontSize: 13, color: colors.bg, opacity: 0.75 },
  card: { backgroundColor: colors.green, borderRadius: 10, padding: 18, gap: 10 },
  okidoCorner: { position: 'absolute', top: 8, right: 10 },
  besideOkido: { gap: 10, paddingRight: 86 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardName: { fontFamily: fonts.ui400, fontSize: 13, color: colors.bg, opacity: 0.85 },
  cardTitle: { fontFamily: fonts.serif500, fontSize: 22, lineHeight: 27.5, color: colors.bg },
  cardSub: { fontFamily: fonts.ui400, fontSize: 13, color: colors.bg, opacity: 0.85 },
  nice: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.bg,
    justifyContent: 'center',
  },
  niceText: { fontFamily: fonts.ui600, fontSize: 14, color: colors.green },
});
