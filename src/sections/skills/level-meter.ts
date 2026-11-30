import { countTo, formatPadded } from '../../shared/motion/count-to';
import gsap, { EASE } from '../../shared/motion/gsap';

/** Default sweep length, in seconds. */
const SWEEP_DURATION = 1.15;

const pad3 = formatPadded(3);

/** Start states. `x: 0` drops the px translation GSAP parses from the CSS level transform. */
const ZERO = {
  fill: { scaleX: 0 },
  track: { x: 0, xPercent: 0 },
  lit: { clipPath: 'inset(0% 100% 0% 0%)' },
} as const;

/** The parts of a `LevelMeter.astro`. Any may be missing; nothing here reads layout. */
function partsOf(meter: HTMLElement) {
  return {
    level: Number(meter.dataset.meter) || 0,
    fill: meter.querySelector<HTMLElement>('[data-meter-fill]'),
    track: meter.querySelector<HTMLElement>('[data-meter-track]'),
    lit: meter.querySelector<HTMLElement>('[data-meter-lit]'),
    readout: meter.querySelector<HTMLElement>('[data-meter-readout]'),
  };
}

/**
 * Sweeps a meter from zero to its level: the fill scales, the needle track slides by a percentage
 * of its own width, the lit ticks unclip and the readout counts, all over the same duration
 * (default 1.15s, `EASE.out`). Only transform and clip-path move, and every value is relative to
 * the meter's own boxes, so it also runs while the scale is `display: none` (lists under 236px).
 * Does not check reduced motion: call it from a motion branch.
 */
export function sweepMeter(
  meter: HTMLElement,
  options: { readonly delay?: number; readonly duration?: number } = {},
): gsap.core.Timeline {
  const { level, fill, track, lit, readout } = partsOf(meter);
  const duration = options.duration ?? SWEEP_DURATION;
  const tl = gsap.timeline({ delay: options.delay ?? 0, defaults: { duration, ease: EASE.out } });
  if (fill) tl.fromTo(fill, ZERO.fill, { scaleX: level / 100 }, 0);
  if (track) tl.fromTo(track, ZERO.track, { x: 0, xPercent: level }, 0);
  if (lit) tl.fromTo(lit, ZERO.lit, { clipPath: `inset(0% ${100 - level}% 0% 0%)` }, 0);
  if (readout) tl.add(countTo(readout, level, { format: pad3, duration }), 0);
  return tl;
}

/**
 * Writes the sweep's start states and a `000` readout. Undo it in two parts: revert the GSAP
 * context (or `gsap.matchMedia`) that made the call, which kills its tweens, then `restoreMeter`.
 */
export function zeroMeter(meter: HTMLElement): void {
  const { fill, track, lit, readout } = partsOf(meter);
  if (fill) gsap.set(fill, ZERO.fill);
  if (track) gsap.set(track, ZERO.track);
  if (lit) gsap.set(lit, ZERO.lit);
  if (readout) readout.textContent = pad3(0);
}

/** Inline properties a zero state or sweep can leave on a part (GSAP also writes the individual transforms). */
const SWEPT_PROPERTIES = ['transform', 'translate', 'rotate', 'scale', 'clip-path'] as const;

/**
 * Returns a meter to its CSS level once its tweens are dead: removes the inline transform and
 * clip-path a zero state or sweep wrote, then writes the readout back ("095"), since a revert never
 * restores text. The removal does not rely on the revert: a context nested in a reverted
 * `gsap.matchMedia` is reverted more than once, and a later pass re-applies a sweep's recorded
 * start (the zero state). Plain writes, so it reads no layout and records into no context.
 */
export function restoreMeter(meter: HTMLElement): void {
  const { level, fill, track, lit, readout } = partsOf(meter);
  for (const part of [fill, track, lit]) {
    if (!part) continue;
    SWEPT_PROPERTIES.forEach((property) => part.style.removeProperty(property));
    if (!part.style.length) part.removeAttribute('style');
  }
  if (readout) readout.textContent = pad3(level);
}
