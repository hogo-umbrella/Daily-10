import { StyleSheet, Text, View } from 'react-native';
import { OkidoImage } from '@/components/Okido';
import { colors, fonts } from '@/theme';

// Sample lines in handwriting, from design/source/Flow-01-Welcome.dc.html.
const LINES: { t: string; done?: boolean; bold?: boolean }[] = [
  { t: 'Highlight: Kitchen quote', bold: true },
  { t: '7-minute workout', done: true },
  { t: 'Padel 18:00', done: true },
  { t: 'Eat healthy' },
  { t: 'Slides for Friday' },
  { t: 'Read 20 min' },
  { t: 'In bed at 22:00' },
  { t: '' },
  { t: '' },
  { t: '' },
];

/** The tilted stack of paper cards on the Welcome screen (decorative). */
export function WelcomeCardStack() {
  return (
    <View
      style={styles.stage}
      accessible
      accessibilityRole="image"
      accessibilityLabel="A paper day card with ten lines, with Okido standing beside it"
    >
      <View style={[styles.back, styles.someday]} />
      <View style={[styles.back, styles.next]} />
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.today}>Today</Text>
          <Text style={styles.date}>Mon 4 Jan</Text>
        </View>
        {LINES.map((l, i) => (
          <View key={i} style={styles.line}>
            <View style={[styles.dot, l.done && styles.dotDone]} />
            <Text
              style={[
                styles.hand,
                l.bold && styles.handBold,
                l.done && styles.handDone,
              ]}
            >
              {l.t}
            </Text>
          </View>
        ))}
      </View>
      {/* Okido, calm, in 3D at the bottom right of the stack (okido-lines.json A9, 150 pt). */}
      <View style={styles.okido} pointerEvents="none">
        <OkidoImage mood="calm" size={150} decorative />
      </View>
    </View>
  );
}

const W = 268;

const styles = StyleSheet.create({
  stage: { width: 390, height: 420, alignSelf: 'center' },
  okido: { position: 'absolute', left: 222, top: 276 },
  back: {
    position: 'absolute',
    width: W,
    height: 380,
    borderRadius: 5,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 11,
    elevation: 4,
  },
  someday: {
    left: 72,
    top: 6,
    backgroundColor: colors.someday,
    transform: [{ rotate: '5deg' }],
    shadowOpacity: 0.18,
  },
  next: {
    left: 56,
    top: 8,
    backgroundColor: colors.next,
    transform: [{ rotate: '-4deg' }],
    shadowOpacity: 0.16,
  },
  card: {
    position: 'absolute',
    left: 61,
    top: 10,
    width: W,
    backgroundColor: colors.card,
    borderRadius: 5,
    paddingTop: 18,
    paddingRight: 8,
    paddingBottom: 6,
    paddingLeft: 22,
    transform: [{ rotate: '-1deg' }],
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.22,
    shadowRadius: 17,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingRight: 14,
    paddingBottom: 10,
  },
  today: {
    fontFamily: fonts.ui600,
    fontSize: 11,
    letterSpacing: 11 * 0.14,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  date: { fontFamily: fonts.hand500, fontSize: 20, lineHeight: 20, color: colors.handInk },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    height: 34,
    marginLeft: -22,
    marginRight: -8,
    paddingLeft: 22,
    paddingRight: 8,
    borderTopWidth: 1,
    borderTopColor: colors.cardLine,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.muted,
    backgroundColor: colors.card,
  },
  dotDone: { backgroundColor: colors.handInk },
  hand: { fontFamily: fonts.hand500, fontSize: 21, color: colors.handInk, flexShrink: 1 },
  handBold: { fontFamily: fonts.hand600 },
  handDone: {
    color: colors.handInkDone,
    textDecorationLine: 'line-through',
    textDecorationColor: colors.handInkDone,
  },
});
