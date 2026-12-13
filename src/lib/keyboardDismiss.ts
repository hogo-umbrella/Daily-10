/**
 * When scrolling Today closes the keyboard. iPhone: with the finger (interactive). Android: on a drag.
 * Website: never. react-native-web closes the field on every scroll event, also the page's own
 * scroll that keeps "+ Add a task" in view under a full card, so the field closed right after a click.
 */
export function keyboardDismissModeFor(os: string): 'interactive' | 'on-drag' | 'none' {
  if (os === 'ios') return 'interactive';
  if (os === 'web') return 'none';
  return 'on-drag';
}
