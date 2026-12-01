import { noop, type Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes } from '../../shared/lib/inline-style';

export interface ProjectsRail {
  /** Marks `step`'s tick current (`aria-current="step"`) and the ticks before it done (`data-xv-done`). */
  set(step: number): void;
  /** Fills the rail's line to `value` (0–1 of the pin), as a `scaleY`. */
  progress(value: number): void;
  /** Removes the marks and the fill. */
  clear(): void;
  /** Clears, removes the listener and disables the ticks again. */
  readonly dispose: Dispose;
}

const INERT: ProjectsRail = { set: () => {}, progress: () => {}, clear: () => {}, dispose: noop };

/**
 * Binds the product rail (`ProjectsRail.astro`). Its ticks ship `disabled` so a page without the
 * motion has no dead controls: this is the one place that enables them (for as long as it is
 * bound, whatever the layout) and disables them again. A click on a tick calls `onPick` with its
 * step; the layout that is current decides where that jumps. `set` and `progress` are for that
 * layout to mark where the reader is.
 */
export function bindRail(root: HTMLElement, onPick: (step: number) => void): ProjectsRail {
  const rail = root.querySelector<HTMLElement>('[data-xv-rail]');
  if (!rail) return INERT;
  const ticks = [...rail.querySelectorAll<HTMLButtonElement>('[data-xv-tick]')];
  const fill = rail.querySelector<HTMLElement>('[data-xv-rail-fill]');
  const restoreFill = keepStyleAttributes(fill ? [fill] : []);
  /** The fill's last transform: a scrubbed frame writes only when it changes. */
  let filled = '';
  let bound = true;

  const listening = new AbortController();
  rail.addEventListener(
    'click',
    (event) => {
      const tick = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-xv-tick]') : null;
      if (!tick || tick.disabled || !ticks.includes(tick)) return;
      const step = Number(tick.dataset.xvTick);
      if (Number.isInteger(step)) onPick(step);
    },
    { signal: listening.signal },
  );
  ticks.forEach((tick) => {
    tick.disabled = false;
  });

  const clear = () => {
    ticks.forEach((tick) => {
      tick.removeAttribute('aria-current');
      tick.removeAttribute('data-xv-done');
    });
    restoreFill();
    filled = '';
  };

  return {
    set: (step) => {
      if (!bound) return;
      ticks.forEach((tick) => {
        const i = Number(tick.dataset.xvTick);
        if (i === step) tick.setAttribute('aria-current', 'step');
        else tick.removeAttribute('aria-current');
        tick.toggleAttribute('data-xv-done', i < step);
      });
    },
    progress: (value) => {
      const transform = `scaleY(${value.toFixed(4)})`;
      if (!bound || !fill || transform === filled) return;
      filled = transform;
      fill.style.transform = transform;
    },
    clear: () => {
      if (bound) clear();
    },
    dispose: () => {
      if (!bound) return;
      bound = false;
      listening.abort();
      clear();
      ticks.forEach((tick) => {
        tick.disabled = true;
      });
    },
  };
}
