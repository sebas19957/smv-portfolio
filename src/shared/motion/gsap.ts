import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { Flip } from 'gsap/Flip';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

/*
 * The one motion module: registers every GSAP plugin once and owns the shared rhythm (eases,
 * durations, staggers, media gates). Features import `gsap` and the plugins from here only.
 */
gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase, Flip, ScrambleTextPlugin);

/** Shared eases (also addressable by name in tween vars: 'smv.out', 'smv.inOut', 'smv.in'). */
export const EASE = {
  /** Entering. */
  out: CustomEase.create('smv.out', '0.16,1,0.3,1'),
  /** Wipes and curtains. */
  inOut: CustomEase.create('smv.inOut', '0.76,0,0.24,1'),
  /** Exits. */
  in: CustomEase.create('smv.in', '0.7,0,0.84,0'),
} as const;

/** CSS twins of the eases, for transitions and the Web Animations API. */
export const EASE_CSS = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  inOut: 'cubic-bezier(0.76, 0, 0.24, 1)',
  in: 'cubic-bezier(0.7, 0, 0.84, 0)',
} as const;

/** Durations, in seconds. */
export const DUR = {
  micro: 0.25,
  base: 0.6,
  reveal: 1,
  curtain: 1.1,
} as const;

/** Exits run at this fraction of the matching enter duration. */
export const EXIT = 0.65;

/** Staggers, in seconds. */
export const STAGGER = {
  chars: 0.022,
  words: 0.04,
  lines: 0.09,
  items: 0.06,
} as const;

/** Media gates for `gsap.matchMedia()`. */
export const MQ = {
  /** Every animation. */
  motion: '(prefers-reduced-motion: no-preference)',
  reduced: '(prefers-reduced-motion: reduce)',
  /** Desktop-only effects (pinning, cursor, magnetic): motion + wide screen + fine pointer. */
  desktop: '(prefers-reduced-motion: no-preference) and (min-width: 64rem) and (pointer: fine)',
  /** Pinned scroll sections: `desktop` plus a viewport at least 700px tall. */
  pinned: '(prefers-reduced-motion: no-preference) and (min-width: 64rem) and (pointer: fine) and (min-height: 43.75rem)',
  /** Wide-screen scrubs that do not depend on the pointer. */
  wide: '(prefers-reduced-motion: no-preference) and (min-width: 64rem)',
} as const;

let refreshCall: gsap.core.Tween | null = null;

/**
 * Debounced `ScrollTrigger.refresh()`: call it after anything that changes the page height
 * (preloader exit, filters, pins). Several requests within 120ms refresh once.
 */
export function requestRefresh(): void {
  refreshCall?.kill();
  refreshCall = gsap.delayedCall(0.12, () => {
    refreshCall = null;
    ScrollTrigger.refresh();
  });
}

/** Resolves once every web font in use has loaded (or failed); never rejects. */
export function fontsReady(): Promise<void> {
  const fonts = document.fonts;
  if (!fonts) return Promise.resolve();
  return fonts.ready.then(
    () => undefined,
    () => undefined,
  );
}

export { CustomEase, Flip, ScrambleTextPlugin, ScrollTrigger, SplitText };
export default gsap;
