// Design tokens for Daily 10. Source of truth: design/tokens.json and docs/02-design-system.md.
import { Platform } from 'react-native';
import tokens from '../../design/tokens.json';

export const colors = {
  ...tokens.color,
  /** Faint "Add a task" text on the first empty card line. */
  placeholder: '#787063',
  /** Circle border on empty card lines. */
  emptyRing: '#B9B1A2',
  /** Soft paragraph text used in Newsreader notes (design source). */
  note: '#3A352E',
  /** Handwriting ink on the welcome card (design source only). */
  handInk: '#1F2F55',
  handInkDone: '#6B7388',
  /** Background behind the stacked boards in the design files; used for dimming. */
  dim: 'rgba(37,34,29,0.45)',
  /** Feedback round 1: picked day in a calendar, and the (i) of a "Good to know". */
  pickGreen: '#2F4A3A',
  /** Feedback round 1: "Good to know" box and the band between two picked days. */
  goodToKnow: '#DDE6DD',
} as const;

/**
 * Font family names as registered with expo-font in src/app/_layout.tsx.
 * On iOS a custom font needs one family per weight, so use these instead of fontWeight.
 */
export const fonts = {
  ui400: 'InstrumentSans_400Regular',
  ui500: 'InstrumentSans_500Medium',
  ui600: 'InstrumentSans_600SemiBold',
  serif400: 'Newsreader_400Regular',
  serif500: 'Newsreader_500Medium',
  hand500: 'Caveat_500Medium',
  hand600: 'Caveat_600SemiBold',
} as const;

export const size = tokens.size;
export const layout = {
  ...tokens.layout,
  frameWidth: tokens.layout.frame[0],
  frameHeight: tokens.layout.frame[1],
  /** A line on the Today card: 56 high (owner change, 5 Dec 2026; was 52, then 60 — 56 leaves room for "+ Add a task" under a full card with a birthday box). Other rows stay 52. */
  cardRow: 56,
};
export const rules = tokens.rules;

/**
 * Later screen spacing (feedback round 1, item 3): one set for Next, Someday and Projects,
 * on an 8-point grid. titleToTabs is measured from the bottom of the word "Later".
 */
export const LATER_SPACING = {
  titleToTabs: 24,
  tabsToAdd: 24,
  addToContent: 32,
  emptyHeadingToBody: 8,
  tabHeight: 44,
  tabGap: 8,
  addHeight: 52,
} as const;

/** Soft card shadow: 0 12 28 rgba(60,40,20,0.14). */
export const cardShadow = {
  shadowColor: 'rgb(60,40,20)',
  shadowOffset: { width: 0, height: 12 },
  shadowOpacity: 0.14,
  shadowRadius: 14,
  elevation: 6,
} as const;

/** Common text styles. */
export const type = {
  title: { fontFamily: fonts.serif500, fontSize: size.title, color: colors.ink },
  body: { fontFamily: fonts.ui400, fontSize: size.body, color: colors.ink },
  bodyStrong: { fontFamily: fonts.ui600, fontSize: size.body, color: colors.ink },
  label: { fontFamily: fonts.ui400, fontSize: size.label, color: colors.mutedStrong },
  small: { fontFamily: fonts.ui400, fontSize: size.small, color: colors.muted },
  cardLabel: {
    fontFamily: fonts.ui600,
    fontSize: size.cardLabel,
    letterSpacing: size.cardLabel * 0.14,
    textTransform: 'uppercase' as const,
    color: colors.ink,
  },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
} as const;

/** Ring colours by the on-schedule rule (Progress and the weekly review only). */
export const scoreColours = {
  green: colors.green,
  orange: colors.progressOrange,
  red: colors.progressRed,
} as const;

/**
 * The same colours for text. On the website orange text is a little darker, for contrast on the
 * cream background (owner's web decision, 12 Dec 2026); rings keep the normal orange.
 */
export const scoreTextColours = {
  ...scoreColours,
  orange: Platform.OS === 'web' ? '#95591C' : colors.progressOrange,
} as const;
