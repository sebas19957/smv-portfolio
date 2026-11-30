import type Lenis from 'lenis';
import { combine, noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { fontsReady, MQ, requestRefresh } from '../../shared/motion/gsap';
import { mountPinnedSection } from '../../shared/motion/pinned/pinned-section';
import { skillsStepWeights } from './camera';
import { bindCategoryBar } from './category-bar';
import { createSkillsScene } from './skills-scene';
import { initSkillsSwipe } from './skills-swipe';

/**
 * Pinned scroll distance per unit of step weight, in vh. The Skills weights total 7.94 (overview,
 * seven series growing with their size, final zoom-out), so the pin is about 381vh: the scroll
 * length of the approved prototype. The shared default (80vh) would make it about 635vh.
 */
export const SKILLS_STEP_VH = 48;

export interface SkillsMotionOptions {
  /** Triggers arm once this resolves (the preloader's `revealed`); start states do not wait. */
  readonly ready: Promise<void>;
  /** Smooth scroller for the category-bar jumps; `null` under reduced motion. */
  readonly lenis: Lenis | null;
}

/**
 * Static mode (wide screens without the pin): the category bar jumps to a series list. Lenis and
 * `scrollIntoView` both honour the series' `scroll-margin-top: var(--stuck-top)`, so the list lands
 * right under the stuck section eyebrow either way.
 */
function bindStaticJumps(root: HTMLElement, lenis: Lenis | null): Dispose {
  const barEl = root.querySelector<HTMLElement>('[data-skills-bar]');
  if (!barEl) return noop;
  const bar = bindCategoryBar(barEl, (index) => {
    const series = root.querySelector<HTMLElement>(`[data-swipe-track] > [data-series="${index}"]`);
    if (!series) return;
    if (lenis) lenis.scrollTo(series);
    else series.scrollIntoView({ block: 'start' });
  });
  return bar.dispose;
}

/** Rows per series list, in series order: the series stops' weights grow with them. */
function seriesSizes(root: HTMLElement): number[] {
  return [...root.querySelectorAll<HTMLElement>('[data-swipe-track] > [data-series]')].map(
    (series) => series.querySelectorAll('[data-row]').length,
  );
}

/**
 * Skills section motion (markup in `SkillsSection.astro`), one controller per layout:
 * - swipe (under 64rem): `initSkillsSwipe`, the bar follows the snapped card and sweeps its meters;
 * - static (64rem and up without the pin): the bar jumps to a series list;
 * - pinned (`MQ.pinned`): `mountPinnedSection` sticks the stage and drives the camera scene
 *   (`createSkillsScene`) from the scroll; it owns its own matchMedia, so it is mounted beside the
 *   one above, not inside it.
 */
export function initSkillsMotion({ ready, lenis }: SkillsMotionOptions): Dispose {
  const root = document.querySelector<HTMLElement>('[data-skills]');
  if (!root) return noop;
  const mm = gsap.matchMedia();

  mm.add({ swipe: '(max-width: 63.999rem)', wide: '(min-width: 64rem)', pinned: MQ.pinned, motion: MQ.motion }, (context) => {
    const { swipe = false, wide = false, pinned = false, motion = false } = context.conditions ?? {};
    if (swipe) return initSkillsSwipe(root, { motion, ready });
    if (wide && !pinned) return bindStaticJumps(root, lenis);
    return undefined;
  });

  // The section root is the pin track (`data-pin-track`); its stage is the first in-flow child.
  const stage = root.querySelector<HTMLElement>(':scope > [data-pin-stage]');
  const pinned = stage
    ? mountPinnedSection({
        track: root,
        stage,
        weights: skillsStepWeights(seriesSizes(root)),
        lenis,
        stepVh: SKILLS_STEP_VH,
        scene: (controls) => createSkillsScene(root, controls, { ready }),
      })
    : noop;
  // Late font swaps change the HUD and panel metrics the scene measures on refresh.
  void fontsReady().then(requestRefresh);

  return combine([() => mm.revert(), pinned]);
}
