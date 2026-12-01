import type Lenis from 'lenis';
import { combine, noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { fontsReady, MQ, requestRefresh, ScrollTrigger } from '../../shared/motion/gsap';
import { jumpTo } from '../../shared/motion/jump-to';
import { mountPinnedSection } from '../../shared/motion/pinned/pinned-section';
import { locateSlug, projectStepWeights, type PartLocation } from './projects-model';
import { bindRail } from './projects-rail';
import { createProjectsScene, type ProjectsScene } from './projects-scene';
import { initProjectsSwipe, type ProjectsSwipe } from './projects-swipe';

/**
 * Pinned scroll distance per unit of step weight, in vh (a product weighs 1, plus 0.15 per extra
 * part: `projectStepWeights`). The pin is this times the sum of the weights (`pinLength`), which
 * keeps it near the prototype's 80vh per product. Tune it by feel: the whole pin between about 700
 * and 950vh.
 */
export const PROJECTS_STEP_VH = 70;
/** The longest a deep link waits for the layout to settle (the next ScrollTrigger refresh), ms. */
const REFRESH_WAIT_MS = 1500;

export interface ProjectsMotionOptions {
  /** Triggers arm once this resolves (the preloader's `revealed`); start states do not wait. */
  readonly ready: Promise<void>;
  /** Smooth scroller for the rail jumps; `null` under reduced motion. */
  readonly lenis: Lenis | null;
}

export interface ProjectsMotion {
  readonly dispose: Dispose;
  /**
   * Brings the product holding the part `slug` into view with that part selected, at once. Resolves
   * once it is in place (at once for no slug or an unknown one); never rejects. It first waits for
   * the next ScrollTrigger refresh, unless `refresh` is `false`: a navigation inside the open sheet
   * has not moved the layout, and a refresh under the sheet's scroll lock would measure the triggers
   * without the page's scrollbar.
   */
  reveal(slug: string | null, options?: RevealOptions): Promise<void>;
}

export interface RevealOptions {
  /** Waits for the next ScrollTrigger refresh first (default `true`). */
  readonly refresh?: boolean;
}

const STUB: ProjectsMotion = { dispose: noop, reveal: () => Promise.resolve() };
const NO_JUMP: (step: number) => void = () => {};

/** Resolves on the next ScrollTrigger refresh after requesting one, or after `REFRESH_WAIT_MS`. */
function nextRefresh(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      ScrollTrigger.removeEventListener('refresh', done);
      resolve();
    };
    const timer = window.setTimeout(done, REFRESH_WAIT_MS);
    ScrollTrigger.addEventListener('refresh', done);
    requestRefresh();
  });
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Scrolls `el` to the top of the viewport at once (its `scroll-margin-top` honoured), even while Lenis is stopped. */
function scrollAtOnce(el: HTMLElement, lenis: Lenis | null): void {
  if (lenis) lenis.scrollTo(el, { immediate: true, force: true });
  else el.scrollIntoView({ block: 'start' });
}

/**
 * Runs `move` with Lenis running: Lenis ignores `scrollTo` while stopped, as it is under an open
 * project sheet, and the pinned jump (`controls.scrollToStep`) passes no `force`.
 */
function withLenisRunning(lenis: Lenis | null, move: () => void): void {
  const stopped = lenis?.isStopped === true;
  if (stopped) lenis.start();
  try {
    move();
  } finally {
    if (stopped) lenis.stop();
  }
}

/**
 * Projects section motion (markup in `ProjectsSection.astro`). The rail is bound once, for every
 * layout; a tick calls whatever jump the current layout installed:
 * - swipe (under 64rem): `initProjectsSwipe` binds the part tabs and follows the snapped card on
 *   the rail; a tick scrolls the track to its card;
 * - static (64rem and up without the pin): a tick scrolls its product row into view (Lenis and
 *   `scrollIntoView` both honour the rows' `scroll-margin-top: var(--stuck-top)`);
 * - pinned (`MQ.pinned`): `mountPinnedSection` pins the stage and mounts `createProjectsScene`, one
 *   product per step; a tick (or Next) jumps to its step behind the scene's gate. Until the scene
 *   has mounted, and if it fails to, the static row jump stays installed.
 */
export function initProjectsMotion({ ready, lenis }: ProjectsMotionOptions): ProjectsMotion {
  const root = document.querySelector<HTMLElement>('[data-xv]');
  if (!root) return STUB;

  let jump = NO_JUMP;
  /** The wide layouts' row jump: the pin's default until its scene mounts, and again once it goes. */
  let rowJump = NO_JUMP;
  let swipe: ProjectsSwipe | null = null;
  /** The mounted pinned scene, for the deep link. */
  let active: ProjectsScene | null = null;
  const rail = bindRail(root, (step) => jump(step));

  // Each mode's cleanup resets `jump` (and `swipe`, `active`) only while they still hold its own:
  // the layouts switch one after the other, so the next mode may already have installed its handler.
  // This matchMedia is created before the pin's (preflight F14).
  const mm = gsap.matchMedia();
  mm.add({ swipe: MQ.swipe, wide: MQ.wideLayout }, (context) => {
    const { swipe: narrow = false, wide = false } = context.conditions ?? {};
    if (narrow) {
      const own = initProjectsSwipe(root, rail);
      const toCard = (step: number) => own.scrollTo(step);
      swipe = own;
      jump = toCard;
      return () => {
        own.dispose();
        if (swipe === own) swipe = null;
        if (jump === toCard) jump = NO_JUMP;
      };
    }
    if (wide) {
      // Under the pin too: a scene that fails to mount leaves the static layout, and its jump with it.
      // The pin's matchMedia runs after this one, so a mounted scene installs its own jump over it.
      const toRow = (step: number) => {
        const row = root.querySelector<HTMLElement>(`[data-swipe-track] > [data-xv-product="${step}"]`);
        if (row) jumpTo(row, lenis);
      };
      rowJump = toRow;
      jump = toRow;
      return () => {
        if (rowJump === toRow) rowJump = NO_JUMP;
        if (jump === toRow) jump = NO_JUMP;
      };
    }
    return undefined;
  });

  const stage = root.querySelector<HTMLElement>(':scope > [data-pin-stage]');
  const partCounts = [...root.querySelectorAll('[data-swipe-track] > [data-xv-product]')].map((product) => product.querySelectorAll('[data-xv-tab]').length || 1);
  const pin = stage && partCounts.length
    ? mountPinnedSection({
        track: root,
        stage,
        weights: projectStepWeights(partCounts),
        lenis,
        stepVh: PROJECTS_STEP_VH,
        scene: (controls) => {
          const scene = createProjectsScene(root, controls, { ready, rail });
          const sceneJump = (step: number) => scene.jump(step);
          active = scene;
          jump = sceneJump;
          return {
            render: (progress, position) => scene.render(progress, position),
            measure: () => scene.measure?.(),
            dispose: () => {
              if (active === scene) active = null;
              if (jump === sceneJump) jump = rowJump;
              scene.dispose();
            },
          };
        },
      })
    : noop;
  // Late font swaps change the product names' wrapping, so the section's height.
  void fontsReady().then(requestRefresh);

  const products = [...root.querySelectorAll<HTMLElement>('[data-swipe-track] > [data-xv-product]')];
  const slugs = products.map((product) => [...product.querySelectorAll<HTMLElement>('[data-xv-slug]')].map((panel) => panel.dataset.xvSlug ?? ''));

  /** Puts the part in place in the current layout, at once. */
  const place = ({ product, part }: PartLocation) => {
    const scene = active;
    if (scene) {
      withLenisRunning(lenis, () => scene.reveal(product, part));
      return;
    }
    if (swipe) {
      scrollAtOnce(root, lenis);
      swipe.scrollTo(product, { immediate: true });
      swipe.select(product, part);
      return;
    }
    const panel = products[product]?.querySelector<HTMLElement>(`[data-xv-panel="${part}"]`);
    if (panel) scrollAtOnce(panel, lenis);
  };

  const reveal = async (slug: string | null, { refresh = true }: RevealOptions = {}): Promise<void> => {
    try {
      const at = slug ? locateSlug(slugs, slug) : null;
      if (!at) return;
      // The preloader's exit and late fonts move the layout: place the part on fresh measurements.
      if (refresh) await nextRefresh();
      place(at);
      await nextFrame();
    } catch {
      // A deep link that cannot be placed leaves the page where it is; the sheet still opens.
    }
  };

  return { dispose: combine([() => mm.revert(), pin, rail.dispose]), reveal };
}
