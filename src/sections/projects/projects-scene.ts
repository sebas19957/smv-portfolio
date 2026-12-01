import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes, removeInline } from '../../shared/lib/inline-style';
import { detachedContext, ownIn, pruneFinished } from '../../shared/motion/detached-context';
import gsap, { ScrollTrigger, SplitText } from '../../shared/motion/gsap';
import { PIN_JUMP_DURATION, PIN_SCRUB, type PinnedControls, type PinnedScene } from '../../shared/motion/pinned/pinned-section';
import type { StepPosition } from '../../shared/motion/pinned/step-model';
import { plateSize, sceneOrigin } from './exploded-geometry';
import { bindPartTabs } from './part-tabs';
import { loadPlateImages, unloadPlateImages } from './plate-images';
import { plateForPart } from './plates';
import { createProductStage } from './product-stage';
import { createProjectsChrome, setAccent } from './projects-chrome';
import { createFloorView } from './projects-floor';
import { enterInfo, finishExit, infoElements, leaveInfo, measureTabs, moveIndicator, readInfo, selectedPart, swapInfo, type InfoProduct } from './projects-info';
import { gatedStep, stepsToLoad } from './projects-model';
import type { ProjectsRail } from './projects-rail';
import { recordText, restoreTexts } from './recorded-text';

export interface ProjectsScene extends PinnedScene {
  /** Rail and Next: gates on `step`, then `controls.scrollToStep(step)`. */
  jump(step: number): void;
  /** Deep link: gates on `product`, selects `part` at once, then scrolls there without smoothing. */
  reveal(product: number, part: number): void;
}

export interface ProjectsSceneOptions {
  /** The scene starts once this resolves (the preloader's `revealed`); start states do not wait. */
  readonly ready: Promise<void>;
  readonly rail: ProjectsRail | null;
}

/** Summary line splits (masked lines; `autoSplit` re-splits them, so `lines` is read at each use). */
const SPLIT = { type: 'lines', mask: 'lines', linesClass: 'xv-line', aria: 'none', autoSplit: true } as const;
/** Where the section's top starts the scene, as a fraction of the viewport height. */
const ENTER_AT = 0.72;
/** A jump's or reveal's gate lets go after the Lenis move and the scrub, plus a margin. */
const GATE_HOLD = PIN_JUMP_DURATION + PIN_SCRUB + 0.3;
interface Product extends InfoProduct {
  /** Each plate's part (`data-xv-part`), plate order. */
  readonly plateParts: readonly number[];
}

/**
 * The pinned Projects scene (mounted by `mountPinnedSection`; markup in `ProjectsSection.astro`):
 * one product per step. A step change hands over (`projects-info.ts`): the old product's info
 * leaves while its stack collapses and sinks, and the new one's info enters while its stack
 * assembles. The chrome follows (`projects-chrome.ts`: odometer, footer, Next) and so does the rail.
 * Tabs and plates select a part: the panels cross-fade and the stack opens the gap above its plate.
 * Jumps (rail, Next) and deep links hold the shown product until the scroll reaches their target.
 * Every frame chases the view tilt and draws the floor (`projects-floor.ts`) and the visible stacks.
 *
 * Everything is recorded in one detached context (`ownIn`), pruned at each activation; `dispose`
 * (a mode switch) reverts it and writes back every style, attribute, class and text it changed.
 */
export function createProjectsScene(root: HTMLElement, controls: PinnedControls, options: ProjectsSceneOptions): ProjectsScene {
  const { rail } = options;
  const q = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = root) => scope.querySelector<E>(selector);
  const qa = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = root) => [...scope.querySelectorAll<E>(selector)];
  const ctx = detachedContext(root);
  const own = ownIn(ctx);

  const lis = qa('[data-swipe-track] > [data-xv-product]').sort((a, b) => Number(a.dataset.xvProduct) - Number(b.dataset.xvProduct));
  const count = lis.length;
  const floor = createFloorView(root, q(':scope > [data-pin-stage]') ?? root);
  const names = lis.map((li) => li.dataset.xvName ?? '');
  const chrome = createProjectsChrome(root, names, ctx, () => jump(from() + 1));

  // ---------- The server markup, recorded before anything is written ----------
  const styled = [...lis.flatMap(infoElements), ...lis.flatMap((li) => qa('[data-xv-ind]', li))];
  const restoreStyles = keepStyleAttributes(styled);
  const classed = lis.map((el) => [el, el.getAttribute('class')] as const);
  const metas = lis.flatMap((li) => recordText(q('[data-xv-meta]', li)));

  // ---------- State ----------
  let alive = true;
  let armed = false;
  let entered = false;
  let started = false;
  let inView = false;
  let shown = -1;
  let pending: number | null = null;
  let gateTimer: gsap.core.Tween | null = null;
  let lastProgress = 0;
  let lastPosition: StepPosition = { step: 0, localProgress: 0 };
  const loaded = new Set<number>();
  const listening = new AbortController();
  const splits: SplitText[] = [];
  /** The stages and tab bindings built so far: `dispose` undoes them, a failed build included. */
  const built: Dispose[] = [];
  let products: Product[] = [];

  const split = (el: HTMLElement | null): SplitText | null => {
    if (!el) return null;
    let made!: SplitText;
    own(() => {
      made = SplitText.create(el, SPLIT);
    });
    splits.push(made);
    return made;
  };

  function buildProduct(el: HTMLElement, i: number): Product {
    const info = readInfo(el, split);
    const stage = createProductStage(el, ctx);
    built.push(stage.dispose);
    const tabs = bindPartTabs(el, (k) => selectPart(i, k));
    built.push(tabs.dispose);
    const plateParts = qa('[data-xv-axo] > [data-xv-plate]', el).map((plate) => Number(plate.dataset.xvPart) || 0);
    return { ...info, el, stage, tabs, plateParts };
  }

  const clampStep = (step: number) => Math.min(count - 1, Math.max(0, Math.trunc(step)));
  const from = () => (shown >= 0 ? shown : lastPosition.step);

  // ---------- Plate images: current, next and any visited (preflight F9) ----------
  function load(steps: readonly number[]): void {
    for (const k of steps) {
      if (loaded.has(k) || !products[k]) continue;
      loaded.add(k);
      loadPlateImages(products[k].el);
    }
  }

  function go(i: number): void {
    pruneFinished(ctx);
    const prev = shown;
    const direction: 1 | -1 = prev < 0 || i > prev ? 1 : -1;
    // All in `own`: finishing a swap or an exit renders tweens for the first time, and GSAP records
    // the start states it creates then in whatever context is current (the mode's, during `render`).
    own(() => {
      products.forEach((p, k) => {
        if (k !== prev && k !== i) finishExit(p);
      });
      if (prev >= 0) leaveInfo(products[prev], direction, ctx);
      shown = i;
      enterInfo(products[i], direction, prev >= 0, ctx);
      rail?.set(i);
      chrome.show(i, selectedPart(products[i]));
    });
    load(stepsToLoad(i, direction, count));
  }

  // ---------- Gate (jumps and deep links) ----------
  function release(): void {
    pending = null;
    gateTimer?.kill();
    gateTimer = null;
  }

  /** Holds the shown product until the scroll reaches `step`, or until the hold runs out (F4: one timer). */
  function gate(step: number): void {
    gateTimer?.kill();
    pending = step;
    own(() => {
      const timer = gsap.delayedCall(GATE_HOLD, () => {
        if (gateTimer !== timer) return;
        release();
        follow();
      });
      gateTimer = timer;
    });
  }

  /** Shows the step under the scroll, unless a jump holds the shown one. */
  function follow(): void {
    if (!alive || !started) return;
    const gated = gatedStep(lastPosition.step, shown, pending);
    if (gated.pending === null && pending !== null) release();
    if (gated.step >= 0 && gated.step !== shown) go(gated.step);
  }

  function maybeStart(): void {
    if (!alive || !armed) return;
    if (!started && (entered || lastProgress > 0)) {
      started = true;
      chrome.start();
    }
    follow();
  }

  // ---------- Parts ----------
  function selectPart(i: number, k: number, options: { readonly instant?: boolean; readonly plate?: number } = {}): void {
    const p = products[i];
    if (!alive || !p?.parts[k]) return;
    const instant = options.instant === true;
    // In `own` for the same reason as `go`: finishing the swap renders its tweens.
    own(() => {
      p.swap?.progress(1); // the running swap ends first: its panel is the one shown
      const prior = p.tabs.selected;
      if (prior === k && !instant) return;
      // F7: an explicit `false` defers the panel to the swap's SWAP.at.
      p.tabs.select(k, { showPanel: instant });
      setAccent(p.el, p.parts[k].accent);
      moveIndicator(p, k, instant, ctx);
      p.stage.select(options.plate ?? plateForPart(p.plateParts, k), { instant });
      if (i === shown) chrome.showPart(selectedPart(p));
      if (!instant) swapInfo(p, prior, k, ctx);
    });
  }

  function selectPlate(i: number, j: number): void {
    const p = products[i];
    if (!p || !Number.isInteger(j) || j < 0 || j >= p.plateParts.length) return;
    p.stage.select(j);
    const part = p.plateParts[j];
    if (part !== p.tabs.selected) selectPart(i, part, { plate: j });
  }

  function frame(_time: number, deltaMs: number): void {
    if (!alive || !inView) return;
    const view = floor.draw(lastProgress, products[shown]?.stage.origin ?? null, deltaMs / 1000);
    for (const p of products) p.stage.render(view);
  }

  // ---------- Mount ----------
  // A step that throws undoes what was built before it, then rethrows: `mountPinnedSection` leaves
  // the section unpinned, as the server rendered it.
  try {
    products = lis.map(buildProduct);
    chrome.mount();
  } catch (error) {
    try {
      teardown();
    } catch {
      // The build's own error is the one to report.
    }
    throw error;
  }

  void options.ready.then(arm).catch((error: unknown) => {
    // Never started, the scene never decodes the HUD texts in: they must not stay blank.
    chrome.restoreHud();
    console.error('[projects] the scene failed to arm; it stays at rest', error);
  });

  function arm(): void {
    if (!alive) return; // disposed first (preflight F13): build nothing
    armed = true;
    load([0, 1]);
    const visibility: ScrollTrigger[] = [];
    own(() => {
      const onEnter = () => {
        entered = true;
        maybeStart();
      };
      // The section root is the pin track.
      ScrollTrigger.create({ trigger: root, start: `top ${ENTER_AT * 100}%`, once: true, onEnter });
      visibility.push(
        ScrollTrigger.create({
          trigger: root,
          start: 'top bottom',
          end: 'bottom top',
          onToggle: (self) => {
            inView = self.isActive;
          },
        }),
      );
    });
    // Made with the section already past them (a switch back to the pin with it in view), the
    // triggers report only on the next scroll: the scene must not wait for it.
    const rect = root.getBoundingClientRect();
    if (rect.top <= window.innerHeight * ENTER_AT) entered = true;
    inView = visibility[0]?.isActive === true || (rect.top < window.innerHeight && rect.bottom > 0);
    maybeStart();
  }

  // Plates and callouts are a pointer shortcut for their part's tab (not buttons: they are aria-hidden).
  root.addEventListener(
    'click',
    (event) => {
      const hit = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-xv-plate], [data-xv-callout]') : null;
      const li = hit?.closest<HTMLElement>('[data-xv-product]');
      const i = products.findIndex((p) => p.el === li);
      if (!hit || i < 0 || i !== shown) return;
      selectPlate(i, Number(hit.dataset.xvPlate ?? hit.dataset.xvCallout));
    },
    { signal: listening.signal },
  );
  gsap.ticker.add(frame);

  function jump(step: number): void {
    if (!alive || !Number.isFinite(step) || count === 0) return;
    const target = clampStep(step);
    gate(target);
    load(stepsToLoad(target, target >= from() ? 1 : -1, count));
    controls.scrollToStep(target);
  }

  return {
    jump,

    reveal(product, part) {
      if (!alive || !products[product]) return;
      gate(product);
      selectPart(product, part, { instant: true });
      load(stepsToLoad(product, product >= from() ? 1 : -1, count));
      controls.scrollToStep(product, { immediate: true });
    },

    render(progress, position) {
      if (!alive) return;
      lastProgress = progress;
      lastPosition = position;
      rail?.progress(progress);
      chrome.progress(position.localProgress);
      if (armed) load([position.step - 1, position.step, position.step + 1]);
      maybeStart();
    },

    measure() {
      if (!alive) return;
      const stage = floor.measure();
      const plate = plateSize(stage);
      root.style.setProperty('--xv-pw', `${plate.width}px`);
      root.style.setProperty('--xv-ph', `${plate.height}px`);
      for (const p of products) {
        measureTabs(p);
        moveIndicator(p, p.tabs.selected, true, ctx);
        p.stage.setGeometry(stage, plate);
      }
      floor.place(products[shown]?.stage.origin ?? sceneOrigin([0], stage));
    },

    dispose: teardown,
  };

  /**
   * The scene's dispose; also undoes a build that threw part way (only what it built is undone). A
   * stage or tab binding that throws does not stop the rest: its error is rethrown at the end.
   */
  function teardown(): void {
    if (!alive) return;
    const errors: unknown[] = [];
    // 1. Nothing runs any more.
    alive = false;
    gsap.ticker.remove(frame);
    listening.abort();
    release();
    // 2. Tabs and stages, and the scene's own running timelines.
    for (const p of products) {
      p.swap?.kill();
      p.info?.kill();
      p.move?.kill();
    }
    for (const undo of built.splice(0).reverse()) {
      try {
        undo();
      } catch (error) {
        errors.push(error);
      }
    }
    // 3. The context: splits, triggers and every tween still recorded.
    splits.forEach((made) => made.revert());
    ctx.revert();
    // 4. What the reverted and the pruned tweens left (outside every context, so nothing records the clearing).
    const left = styled.filter((el) => el.hasAttribute('style'));
    if (left.length) ctx.ignore(() => gsap.set(left, { clearProps: 'transform,opacity,clipPath,visibility' }));
    restoreStyles();
    // 5. Classes, attributes, custom properties and texts, as the server rendered them (the
    // revert fired the decodes at their start, so the texts go back after it).
    for (const [el, value] of classed) {
      if (value === null) el.removeAttribute('class');
      else el.setAttribute('class', value);
    }
    for (const p of products) {
      p.el.removeAttribute('data-xv-active');
      p.el.removeAttribute('data-xv-shown');
    }
    removeInline(root, '--xv-pw', '--xv-ph');
    floor.dispose();
    chrome.dispose();
    restoreTexts(metas);
    // 6. Plate images and the rail marks.
    unloadPlateImages(root);
    loaded.clear();
    rail?.clear();
    shown = -1;
    pending = null;
    if (errors.length) throw errors[0];
  }
}
