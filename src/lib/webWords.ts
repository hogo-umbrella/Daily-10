// Website: a mouse clicks where a finger taps, so help texts say "click" there.

/** "Tap a step" → "Click a step", "tap ×" → "click ×" (only when `web`). */
export function clickWords(text: string, web: boolean): string {
  if (!web) return text;
  return text.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');
}
