import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

/** Small birthday cake (feedback round 1, item 6). */
export function CakeIcon({ size = 16, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Line x1={8} y1={2.5} x2={8} y2={5.5} stroke={color} strokeWidth={1.4} strokeLinecap="round" />
      <Rect x={3} y={6.5} width={10} height={3.5} rx={1} stroke={color} strokeWidth={1.4} />
      <Rect x={2} y={10} width={12} height={4} rx={1} stroke={color} strokeWidth={1.4} />
    </Svg>
  );
}

/** Small (i) in a circle (feedback round 1, item 6). */
export function InfoIcon({ size = 16, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Circle cx={8} cy={8} r={6.6} stroke={color} strokeWidth={1.4} />
      <Line x1={8} y1={7.2} x2={8} y2={11.4} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M8 4.4 a0.9 0.9 0 1 0 0.01 0" fill={color} stroke={color} strokeWidth={0.6} />
    </Svg>
  );
}
