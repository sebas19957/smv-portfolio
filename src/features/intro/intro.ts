import { noop, type Dispose } from '../../shared/lib/dispose';
import { prefersReducedMotion } from '../../shared/lib/motion';
import gsap from '../../shared/motion/gsap';

/** Intro clock defaults from the reference tuner ("Intro"). */
export const INTRO = {
  /** Instrument (rail ticks) and nav assemble at this time, in seconds. */
  instrAt: 0.7,
  /** Cards start revealing at this time; the intro ends 3s later. */
  cardsAt: 1,
  /** Any user input during the intro fast-forwards it ("never a jump cut"). */
  ffScale: 4,
} as const;

const FAST_FORWARD_EVENTS = ['wheel', 'pointerdown', 'keydown', 'touchstart'] as const;

export interface IntroClock {
  /** Resolves when the intro starts (the preloader has revealed the page). */
  readonly started: Promise<void>;
  /**
   * Registers a load-in timeline so it starts with the intro and user input fast-forwards it with
   * the rest. A timeline registered before the start is held paused until then.
   */
  register(timeline: gsap.core.Timeline): void;
  /** True once the load-in has finished (or was skipped). */
  isDone(): boolean;
  readonly dispose: Dispose;
}

/**
 * Shared load-in clock. Starts when `revealed` resolves (the preloader lifting off the page),
 * sequences the nav stagger (and, via `register`, the rail tick cascade and the hero name) and
 * speeds everything up ×4 on the first wheel / pointer / key / touch during the intro. The
 * preloader itself can never be skipped: input before the start is ignored.
 */
export function initIntro(revealed: Promise<void>): IntroClock {
  const html = document.documentElement;
  if (prefersReducedMotion()) return { started: Promise.resolve(), register: noop, isDone: () => true, dispose: noop };

  const timelines = new Set<gsap.core.Timeline>();
  let fast = false;
  let done = false;
  let running = false;
  let alive = true;
  let end: gsap.core.Tween | null = null;
  html.dataset.intro = '';

  const fastForward = () => {
    fast = true;
    timelines.forEach((tl) => tl.timeScale(INTRO.ffScale));
    removeListeners();
  };
  const removeListeners = () =>
    FAST_FORWARD_EVENTS.forEach((type) => window.removeEventListener(type, fastForward));

  const register = (tl: gsap.core.Timeline) => {
    timelines.add(tl);
    if (!running) tl.pause();
    if (fast) tl.timeScale(INTRO.ffScale);
  };

  // Nav contents: both halves of the bar drop in 6px with a 0.08s stagger after instrAt.
  const navItems = gsap.utils.toArray<HTMLElement>('[data-intro-item]');
  if (navItems.length) {
    gsap.set(navItems, { autoAlpha: 0, y: -6 });
    // The lead-in is a spacer tween (not `delay`) so a fast-forward also shortens the wait.
    const nav = gsap.timeline({ paused: true }).to({}, { duration: INTRO.instrAt });
    nav.to(navItems, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.08, ease: 'smv.out', clearProps: 'all' });
    register(nav);
  }

  const started = revealed.then(() => {
    if (!alive) return;
    running = true;
    timelines.forEach((tl) => tl.play());
    FAST_FORWARD_EVENTS.forEach((type) => window.addEventListener(type, fastForward, { passive: true }));
    end = gsap.delayedCall(INTRO.cardsAt + 3, () => {
      done = true;
      delete html.dataset.intro;
      removeListeners();
    });
  });

  return {
    started,
    register,
    isDone: () => done,
    dispose: () => {
      alive = false;
      end?.kill();
      removeListeners();
      timelines.forEach((tl) => tl.kill());
      delete html.dataset.intro;
    },
  };
}
