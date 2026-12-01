import gsap, { EASE } from './gsap';

export interface CountOptions {
  readonly from?: number;
  readonly duration?: number;
  readonly delay?: number;
  readonly format?: (value: number) => string;
}

/** Zero-padded integer formatter: `formatPadded(3)(87.4) === '087'`. */
export function formatPadded(width: number): (value: number) => string {
  return (value) => String(Math.round(value)).padStart(width, '0');
}

const counts = new WeakMap<HTMLElement, gsap.core.Tween>();

/**
 * Counts `el`'s text from `from` (default 0) to `to`. The start value is written at once; a new
 * count on the same element kills the previous one. Does not check reduced motion: call it inside
 * a `gsap.matchMedia()` motion branch.
 */
export function countTo(el: HTMLElement, to: number, options: CountOptions = {}): gsap.core.Tween {
  const format = options.format ?? ((value: number) => String(Math.round(value)));
  const proxy = { v: options.from ?? 0 };
  counts.get(el)?.kill();
  el.textContent = format(proxy.v);
  const tween = gsap.to(proxy, {
    v: to,
    duration: options.duration ?? 1.1,
    delay: options.delay ?? 0,
    ease: EASE.out,
    onUpdate: () => {
      el.textContent = format(proxy.v);
    },
  });
  counts.set(el, tween);
  return tween;
}
