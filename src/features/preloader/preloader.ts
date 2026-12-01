import type Lenis from 'lenis';
import { noop, type Dispose } from '../../shared/lib/dispose';
import { prefersReducedMotion } from '../../shared/lib/motion';
import gsap, { DUR, EASE, requestRefresh } from '../../shared/motion/gsap';
import { DECODE_CHARS } from '../text-motion/text-motion';

/** Preloader timing, in seconds. */
export const PRELOADER = {
  /** Minimum time on screen: first visit of the session, and repeat visits (`html.preload-quick`). */
  minFirst: 1.4,
  minQuick: 0.45,
  /** After this the preloader exits whatever the progress is. */
  hardCap: 4.5,
  /** The digits' roll out, and when the panel starts lifting after it begins. */
  rollOut: 0.32,
  liftAt: 0.06,
  /**
   * Fraction of the lift's time at which the page counts as revealed (the hero entrance starts).
   * `smv.inOut` barely moves the panel by then, so the hero builds itself right under the rising
   * edge (the portrait wipe trails it) instead of the curtain uncovering a blank page first.
   */
  revealAt: 0.2,
} as const;

/** Real progress: weight of each load signal, in percent. */
const WEIGHTS = { fonts: 35, portrait: 35, layout: 30 } as const;
type Step = keyof typeof WEIGHTS;
const STEPS: readonly Step[] = ['fonts', 'portrait', 'layout'];

/** Status step for the displayed value: the line decodes through the steps as the counter passes them. */
export function statusFor(value: number): Step | 'ready' {
  let sum = 0;
  for (const step of STEPS) {
    sum += WEIGHTS[step];
    if (value < sum) return step;
  }
  return 'ready';
}

/** Faces the first screen is set in, with a sample covering the glyphs it needs. */
const FACES = ['620 1em "Archivo Variable"', '400 1em "Inter Variable"', '500 1em "Geist Mono Variable"'];
const FACE_SAMPLE = 'Sebastián Mosquera Valencia 0123456789';

export interface Preloader {
  /** Resolves early in the panel lift (`PRELOADER.revealAt`): the hero entrance and the intro start on it. */
  readonly revealed: Promise<void>;
  /** Resolves once the preloader is gone, the scroll is unlocked and ScrollTrigger refreshed. */
  readonly done: Promise<void>;
  readonly dispose: Dispose;
}

export interface PreloaderOptions {
  readonly lenis: Lenis | null;
}

function fontsSignal(): Promise<void> {
  const fonts = document.fonts;
  if (!fonts) return Promise.resolve();
  return Promise.all(FACES.map((face) => fonts.load(face, FACE_SAMPLE).catch(noop)))
    .then(() => fonts.ready)
    .then(noop, noop);
}

function portraitSignal(): Promise<void> {
  const img = document.querySelector<HTMLImageElement>('[data-hero-portrait] img');
  if (!img) return Promise.resolve();
  return img.decode().then(noop, noop);
}

function loadSignal(): Promise<void> {
  if (document.readyState === 'complete') return Promise.resolve();
  return new Promise((resolve) => window.addEventListener('load', () => resolve(), { once: true }));
}

/**
 * Continuous odometer positions (in rows) of the hundreds, tens and ones columns for `v` in 0–100.
 * A column turns over while the one to its right rolls from 9 to its trailing 0, and 100 rests on
 * the trailing rows, so rolling the digits out never shows another digit below them.
 */
export function odometer(v: number): [number, number, number] {
  if (v >= 100) return [1, 10, 10];
  const ones = v % 10;
  const tens = (Math.floor(v / 10) % 10) + Math.max(0, ones - 9);
  const hundreds = Math.floor(v / 100) + Math.max(0, (v % 100) - 99);
  return [hundreds, tens, ones];
}

/** Horizontal scale (0–1) of the progress hairline for the displayed counter value `v` (0–100). */
export function meterScale(v: number): number {
  return Math.min(1, Math.max(0, v / 100));
}

/**
 * Id of the element a URL hash deep-links to (`null` without one, or for a malformed escape such as
 * `#%E0%A4%A`). A project link (`#project-<slug>`) names Projects: the sheet opens itself over it,
 * and closing it leaves the reader at the projects rather than at the top of the page.
 */
export function deepLinkSection(hash: string): string | null {
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  if (!id) return null;
  return id.startsWith('project-') ? 'projects' : id;
}

/** Re-applies the deep link; a failure there is reported and never aborts the preloader's exit. */
function safeRestore(lenis: Lenis | null): void {
  try {
    restoreDeepLink(lenis);
  } catch (error) {
    console.error('[preloader] could not restore the deep link', error);
  }
}

/** Scrolls to the section named by the URL hash. */
function restoreDeepLink(lenis: Lenis | null): void {
  const id = deepLinkSection(location.hash);
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const top = target.getBoundingClientRect().top + window.scrollY - margin;
  if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
  else window.scrollTo(0, top);
}

/**
 * Loading screen controller. Progress is real: fonts (35%), the hero portrait decode (35%) and
 * window load (30%); the counter chases that target and never runs backwards, and the hairline under
 * it draws in step. After the minimum time (1.4s, 0.45s on repeat visits) or the 4.5s hard cap, the
 * digits roll out while the hairline collapses, the status decodes "ready" and the panel lifts
 * (clip-path) while the hero rises 6vh into place. Scroll is
 * locked (Lenis stopped, `html.preloading`) until the lift starts; deep links are re-applied then
 * (when the preloader is skipped, once the rest of the boot has run).
 */
export function initPreloader(options: PreloaderOptions): Preloader {
  try {
    return runPreloader(options);
  } catch {
    // Never leave the page locked under a broken overlay.
    document.querySelector('[data-preloader]')?.remove();
    document.documentElement.classList.remove('preloading');
    options.lenis?.start();
    return { revealed: Promise.resolve(), done: Promise.resolve(), dispose: noop };
  }
}

function runPreloader({ lenis }: PreloaderOptions): Preloader {
  const html = document.documentElement;
  const root = document.querySelector<HTMLElement>('[data-preloader]');
  let resolveRevealed: () => void = noop;
  let resolveDone: () => void = noop;
  const revealed = new Promise<void>((resolve) => (resolveRevealed = resolve));
  const done = new Promise<void>((resolve) => (resolveDone = resolve));

  const skip = () => {
    root?.remove();
    html.classList.remove('preloading');
    resolveRevealed();
    resolveDone();
    // A microtask later: after the rest of the boot (pinned sections set their scroll length) has run.
    void done.then(() => safeRestore(lenis));
    return { revealed, done, dispose: noop };
  };
  // No overlay, reduced motion, or the fail-safe already showed the page: get out of the way.
  if (!root || prefersReducedMotion() || html.classList.contains('motion-failsafe')) return skip();

  const panel = root.querySelector<HTMLElement>('[data-preloader-panel]');
  const status = root.querySelector<HTMLElement>('[data-preloader-status]');
  const strips = [...root.querySelectorAll<HTMLElement>('[data-preloader-strip]')];
  const rolls = [...root.querySelectorAll<HTMLElement>('[data-preloader-roll]')];
  const track = root.querySelector<HTMLElement>('[data-preloader-track]');
  const fill = root.querySelector<HTMLElement>('[data-preloader-fill]');
  const scaleLabels = [...root.querySelectorAll<HTMLElement>('[data-preloader-scale]')];
  const follow = document.querySelector<HTMLElement>('[data-preloader-follow]');
  if (!panel || !status || strips.length !== 3) return skip();

  lenis?.stop();
  const quick = html.classList.contains('preload-quick');
  const minTime = quick ? PRELOADER.minQuick : PRELOADER.minFirst;
  const followY = window.innerHeight * 0.06;
  if (follow) gsap.set(follow, { y: followY });

  // ---- Progress ----
  const completed = new Set<Step>();
  let target = 0;
  let shown = 0;
  // The server-rendered status already reads the first step.
  let statusKey: string = 'fonts';
  let statusTween: gsap.core.Tween | null = null;
  const label = (key: string) => status.dataset[`step${key[0].toUpperCase()}${key.slice(1)}`] ?? '';
  const setStatus = (key: string) => {
    if (key === statusKey) return;
    statusKey = key;
    statusTween?.kill();
    statusTween = gsap.to(status, {
      duration: 0.5,
      ease: 'none',
      scrambleText: { text: label(key), chars: DECODE_CHARS, speed: 0.8, revealDelay: 0.1 },
    });
  };
  const complete = (step: Step) => {
    if (completed.has(step)) return;
    completed.add(step);
    target += WEIGHTS[step];
  };
  let alive = true;
  STEPS.forEach((step) => {
    const signal = step === 'fonts' ? fontsSignal() : step === 'portrait' ? portraitSignal() : loadSignal();
    void signal.then(() => alive && complete(step));
  });

  // ---- Counter: an odometer that chases the target, with the hairline drawing in step ----
  const written = ['', '', ''];
  let writtenFill = '';
  const render = (value: number) => {
    odometer(value).forEach((rows, i) => {
      const css = `translate3d(0, ${(-rows).toFixed(4)}em, 0)`;
      if (css !== written[i]) strips[i].style.transform = written[i] = css;
    });
    const css = `scaleX(${meterScale(value).toFixed(4)})`;
    if (fill && css !== writtenFill) fill.style.transform = writtenFill = css;
  };
  render(0);

  let exiting = false;
  const tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.1);
    const elapsed = performance.now() / 1000;
    const diff = target - shown;
    if (diff > 0) {
      // Chase the target (eased, never slower than 14/s), but before the minimum time pace the climb
      // so that 100 lands right on it, never earlier.
      const left = minTime - elapsed;
      const pace = left > dt ? ((100 - shown) / left) * dt : Infinity;
      const ease = diff * (1 - Math.exp(-6 * dt));
      shown += Math.min(diff, pace, Math.max(ease, 14 * dt));
      render(shown);
      setStatus(statusFor(shown));
    }
    if ((elapsed >= minTime && target >= 100 && shown >= 100) || elapsed >= PRELOADER.hardCap) exit();
  };
  gsap.ticker.add(tick);

  // ---- Exit ----
  let exitTl: gsap.core.Timeline | null = null;
  const unlock = () => {
    html.classList.remove('preloading');
    lenis?.start();
    safeRestore(lenis);
  };
  const finish = () => {
    root.remove();
    if (follow) gsap.set(follow, { clearProps: 'transform' });
    requestRefresh();
    resolveDone();
  };

  function exit() {
    if (exiting) return;
    exiting = true;
    gsap.ticker.remove(tick);
    setStatus('ready');
    const lift = PRELOADER.liftAt;
    exitTl = gsap.timeline({ onComplete: finish });
    // One window up (1em, read once here): the digits leave through the top of their masks.
    const rowHeight = rolls[0]?.parentElement?.offsetHeight ?? 0;
    exitTl.to(rolls, { y: -rowHeight, duration: PRELOADER.rollOut, ease: EASE.in, stagger: 0.05 }, 0);
    // The progress hairline collapses into its far end and its scale labels fade with the roll out.
    if (track) exitTl.to(track, { scaleX: 0, transformOrigin: '100% 50%', duration: PRELOADER.rollOut, ease: EASE.in }, 0);
    if (scaleLabels.length) exitTl.to(scaleLabels, { autoAlpha: 0, duration: PRELOADER.rollOut, ease: EASE.in }, 0);
    exitTl.call(unlock, undefined, lift);
    exitTl.set(panel, { pointerEvents: 'none' }, lift);
    exitTl.fromTo(
      panel,
      { clipPath: 'inset(0% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 100% 0%)', duration: DUR.curtain, ease: EASE.inOut },
      lift,
    );
    if (follow) exitTl.to(follow, { y: 0, duration: DUR.curtain, ease: EASE.inOut }, lift);
    exitTl.call(resolveRevealed, undefined, lift + DUR.curtain * PRELOADER.revealAt);
  }

  return {
    revealed,
    done,
    dispose: () => {
      alive = false;
      gsap.ticker.remove(tick);
      statusTween?.kill();
      exitTl?.kill();
      if (follow) gsap.set(follow, { clearProps: 'transform' });
      root.remove();
      html.classList.remove('preloading');
      lenis?.start();
      resolveRevealed();
      resolveDone();
    },
  };
}
