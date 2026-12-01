import type { Dispose } from '../../shared/lib/dispose';

/** Smoothed scroll snapshot published by Lenis on every scroll frame. */
export interface ScrollState {
  /** Current (smoothed) scroll offset, px. */
  readonly scroll: number;
  /** Maximum scroll offset, px. */
  readonly limit: number;
  /** `scroll / limit`, 0 → 1. */
  readonly progress: number;
  /** Signed velocity, px per frame (positive while scrolling down). */
  readonly velocity: number;
  /** 1 scrolling down, -1 scrolling up, 0 at rest. */
  readonly direction: 1 | -1 | 0;
}

type Listener = (state: ScrollState) => void;

const listeners = new Set<Listener>();
// One mutable snapshot, so publishing allocates nothing per frame.
const state: { -readonly [K in keyof ScrollState]: ScrollState[K] } = {
  scroll: 0,
  limit: 0,
  progress: 0,
  velocity: 0,
  direction: 0,
};

/**
 * Subscribes to the smoothed scroll (velocity, direction, progress). One Lenis subscription feeds
 * every feature. Lenis only exists when motion is allowed, so under reduced motion the callback
 * never fires: features that react to velocity or direction stay at rest.
 */
export function onScroll(listener: Listener): Dispose {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Last published snapshot (read-only view). */
export function getScroll(): ScrollState {
  return state;
}

/** Called by the smooth-scroll feature only. */
export function publishScroll(next: ScrollState): void {
  state.scroll = next.scroll;
  state.limit = next.limit;
  state.progress = next.progress;
  state.velocity = next.velocity;
  state.direction = next.direction;
  listeners.forEach((listener) => listener(state));
}
