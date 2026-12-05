import { View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { colors, fonts } from '@/theme';

type Props = {
  /** 0..1 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  /** Empty part of the ring (ring-track, or a tint of orange / red). */
  track?: string;
  centre?: string;
  label?: string;
  accessibilityLabel?: string;
};

/** Progress ring: track ring-track, round cap, starts at 12 o'clock. */
export function ProgressRing({
  value,
  size = 160,
  stroke = 18,
  color = colors.green,
  track = colors.ringTrack,
  centre,
  label,
  accessibilityLabel,
}: Props) {
  const c = size / 2;
  const r = c - stroke / 2 - (size >= 100 ? 5 : 1.5);
  const circ = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {v > 0 ? (
          <Circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={circ * (1 - v)}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
        {centre ? (
          <SvgText
            x={c}
            y={c + 6}
            textAnchor="middle"
            fontFamily={fonts.ui600}
            fontSize={16}
            fill={colors.ink}
          >
            {centre}
          </SvgText>
        ) : null}
        {label ? (
          <SvgText
            x={c}
            y={c + 23}
            textAnchor="middle"
            fontFamily={fonts.ui400}
            fontSize={11}
            fill={colors.mutedStrong}
          >
            {label}
          </SvgText>
        ) : null}
      </Svg>
    </View>
  );
}
