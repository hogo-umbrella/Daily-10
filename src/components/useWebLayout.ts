import { Platform, useWindowDimensions } from 'react-native';

/**
 * Website layouts (design canvas, page "Laptop and tablet (all screens)"):
 * - phone: under 760 wide, exactly the iPhone app (tab bar at the bottom);
 * - tablet: a 200 wide sidebar and one 440 wide column;
 * - laptop: from 1120 wide, room beside the column (Today shows Next, the Menu shows a screen).
 * The phone app is always 'phone'.
 */
export type WebLayout = 'phone' | 'tablet' | 'laptop';

export const WIDE_FROM = 760;
export const LAPTOP_FROM = 1120;
/** Sheets become a centred dialog from this width (design: "below 700 px it is the bottom sheet"). */
export const DIALOG_FROM = 700;

export function webLayoutFor(os: string, width: number): WebLayout {
  if (os !== 'web' || width < WIDE_FROM) return 'phone';
  return width >= LAPTOP_FROM ? 'laptop' : 'tablet';
}

export function useWebLayout(): WebLayout {
  const { width } = useWindowDimensions();
  return webLayoutFor(Platform.OS, width);
}

/** True when sheets show as a centred dialog (website, 700 wide or more). */
export function useDialogSheets(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DIALOG_FROM;
}

/** Column sizes on the wide website. */
export const WIDE = {
  sidebar: 200,
  column: 440,
  gap: 56,
  aside: 340,
  padTop: 44,
} as const;
