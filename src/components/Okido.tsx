// Okido's four forms (docs/09-okido.md): the line, the toast icon, the panel and large 3D.
// Build once, reuse everywhere. Values come from okido-package/design-tokens.json.
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { accessibilityLabelFor, drawnSize, isFlat, type OkidoMood } from '@/lib/okido';
import { colors, fonts } from '@/theme';

const FLAT: Record<OkidoMood | 'calmTile', ImageSourcePropType> = {
  calm: require('../../assets/okido/flat/calm.png'),
  calmTile: require('../../assets/okido/flat/calm-tile.png'),
  happy: require('../../assets/okido/flat/happy.png'),
  alert: require('../../assets/okido/flat/alert.png'),
  fedup: require('../../assets/okido/flat/fedup.png'),
  unimpressed: require('../../assets/okido/flat/unimpressed.png'),
  sad: require('../../assets/okido/flat/sad.png'),
};

const THREE_D: Record<OkidoMood, ImageSourcePropType> = {
  calm: require('../../assets/okido/3d/calm.png'),
  happy: require('../../assets/okido/3d/happy.png'),
  alert: require('../../assets/okido/3d/alert.png'),
  fedup: require('../../assets/okido/3d/fedup.png'),
  unimpressed: require('../../assets/okido/3d/unimpressed.png'),
  sad: require('../../assets/okido/3d/sad.png'),
};

const OK = {
  lineText: '#3A352E',
  action: '#34503A',
  subtext: '#4B453C',
};

type ImageProps = {
  mood: OkidoMood;
  /** The named size in points. Below 96 the flat character is used, from 96 the 3D one. */
  size: number;
  /** The calm flat character is card white: on light surfaces it sits on a dark tile. */
  onDark?: boolean;
  /** Hide from screen readers when the sentence beside it already says everything. */
  decorative?: boolean;
  /** Use the 3D character below 96 points, where okido-lines.json asks for it (A8, 92 pt). */
  force3d?: boolean;
};

/** One Okido image, in the right version and drawn size. */
export function OkidoImage({ mood, size, onDark, decorative, force3d }: ImageProps) {
  const flat = !force3d && isFlat(size);
  const tile = flat && mood === 'calm' && !onDark;
  const source = flat ? (tile ? FLAT.calmTile : FLAT[mood]) : THREE_D[mood];
  const drawn = flat ? drawnSize(size, { tile }) : size;
  return (
    <Image
      source={source}
      style={{ width: drawn, height: drawn }}
      resizeMode="contain"
      accessible={!decorative}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : accessibilityLabelFor(mood)}
    />
  );
}

type LineProps = {
  mood: OkidoMood;
  /** Already filled in and within the limit (fillLine in lib/okido). */
  text: string;
  action?: { label: string; onPress: () => void };
  /** A small × after the action (the front-burner nudge): hides the line for today. */
  onHide?: () => void;
};

/**
 * Form 1, the line: one row under the Today card or above a list on Later.
 * The character sits in a 30 point column; the sentence starts 43 points from the card's
 * left edge, where the task text in the card starts. Never wraps.
 */
export function OkidoLine({ mood, text, action, onHide }: LineProps) {
  return (
    <View style={line.row}>
      <View style={line.icon}>
        {mood === 'calm' ? <OkidoImage mood="calm" size={28} decorative /> : <OkidoImage mood={mood} size={30} decorative />}
      </View>
      <Text style={line.text} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.3}>
        {text}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          hitSlop={{ top: 6, bottom: 6 }}
          style={({ pressed }) => [line.action, pressed && { opacity: 0.6 }]}
        >
          <Text style={line.actionText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
      {onHide ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide for today"
          onPress={onHide}
          style={({ pressed }) => [line.hide, pressed && { opacity: 0.6 }]}
        >
          <Text style={line.hideText} maxFontSizeMultiplier={1.3}>
            ×
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const line = StyleSheet.create({
  row: { marginTop: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  icon: { width: 30, alignItems: 'center', justifyContent: 'center', marginRight: 13, overflow: 'visible' },
  text: { flex: 1, fontFamily: fonts.serif400, fontSize: 16, color: OK.lineText },
  action: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  actionText: { fontFamily: fonts.ui600, fontSize: 14, color: OK.action },
  hide: { width: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center', marginRight: -4 },
  hideText: { fontFamily: fonts.ui400, fontSize: 18, color: colors.muted },
});

/** Form 2, the toast: the flat character at 40 points, on the toast's dark background. */
export function OkidoToastIcon({ mood }: { mood: OkidoMood }) {
  return <OkidoImage mood={mood} size={40} onDark decorative />;
}

type PanelButton = { label: string; onPress: () => void };
type PanelProps = {
  mood: OkidoMood;
  text: string;
  primary: PanelButton;
  secondary: PanelButton;
};

/** Form 3, the panel: a small box inside a sheet or dialog the user already opened. The primary button is on the left (07, 08). */
export function OkidoPanel({ mood, text, primary, secondary }: PanelProps) {
  return (
    <View style={panel.box}>
      <View style={panel.top}>
        <OkidoImage mood={mood} size={34} decorative />
        <Text style={panel.text} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {text}
        </Text>
      </View>
      <View style={panel.buttons}>
        <Pressable
          accessibilityRole="button"
          onPress={primary.onPress}
          style={({ pressed }) => [panel.button, panel.primary, pressed && { opacity: 0.85 }]}
        >
          <Text style={[panel.buttonText, { color: colors.card }]} maxFontSizeMultiplier={1.3}>
            {primary.label}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={secondary.onPress}
          style={({ pressed }) => [panel.button, panel.secondary, pressed && { opacity: 0.7 }]}
        >
          <Text style={[panel.buttonText, { color: colors.ink }]} maxFontSizeMultiplier={1.3}>
            {secondary.label}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const panel = StyleSheet.create({
  box: { backgroundColor: colors.card, borderRadius: 10, padding: 14, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, fontFamily: fonts.serif400, fontSize: 17, color: colors.ink },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.ink },
  secondary: { borderWidth: 1, borderColor: colors.ink },
  buttonText: { fontFamily: fonts.ui600, fontSize: 15 },
});

type LargeProps = {
  mood: OkidoMood;
  /** Size in points, from okido-lines.json (size_pt). 96 or more. */
  size: number;
  title: string;
  subtext?: string;
  /** The next step comes first in an empty list: shown as a button under the text. */
  children?: ReactNode;
  /** 'column' centres everything (empty lists); 'row' puts Okido left of the text. */
  layout?: 'column' | 'row';
  titleSize?: number;
};

/** Form 4, large in 3D: for empty lists and finished things. */
export function OkidoLarge({ mood, size, title, subtext, children, layout = 'column', titleSize = 26 }: LargeProps) {
  const row = layout === 'row';
  return (
    <View style={[large.wrap, row && large.row]}>
      <OkidoImage mood={mood} size={size} decorative />
      <View style={[large.texts, row && large.textsRow]}>
        <Text accessibilityRole="header" style={[large.title, { fontSize: titleSize }, !row && large.center]}>
          {title}
        </Text>
        {subtext ? <Text style={[large.sub, !row && large.center]}>{subtext}</Text> : null}
        {children}
      </View>
    </View>
  );
}

const large = StyleSheet.create({
  wrap: { alignItems: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  texts: { alignItems: 'center', gap: 6 },
  textsRow: { flex: 1, alignItems: 'flex-start' },
  title: { fontFamily: fonts.serif400, color: colors.ink },
  sub: { fontFamily: fonts.ui400, fontSize: 15, lineHeight: 22, color: OK.subtext },
  center: { textAlign: 'center' },
});
