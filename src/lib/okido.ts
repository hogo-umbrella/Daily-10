// Okido, the helper character (okido-package/INSTRUCTIONS.md, kept in docs/09-okido.md).
// Pure helpers only, so they can be tested without React Native.

export type OkidoMood = 'calm' | 'happy' | 'alert' | 'fedup' | 'unimpressed' | 'sad';

/** Hard rule 2: one line, never two. */
export const OKIDO_LIMITS = { withAction: 32, withoutAction: 44, action: 12 } as const;

/** Hard rule 7: below 96 points the flat character, from 96 points the 3D one. */
export const USE_3D_FROM = 96;

/** Flat images carry a built-in margin: draw them 1.2 times the named size. */
export const FLAT_SCALE = 1.2;

export function isFlat(sizePt: number): boolean {
  return sizePt < USE_3D_FROM;
}

/** The drawn size of an Okido image for a named size. The calm tile has no margin. */
export function drawnSize(sizePt: number, opts: { tile?: boolean } = {}): number {
  if (!isFlat(sizePt) || opts.tile) return sizePt;
  return Math.round(sizePt * FLAT_SCALE);
}

export function accessibilityLabelFor(mood: OkidoMood): string {
  return `Okido, ${mood === 'fedup' ? 'fed up' : mood}`;
}

/**
 * Fill {placeholders} in an Okido sentence so it fits its limit. Only {task} and {project}
 * are shortened (with an ellipsis); other values are kept whole.
 */
export function fillLine(
  template: string,
  values: Record<string, string | number>,
  max: number,
): string {
  const fill = (v: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
  let out = fill(values);
  if (out.length <= max) return out;
  const key = 'task' in values ? 'task' : 'project' in values ? 'project' : null;
  if (!key) return out;
  const name = String(values[key]);
  const over = out.length - max;
  const keep = Math.max(1, name.length - over - 1);
  out = fill({ ...values, [key]: `${name.slice(0, keep).trimEnd()}…` });
  return out;
}
