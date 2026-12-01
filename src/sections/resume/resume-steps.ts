import { clamp01 } from '../../shared/lib/motion';
import { clamp, lerp } from '../../shared/lib/math';
import type { StepPosition } from '../../shared/motion/pinned/step-model';
import { type ResumeTimeline } from './resume-timeline';

/** Step weights in viewport heights: the gap between jobs, the lead before reading, and each list line. */
export const JOB_WEIGHT = { transit: 0.16, lead: 0.2, item: 0.08 } as const;
export const EDU_WEIGHT = { transit: 0.42, entry: 0.3, tail: 0.16 } as const;

/** One weight per job (its duties plus achievements), then one for the education sweep. */
export function resumeStepWeights(listSizes: readonly number[], educationCount: number): number[] {
  if (listSizes.length === 0 || educationCount <= 0) {
    throw new RangeError('Resume needs at least one job and one education entry');
  }
  return [
    ...listSizes.map((n) => JOB_WEIGHT.transit + JOB_WEIGHT.lead + JOB_WEIGHT.item * n),
    EDU_WEIGHT.transit + EDU_WEIGHT.entry * educationCount + EDU_WEIGHT.tail,
  ];
}

export interface PlayheadFrame {
  /** Boundary under the playhead (fractional). */
  readonly date: number;
  /** 0 work lane … 1 education lane. */
  readonly lane: number;
  /** Job being read; -1 in the education step. */
  readonly job: number;
  /** Reading progress of that job, 0-1. */
  readonly read: number;
  /** Lit education entry; -1 before the first. */
  readonly education: number;
}

const identity = (t: number): number => t;

interface EducationLeg {
  readonly from: number;
  readonly to: number;
}
const legsByTimeline = new WeakMap<ResumeTimeline, readonly EducationLeg[]>();

/**
 * The education sweep, one leg per entry: entry k sweeps from `from` to `to`, and each starts where
 * the last one stopped. Computed once per timeline (the scene asks on every scrubbed frame).
 */
function educationLegs(timeline: ResumeTimeline): readonly EducationLeg[] {
  const cached = legsByTimeline.get(timeline);
  if (cached) return cached;
  const { education } = timeline;
  const m = education.length;
  const to = education.map((entry, k) => (k < m - 1 ? Math.max(entry.start, education[k + 1]!.end + 1) : entry.start));
  const legs = to.map((end, k) => ({ from: k === 0 ? education[0]!.end + 1 : to[k - 1]!, to: end }));
  legsByTimeline.set(timeline, legs);
  return legs;
}

export function playheadFrame(
  position: StepPosition,
  timeline: ResumeTimeline,
  weights: readonly number[],
  ease: (t: number) => number = identity,
): PlayheadFrame {
  const { work, education, now, axisStart } = timeline;
  const step = clamp(Math.trunc(position.step), 0, weights.length - 1);
  const t = clamp01(position.localProgress);
  const w = weights[step]!;
  const limit = (date: number) => clamp(date, axisStart, now + 1);

  if (step < work.length) {
    const job = work[step]!;
    const a = JOB_WEIGHT.transit / w;
    const b = (JOB_WEIGHT.transit + JOB_WEIGHT.lead) / w;
    const from = step === 0 ? now + 1 : work[step - 1]!.start;
    const date = t < a ? lerp(from, job.end + 1, t / a) : lerp(job.end + 1, job.start, (t - a) / (1 - a));
    return { date: limit(date), lane: 0, job: step, read: t <= b ? 0 : (t - b) / (1 - b), education: -1 };
  }

  // Education step: one leg per entry.
  const m = education.length;
  const lastWork = work[work.length - 1]!.start;
  const bounds = educationLegs(timeline);

  const a = EDU_WEIGHT.transit / w;
  const e = EDU_WEIGHT.entry / w;
  const tailStart = a + m * e;

  if (t < a) {
    const u = t / a;
    const s = ease(u);
    return { date: limit(lerp(lastWork, bounds[0]!.from, s)), lane: s, job: -1, read: 1, education: u < 0.5 ? -1 : 0 };
  }
  if (t < tailStart) {
    const k = Math.min(m - 1, Math.floor((t - a) / e));
    const u = clamp01((t - a) / e - k);
    return { date: limit(lerp(bounds[k]!.from, bounds[k]!.to, u)), lane: 1, job: -1, read: 1, education: k };
  }
  // The tail runs on the remainder so that t = 1 lands exactly on the axis start.
  const u = clamp01((t - tailStart) / (1 - tailStart));
  return { date: limit(lerp(bounds[m - 1]!.to, axisStart, u)), lane: 1, job: -1, read: 1, education: m - 1 };
}

export type SpanLane = 'work' | 'education';

/** The lane of a span button or dimension line (`data-lane`); anything but education is work. */
export function laneOf(el: { readonly dataset: DOMStringMap }): SpanLane {
  return el.dataset.lane === 'education' ? 'education' : 'work';
}

export interface SpanView {
  readonly state: 'idle' | 'active' | 'done';
  readonly fill: number;
}

/** Only the active span fills; finished spans are hatched with an empty fill. */
export function spanView(lane: SpanLane, index: number, timeline: ResumeTimeline, frame: PlayheadFrame): SpanView {
  if (lane === 'work') {
    const span = timeline.work[index]!;
    if (frame.job === index) {
      return { state: 'active', fill: clamp01((span.end + 1 - frame.date) / (span.end + 1 - span.start)) };
    }
    return { state: frame.job > index || frame.job === -1 ? 'done' : 'idle', fill: 0 };
  }
  const span = timeline.education[index]!;
  if (frame.education === index) {
    const fill =
      frame.lane === 1
        ? clamp01((span.end + 1 - frame.date) / (span.end + 1 - Math.max(span.start, timeline.axisStart)))
        : 0;
    return { state: 'active', fill };
  }
  return { state: frame.education > index ? 'done' : 'idle', fill: 0 };
}

export function activeDimension(frame: PlayheadFrame): { readonly lane: SpanLane; readonly index: number } | null {
  if (frame.job >= 0) return { lane: 'work', index: frame.job };
  if (frame.education >= 0) return { lane: 'education', index: frame.education };
  return null;
}

export interface LaneCenters {
  /** Px centre of the work lane. */
  readonly work: number;
  /** Px centre of each education row. */
  readonly education: readonly number[];
}
export interface Crosshair {
  /** Offset from the work lane centre. */
  readonly y: number;
  readonly lane: SpanLane;
  readonly row: number;
}

export function crosshair(frame: PlayheadFrame, timeline: ResumeTimeline, centers: LaneCenters): Crosshair {
  const row = timeline.education[Math.max(0, frame.education)]?.row ?? 0;
  const lane: SpanLane = frame.lane < 0.5 ? 'work' : 'education';
  const y =
    frame.lane < 1
      ? frame.lane * (centers.education[0]! - centers.work)
      : centers.education[row]! - centers.work;
  return { y, lane, row: lane === 'work' ? 0 : row };
}

/** Span padding, and the crosshair half-width (12.5) plus 5.5. */
export const LABEL_GAP = { pad: 8, clear: 18 } as const;

export interface LabelPlacement {
  /** Label left inside its span, px. */
  readonly x: number;
  readonly onFill: boolean;
  /** True while the label rides ahead of the playhead. It flips with a jump when the head leaves the zone, so callers fade over 0.15s on the flip. */
  readonly riding: boolean;
}

export function dodgeLabel(
  span: { readonly x0: number },
  width: number,
  head: number | null,
  gap: typeof LABEL_GAP = LABEL_GAP,
): LabelPlacement {
  const zoneStart = span.x0 + gap.pad - gap.clear;
  const zoneEnd = span.x0 + gap.pad + width + gap.clear;
  if (head !== null && head >= zoneStart && head <= zoneEnd) {
    return { x: head - span.x0 + gap.clear, onFill: false, riding: true };
  }
  return { x: gap.pad, onFill: head !== null && head >= span.x0 + gap.pad + width, riding: false };
}

/** Where a label rests: its span's padding, clear of any playhead. */
export const LABEL_REST: LabelPlacement = { x: LABEL_GAP.pad, onFill: false, riding: false };
/** Half the crosshair's 25px box (`ResumeChart.astro`): a label row closer than this plus the label's own half height is in its way. */
const CROSS_HALF = 12.5;

/** A span label as `placeLabel` sees it, in px: along the axis, and down the chart for its row. */
export interface LabelSlot {
  /** The span's left edge. */
  readonly x0: number;
  /** Where the free lane to the right of the span ends: the next span's left on its row, or the axis end. */
  readonly freeTo: number;
  readonly width: number;
  /** Half the label's height. */
  readonly half: number;
  /** The centre of the span's row. */
  readonly row: number;
}

export interface LabelFrame {
  /** The playhead's x on the axis. */
  readonly head: number;
  /** The crosshair's centre where it is now, not where it is heading: it glides between rows. */
  readonly cross: number;
  /** How far the playhead moved since the labels were last placed; `null` before that. */
  readonly moved: number | null;
}

export interface LabelState {
  readonly placement: LabelPlacement;
  /** Riding on, the label would run onto the next span: it stops at the edge, hidden until the playhead has gone by. */
  readonly hidden: boolean;
  /** It started or stopped riding further than the playhead moved: callers fade it in where it lands. */
  readonly jumped: boolean;
}

/**
 * Where a span label goes for one frame. Only a label in the crosshair's way steps aside
 * (`dodgeLabel`); every other one rests. "In its way" is where the crosshair is now: while it glides
 * between rows, the row it is leaving and the one it is reaching may both be under it.
 * - A label riding ahead of the playhead may run past its span over free lane, never onto the next
 *   span: where it would, it stops at the edge and hides (narrow spans on narrow screens), so it
 *   neither covers that span nor sits under the crosshair.
 * - A label that stops riding jumps back behind the playhead, further than the playhead moved: it
 *   is marked `jumped`, so it fades in where it lands instead of jumping in one frame.
 */
export function placeLabel(slot: LabelSlot, frame: LabelFrame, last: LabelPlacement): LabelState {
  const inWay = Math.abs(slot.row - frame.cross) < CROSS_HALF + slot.half;
  const dodged = inWay ? dodgeLabel(slot, slot.width, frame.head) : LABEL_REST;
  const room = slot.freeTo - slot.x0 - LABEL_GAP.pad - slot.width;
  const hidden = dodged.riding && dodged.x > room;
  const placement = hidden ? { ...dodged, x: Math.max(LABEL_GAP.pad, room) } : dodged;
  const jumped =
    frame.moved !== null && placement.riding !== last.riding && Math.abs(placement.x - last.x) > frame.moved + 1;
  return { placement, hidden, jumped };
}

const BOUNDARY_EPS = 1e-6;

/**
 * Month shown by the playhead tag: the month to the right of the playhead, except that a playhead
 * sitting on the start of a span (or the axis) shows that span's first month, not the one before it.
 */
export function tagMonth(date: number, timeline: ResumeTimeline): number {
  const nearest = Math.round(date);
  if (Math.abs(date - nearest) < BOUNDARY_EPS) {
    const onStart =
      nearest === timeline.axisStart || [...timeline.work, ...timeline.education].some((s) => s.start === nearest);
    if (onStart) return nearest;
  }
  return Math.floor(date - BOUNDARY_EPS);
}
