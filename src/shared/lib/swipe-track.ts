import type { Dispose } from './dispose';
import { prefersReducedMotion } from './motion';

/** Index of the offset closest to `position`; `-1` when there are none. */
export function nearestIndex(position: number, offsets: readonly number[]): number {
  let best = -1;
  let bestDistance = Infinity;
  offsets.forEach((offset, i) => {
    const distance = Math.abs(offset - position);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}

export interface SwipeTrack {
  /** Scrolls to a card: smoothly, unless `immediate` or reduced motion. */
  scrollTo(index: number, options?: { readonly immediate?: boolean }): void;
  readonly dispose: Dispose;
}

/** The track's snap padding at its start edge, in px (`auto` is 0; a percentage is of its width). */
function snapPadding(track: HTMLElement): number {
  const value = getComputedStyle(track).scrollPaddingLeft;
  const amount = Number.parseFloat(value);
  if (Number.isNaN(amount)) return 0;
  return value.endsWith('%') ? (amount / 100) * track.clientWidth : amount;
}

/**
 * Follows a scroll-snap track (cards aligned to its start edge): reports the current card (only
 * when it changes) and scrolls to a card on demand. A card's position is the `scrollLeft` that
 * snaps it: its box measured from the track's padding edge at scroll 0, less the snap padding,
 * clamped to the scroll range like the browser's own snap positions. Measured from client rects, so
 * it holds wherever the track sits and whatever its offset parent; re-measured when the track or a
 * card resizes.
 *
 * The current card is the one nearest to the scroll position, except at the end of the scroll
 * range: there, when several cards' positions clamp to the end (a wide track fits the last few
 * whole), it is the last of them, which could not become current otherwise.
 */
export function bindSwipeTrack(
  track: HTMLElement,
  items: readonly HTMLElement[],
  onChange: (index: number) => void,
): SwipeTrack {
  let offsets: number[] = [];
  let end = 0;
  let current = -1;
  let frame = 0;

  const measure = () => {
    const origin = track.getBoundingClientRect().left + track.clientLeft - track.scrollLeft + snapPadding(track);
    end = Math.max(0, track.scrollWidth - track.clientWidth);
    offsets = items.map((item) => Math.min(end, Math.max(0, item.getBoundingClientRect().left - origin)));
  };
  /** Nearest card; at the end (when there is a range at all), the last one snapped there. */
  const indexAt = (position: number) => {
    if (end > 0 && position >= end - 1) {
      for (let i = offsets.length - 1; i >= 0; i--) if (offsets[i] >= end - 1) return i;
    }
    return nearestIndex(position, offsets);
  };
  const update = () => {
    frame = 0;
    const index = indexAt(track.scrollLeft);
    if (index === current) return;
    current = index;
    if (index >= 0) onChange(index);
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  measure();
  const observer = new ResizeObserver(measure);
  [track, ...items].forEach((el) => observer.observe(el));
  track.addEventListener('scroll', onScroll, { passive: true });

  return {
    scrollTo: (index, { immediate = false } = {}) => {
      if (offsets[index] === undefined) return;
      track.scrollTo({ left: offsets[index], behavior: immediate || prefersReducedMotion() ? 'auto' : 'smooth' });
    },
    dispose: () => {
      track.removeEventListener('scroll', onScroll);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
