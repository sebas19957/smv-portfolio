import { clamp01 } from '../../shared/lib/motion';
import type { MonthRange } from './resume-dates';

export const AXIS_FROM_YEAR = 2019;
/** A year shows its label only with at least this many months on the axis. */
export const YEAR_LABEL_MIN_MONTHS = 6;

export interface TimelineSpan extends MonthRange {
  /** Inclusive month count, unclamped. */
  readonly months: number;
  /** Lane row (education: 0 or 1). */
  readonly row: number;
  /** 0–1 from NOW. */
  readonly left: number;
  /** 0–1. */
  readonly width: number;
  /** Starts before the axis (drawn with a break mark). */
  readonly broken: boolean;
}

export interface ResumeTimeline {
  readonly now: number;
  readonly axisStart: number;
  readonly work: readonly TimelineSpan[];
  readonly education: readonly TimelineSpan[];
}

/**
 * Assign each range a lane row: every range goes in the first row where it
 * overlaps nothing already placed there. Months are inclusive, so two ranges
 * overlap when `a.start <= b.end && b.start <= a.end`. Order-independent
 * input is supported (newest-first or oldest-first).
 */
export function layoutRows(ranges: readonly MonthRange[]): number[] {
  const rows: MonthRange[][] = [];
  return ranges.map((range) => {
    let row = rows.findIndex((placed) => placed.every((p) => !(range.start <= p.end && p.start <= range.end)));
    if (row === -1) {
      row = rows.length;
      rows.push([]);
    }
    rows[row].push(range);
    return row;
  });
}

/** Maps a month boundary to 0–1 along the axis (0 = NOW edge, 1 = axis start), clamped. */
export function axisX(timeline: Pick<ResumeTimeline, 'now' | 'axisStart'>, boundary: number): number {
  return clamp01((timeline.now + 1 - boundary) / (timeline.now + 1 - timeline.axisStart));
}

function layoutLane(
  base: Pick<ResumeTimeline, 'now' | 'axisStart'>,
  ranges: readonly MonthRange[],
): TimelineSpan[] {
  const rows = layoutRows(ranges);
  return ranges.map((range, i) => {
    const left = axisX(base, range.end + 1);
    const right = axisX(base, Math.max(range.start, base.axisStart));
    return {
      start: range.start,
      end: range.end,
      months: range.end - range.start + 1,
      row: rows[i],
      left,
      width: right - left,
      broken: range.start < base.axisStart,
    };
  });
}

export function buildTimeline(input: {
  readonly now: number;
  readonly work: readonly MonthRange[];
  readonly education: readonly MonthRange[];
}): ResumeTimeline {
  const oldestWork = Math.min(...input.work.map((r) => r.start));
  const axisStart = Math.min(AXIS_FROM_YEAR * 12, 12 * Math.floor(oldestWork / 12));
  const base = { now: input.now, axisStart };
  return { ...base, work: layoutLane(base, input.work), education: layoutLane(base, input.education) };
}

export interface RulerTick {
  readonly x: number;
  readonly kind: 'now' | 'year' | 'quarter' | 'month';
}

/** One tick per month boundary, from NOW back to the axis start. */
export function rulerTicks(timeline: ResumeTimeline): RulerTick[] {
  const ticks: RulerTick[] = [];
  for (let b = timeline.now + 1; b >= timeline.axisStart; b--) {
    const kind = b === timeline.now + 1 ? 'now' : b % 12 === 0 ? 'year' : b % 3 === 0 ? 'quarter' : 'month';
    ticks.push({ x: axisX(timeline, b), kind });
  }
  return ticks;
}

export interface YearLabel {
  readonly year: number;
  readonly x: number;
}

/** Year labels, newest first, centred on each year's visible months. */
export function yearLabels(timeline: ResumeTimeline): YearLabel[] {
  const labels: YearLabel[] = [];
  const newest = Math.floor(timeline.now / 12);
  const oldest = Math.floor(timeline.axisStart / 12);
  for (let year = newest; year >= oldest; year--) {
    const from = Math.max(year * 12, timeline.axisStart);
    const to = Math.min(year * 12 + 12, timeline.now + 1);
    if (to - from >= YEAR_LABEL_MIN_MONTHS) labels.push({ year, x: axisX(timeline, (from + to) / 2) });
  }
  return labels;
}
