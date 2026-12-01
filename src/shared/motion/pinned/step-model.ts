/** Pure model of a pinned section split into weighted steps. Shared by every pinned section. */

export interface StepPosition {
  readonly step: number;
  readonly localProgress: number;
}

export interface StepModel {
  readonly count: number;
  /** Sum of the weights. */
  readonly total: number;
  /** Progress (0-1) where each step starts; starts[0] === 0. */
  readonly starts: readonly number[];
  locate(progress: number): StepPosition;
}

export function createStepModel(weights: readonly number[]): StepModel {
  if (weights.length === 0 || weights.some((w) => !Number.isFinite(w) || w <= 0)) {
    throw new RangeError('Step weights must be a non-empty list of positive finite numbers');
  }
  const total = weights.reduce((sum, w) => sum + w, 0);
  const starts: number[] = [];
  let acc = 0;
  for (const w of weights) {
    starts.push(acc / total);
    acc += w;
  }
  const count = weights.length;

  const locate = (progress: number): StepPosition => {
    const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
    // Steps are half-open [start, next); the last step also includes 1.
    let step = count - 1;
    while (step > 0 && starts[step]! > p) step--;
    const from = starts[step]!;
    const to = step + 1 < count ? starts[step + 1]! : 1;
    return { step, localProgress: Math.min(1, Math.max(0, (p - from) / (to - from))) };
  };

  return { count, total, starts, locate };
}

/**
 * How far past its step's start a jump must land, as a fraction of the pin: more than the rounding
 * of the scrubbed progress (GSAP keeps times to 1e-7s, so the pin's 0.5s proxy tween reads its
 * progress to 2e-7), so a landing on the step's first pixel never reads as the step before.
 */
const LANDING_MARGIN = 1e-6;

/**
 * Whole-pixel document y that lands inside `step` of a pin spanning [start, end], past its start by
 * more than the scrubbed progress' rounding (provided the step spans at least 1px). Out-of-range
 * steps clamp; a non-finite step falls back to step 0.
 */
export function stepScrollY(model: StepModel, step: number, start: number, end: number): number {
  const k = Number.isFinite(step) ? Math.min(model.count - 1, Math.max(0, Math.trunc(step))) : 0;
  const span = end - start;
  let y = Math.ceil(start + model.starts[k]! * span);
  // Float error, or a start right on a pixel, can leave y within the rounding of the step's start:
  // nudge it forward until it is clearly inside.
  while (y < end && model.locate((y - start) / span - LANDING_MARGIN).step < k) y++;
  return y;
}

/** CSS length of the pin track, one `stepVh` per unit of weight. */
export function pinLength(model: StepModel, stepVh: number): string {
  return `${(model.total * stepVh).toFixed(2)}vh`;
}
