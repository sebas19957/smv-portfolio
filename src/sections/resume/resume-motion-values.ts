/** Motion values the pinned scene and its panels share. */

/** A wipe in from the left edge: the clip path it starts from, and the one it ends on (unclipped). */
export const WIPE = { hidden: 'inset(0% 100% 0% 0%)', shown: 'inset(0% 0% 0% 0%)' } as const;

/** A decoding text (HUD, gutter, year and panel head texts) runs this long, in seconds. */
const DECODE = { base: 0.45, perChar: 0.014, maxExtra: 0.5 } as const;

/** 0.45s plus 14ms a character, at most 0.95s. */
export function decodeDuration(text: string): number {
  return DECODE.base + Math.min(DECODE.maxExtra, text.length * DECODE.perChar);
}
