import { clamp, lerp, round2 } from '../../shared/lib/math';
import { clamp01 } from '../../shared/lib/motion';

/** −1 unread · 0–1 reading · 2 all read */
export interface ListReading { readonly duties: number; readonly achievements: number }

/** Spreads one read position over the duties first, then the achievements. */
export function splitReading(read: number, duties: number, achievements: number): ListReading {
  if (read < 0) return { duties: -1, achievements: -1 };
  if (read > 1) return { duties: 2, achievements: 2 };
  const x = read * (duties + achievements);
  if (x < duties) return { duties: x / duties, achievements: -1 };
  return { duties: 2, achievements: achievements ? Math.min(1, (x - duties) / achievements) : 2 };
}

/** The current line sits min(52, 14% of the window) below the window top. */
export const READ_LEAD = { max: 52, share: 0.14 } as const;

export interface ListMetrics { readonly tops: readonly number[]; readonly track: number; readonly window: number }
/** current: −1 none · 0…n−1 · n all read; offset in px, 2 decimals. */
export interface ListFrame { readonly current: number; readonly offset: number }

export function listFrame(u: number, metrics: ListMetrics): ListFrame {
  const { tops, track, window } = metrics;
  const n = tops.length;
  if (n === 0 || u < 0) return { current: -1, offset: 0 };
  const lead = Math.min(READ_LEAD.max, READ_LEAD.share * window);
  const max = Math.max(0, track - window);
  const current = u > 1 ? n : Math.min(n - 1, Math.floor(u * n));
  const c = u > 1 ? n - 1 : clamp(u * n - 0.5, 0, n - 1);
  const i = Math.floor(c);
  const top = lerp(tops[i], tops[Math.min(n - 1, i + 1)], c - i);
  return { current, offset: round2(clamp(top - lead, 0, max)) };
}

/** The stack's masked window: overflow pans with progress, never past the end. */
export function panOffset(progress: number, content: number, window: number): number {
  return clamp01(progress) * Math.max(0, content - window);
}

export interface TextRun { readonly text: string; readonly figure: number | null }

/** Isolates percentages; '30%' runs carry figure 30. */
export function splitFigures(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let last = 0;
  for (const m of text.matchAll(/(\d+)%/g)) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index), figure: null });
    runs.push({ text: m[0], figure: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), figure: null });
  return runs;
}
