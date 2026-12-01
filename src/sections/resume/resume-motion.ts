import type Lenis from 'lenis';
import { combine, noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { fontsReady, MQ, requestRefresh } from '../../shared/motion/gsap';
import { mountPinnedSection } from '../../shared/motion/pinned/pinned-section';
import { bindSpanJumps, readTimeline } from './resume-lanes';
import { createResumeScene } from './resume-scene';
import { resumeStepWeights } from './resume-steps';
import { initResumeSwipe } from './resume-swipe';
import type { ResumeTimeline } from './resume-timeline';

/**
 * Pinned scroll distance per unit of step weight, in vh. The Resume weights total 5.44 (three jobs
 * growing with their lists, then the education sweep), so the pin is about 544vh, close to the
 * approved prototype's 532vh. Tune it by feel between 450 and 600vh of pin.
 */
export const RESUME_STEP_VH = 100;

export interface ResumeMotionOptions {
  /** Triggers arm once this resolves (the preloader's `revealed`); start states do not wait. */
  readonly ready: Promise<void>;
  /** Smooth scroller for the span jumps; `null` under reduced motion. */
  readonly lenis: Lenis | null;
}

/**
 * Static mode (wide screens without the pin): a span button jumps to its panel. Lenis and
 * `scrollIntoView` both honour the panels' `scroll-margin-top: var(--stuck-top)`, so the panel
 * lands right under the stuck section eyebrow either way.
 */
function bindStaticJumps(root: HTMLElement, lenis: Lenis | null): Dispose {
  return bindSpanJumps(root, (step) => {
    const panel = root.querySelector<HTMLElement>(`[data-swipe-track] > [data-resume-panel="${step}"]`);
    if (!panel) return;
    if (lenis) lenis.scrollTo(panel);
    else panel.scrollIntoView({ block: 'start' });
  });
}

/** List lines per job panel (duties plus achievements), in step order: each job's step grows with them. */
function listSizes(root: HTMLElement, jobs: number): number[] {
  return Array.from(
    { length: jobs },
    (_, step) => root.querySelectorAll(`[data-swipe-track] > [data-resume-panel="${step}"] [data-list-item]`).length,
  );
}

/**
 * Resume section motion (markup in `ResumeSection.astro`), one controller per layout:
 * - swipe (under 64rem): `initResumeSwipe`, the mini ruler follows the snapped card;
 * - static (64rem and up without the pin): the span buttons jump to their panels;
 * - pinned (`MQ.pinned`): `mountPinnedSection` sticks the stage and drives the dimension-line scene
 *   (`createResumeScene`) from the scroll; it owns its own matchMedia, so it is mounted beside the
 *   one above, not inside it.
 */
export function initResumeMotion({ ready, lenis }: ResumeMotionOptions): Dispose {
  const root = document.querySelector<HTMLElement>('[data-resume]');
  if (!root) return noop;
  // The section root is the pin track (`data-pin-track`); its stage is the first in-flow child.
  const stage = root.querySelector<HTMLElement>(':scope > [data-pin-stage]');

  // Read before anything is created, so a markup that cannot be read leaves nothing to undo. It runs
  // while the client boot lists its inits: logged, never rethrown, so the inits after it still run.
  let pin: { readonly stage: HTMLElement; readonly timeline: ResumeTimeline; readonly weights: number[] } | null = null;
  if (stage) {
    try {
      const timeline = readTimeline(root);
      const educationCount = root.querySelectorAll('[data-swipe-track] [data-edu-card]').length;
      pin = { stage, timeline, weights: resumeStepWeights(listSizes(root, timeline.work.length), educationCount) };
    } catch (error) {
      console.error('[resume] the section markup cannot be read; its motion stays off', error);
      return noop;
    }
  }

  const mm = gsap.matchMedia();
  mm.add({ swipe: '(max-width: 63.999rem)', wide: '(min-width: 64rem)', pinned: MQ.pinned }, (context) => {
    const { swipe = false, wide = false, pinned = false } = context.conditions ?? {};
    if (swipe) return initResumeSwipe(root);
    if (wide && !pinned) return bindStaticJumps(root, lenis);
    return undefined;
  });

  let pinned: Dispose = noop;
  if (pin) {
    const { timeline, weights } = pin;
    pinned = mountPinnedSection({
      track: root,
      stage: pin.stage,
      weights,
      lenis,
      stepVh: RESUME_STEP_VH,
      scene: (controls) => createResumeScene(root, controls, { ready, timeline, weights }),
    });
  }
  // Late font swaps change the section's height and the label widths the chart measures on refresh.
  void fontsReady().then(requestRefresh);

  return combine([() => mm.revert(), pinned]);
}
