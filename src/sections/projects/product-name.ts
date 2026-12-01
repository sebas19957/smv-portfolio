/** Pure helpers for the product name. No runtime imports beyond shared libs. */
import { graphemes } from '../../shared/lib/graphemes';
import { round2 } from '../../shared/lib/math';

/**
 * Advance of one character of the display face (Archivo 620, stretch 118%, tracking −0.04em), in
 * em. The longest words of the project names measure 0.53–0.73 em per character; only the short
 * ones (wide letters, as in "Remember") pass 0.70, and a short word never reaches the cap.
 */
export const NAME_EM_PER_CHAR = 0.72;

const SOFT_HYPHEN = /­/g;

/**
 * Estimated width (em) of the name's longest word. The name's font size is capped at the head's
 * width divided by it (preflight F10), so no word ever overflows the column or breaks mid-word.
 */
export function nameWordEm(name: string): number {
  const words = name.replace(SOFT_HYPHEN, '').split(/\s+/);
  const longest = Math.max(1, ...words.map((word) => graphemes(word).length));
  return round2(longest * NAME_EM_PER_CHAR);
}
