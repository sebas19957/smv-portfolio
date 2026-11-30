import type Lenis from 'lenis';
import { noop, type Dispose } from '../../lib/dispose';
import gsap, { MQ, requestRefresh, ScrollTrigger } from '../gsap';
import { stepOfTarget } from './step-focus';
import { createStepModel, pinLength, stepScrollY, type StepModel, type StepPosition } from './step-model';

/** Scroll distance of one weight unit, in vh. Shared default: a section overrides it with the `stepVh` option. */
export const PIN_STEP_VH = 80;
/** Seconds the scrubbed progress lags behind the scroll. */
export const PIN_SCRUB = 0.5;
/** Seconds of a Lenis jump to a step's start. */
export const PIN_JUMP_DURATION = 1.2;
/**
 * Set on `<html>` while any pinned section holds the viewport (its track has `data-pin-active`),
 * so fixed page chrome can step aside for the section's own HUD.
 */
export const PIN_ENGAGED = 'data-pin-engaged';

/** Several sections may pin: the flag follows whether any of them is active, not the last toggle. */
function syncEngaged(): void {
  const engaged = document.querySelector('[data-pin-track][data-pin-active]') !== null;
  document.documentElement.toggleAttribute(PIN_ENGAGED, engaged);
}

/** Removes what the pinned mode put on the track (and its mirror on `<html>`). */
function unpin(track: HTMLElement): void {
  track.removeAttribute('data-pinned');
  track.removeAttribute('data-pin-active');
  syncEngaged();
  track.style.removeProperty('--pin-length');
  if (!track.style.length) track.removeAttribute('style'); // browsers keep an empty style="" otherwise
}

export interface PinnedControls {
  readonly model: StepModel;
  /** Scrolls to the start of `step` (Lenis when available). No-op while the scene is being built and after the mode exits. */
  scrollToStep(step: number, options?: { readonly immediate?: boolean }): void;
}

/**
 * `render` and `measure` run with the mode's matchMedia context current (GSAP runs tween and
 * ScrollTrigger callbacks inside the context that created them), so a tween they create directly is
 * recorded there and grows it for the whole mode. Scenes create their tweens through their own
 * detached context instead (`detachedContext` and `ownIn` from `shared/motion/detached-context`).
 */
export interface PinnedScene {
  /** Called on every scrubbed frame, with the matchMedia context current. */
  render(progress: number, position: StepPosition): void;
  /** Called after each ScrollTrigger refresh, before the redraw, with the matchMedia context current. */
  measure?(): void;
  /** Must clear every inline style the scene wrote (and revert its own tweens). */
  readonly dispose: Dispose;
}

export interface PinnedSectionOptions {
  /** `[data-pin-track]`: gets `data-pinned`, `--pin-length` and `data-pin-active` (mirrored on `<html>` as `PIN_ENGAGED`). */
  readonly track: HTMLElement;
  /**
   * `[data-pin-stage]`: the track's first in-flow child, made sticky by pinned.css. The track has no
   * padding or border: the scroll range assumes the stage's top is the track's top and that the
   * track is exactly its scroll length taller than the stage.
   */
  readonly stage: HTMLElement;
  readonly weights: readonly number[];
  readonly lenis: Lenis | null;
  /** Scroll distance of one weight unit, in vh (default `PIN_STEP_VH`). */
  readonly stepVh?: number;
  /** Media query that enables the pinned mode (default `MQ.pinned`). */
  readonly query?: string;
  readonly scene: (controls: PinnedControls) => PinnedScene;
}

/**
 * Pins `stage` with CSS sticky inside a `track` grown by the steps' scroll length, and feeds the
 * scene a scrubbed progress read by ScrollTrigger (no ScrollTrigger pin, no snap). Focus landing
 * in another step (`[data-pin-step]`) jumps there. Leaving the query's mode disposes the scene
 * and removes every attribute, inline style and listener the controller added. A scene factory or
 * dispose that throws is logged, never rethrown: the section is left unpinned, the rest of the page
 * still boots, and other sections reverting on the same media change still do.
 */
export function mountPinnedSection(options: PinnedSectionOptions): Dispose {
  const { track, stage, lenis } = options;
  const model = createStepModel(options.weights);
  const mm = gsap.matchMedia();

  mm.add(options.query ?? MQ.pinned, () => {
    track.dataset.pinned = '';
    track.style.setProperty('--pin-length', pinLength(model, options.stepVh ?? PIN_STEP_VH));

    let trigger: ScrollTrigger | null = null;
    const controls: PinnedControls = {
      model,
      scrollToStep(step, { immediate = false } = {}) {
        if (!trigger) return;
        const y = stepScrollY(model, step, trigger.start, trigger.end);
        if (lenis) lenis.scrollTo(y, { duration: PIN_JUMP_DURATION, immediate });
        else window.scrollTo({ top: y });
      },
    };

    let scene: PinnedScene;
    try {
      scene = options.scene(controls);
    } catch (error) {
      // The section stays readable in its unpinned layout, and the rest of the page still boots.
      unpin(track);
      console.error('[pinned-section] the scene failed to mount; the section stays unpinned', error);
      return noop;
    }
    const proxy = { p: 0 };
    const draw = () => scene.render(proxy.p, model.locate(proxy.p));
    const stuckTop = () => parseFloat(getComputedStyle(stage).top) || 0;
    const span = () => Math.max(1, track.offsetHeight - stage.offsetHeight);

    const tween = gsap.to(proxy, {
      p: 1,
      ease: 'none',
      onUpdate: draw,
      scrollTrigger: {
        trigger: track,
        start: () => `top ${stuckTop()}px`,
        end: () => `+=${span()}`,
        scrub: PIN_SCRUB,
        invalidateOnRefresh: true,
        onRefresh: () => {
          scene.measure?.();
          draw();
        },
      },
    });
    trigger = tween.scrollTrigger ?? null;

    // `data-pin-active` while the stage is stuck, its exact first and last scroll positions included:
    // a trigger is active only strictly inside its range, and a nav jump lands right on the pin start.
    ScrollTrigger.create({
      trigger: track,
      start: () => `top ${stuckTop() + 1}px`,
      end: () => `+=${span() + 2}`,
      onToggle: (self) => {
        track.toggleAttribute('data-pin-active', self.isActive);
        syncEngaged();
      },
    });

    // Only keyboard-style focus jumps, and only once per element: the browser re-dispatches focusin
    // on the still-focused element when the window or tab comes back, and must not yank the page.
    let lastFocused: EventTarget | null = null;
    const onFocusIn = (event: FocusEvent) => {
      const { target } = event;
      if (target === lastFocused) return;
      lastFocused = target;
      if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
      const step = stepOfTarget(target, track);
      // Raw scroll progress (not the scrubbed proxy): where the page is, not where the scene has caught up to.
      if (step >= 0 && trigger && model.locate(trigger.progress).step !== step) {
        controls.scrollToStep(step, { immediate: true });
      }
    };
    // A window blur has no relatedTarget, so the element is remembered across it.
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Element && !track.contains(next)) lastFocused = null;
    };
    track.addEventListener('focusin', onFocusIn);
    track.addEventListener('focusout', onFocusOut);

    scene.measure?.();
    draw();
    requestRefresh();

    // matchMedia has already reverted the tween and both ScrollTriggers when this runs.
    return () => {
      trigger = null;
      track.removeEventListener('focusin', onFocusIn);
      track.removeEventListener('focusout', onFocusOut);
      // Never throws: other pinned sections revert on the same media change.
      try {
        scene.dispose();
      } catch (error) {
        console.error('[pinned-section] the scene failed to dispose; the section is unpinned anyway', error);
      } finally {
        unpin(track);
        requestRefresh();
      }
    };
  });

  return () => mm.revert();
}
