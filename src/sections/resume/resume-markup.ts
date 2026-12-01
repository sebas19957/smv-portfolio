/**
 * Pure helpers for the Resume server markup (the `.astro` components): axis positions as CSS
 * lengths and the mini ruler's ranges.
 */
import type { ResumeTimeline } from './resume-timeline';

/** A 0–1 axis position as a CSS percentage, e.g. `0.2` → `'20.000%'`. */
export function percent(x: number): string {
  return `${(x * 100).toFixed(3)}%`;
}

export interface AxisExtent {
  /** 0–1 from NOW. */
  readonly left: number;
  /** 0–1. */
  readonly width: number;
}

/**
 * One mini-ruler range per swipe card, in card order: each job's span, then a single education
 * range from the leftmost education span to the widest right edge among them.
 */
export function miniRanges(timeline: Pick<ResumeTimeline, 'work' | 'education'>): AxisExtent[] {
  const jobs = timeline.work.map(({ left, width }) => ({ left, width }));
  if (!timeline.education.length) return jobs;
  const left = Math.min(...timeline.education.map((span) => span.left));
  const right = Math.max(...timeline.education.map((span) => span.left + span.width));
  return [...jobs, { left, width: right - left }];
}
