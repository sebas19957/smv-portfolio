import type { Dispose } from '../../shared/lib/dispose';

export interface CategoryBar {
  /** Marks a series' button as the current step (`aria-current="step"`); `-1` marks none. */
  setActive(series: number): void;
  /** Scales the progress hairline (`scaleX`, 0–1). */
  setProgress(value: number): void;
  readonly dispose: Dispose;
}

/**
 * Wires the category bar (`SkillsCategoryBar.astro`): a click on a series button reports its
 * 0-based series to `onSelect`; the controller that owns the mode decides where that jumps.
 */
export function bindCategoryBar(bar: HTMLElement, onSelect: (series: number) => void): CategoryBar {
  const buttons = [...bar.querySelectorAll<HTMLElement>('[data-series-button]')];
  const progress = bar.querySelector<HTMLElement>('[data-bar-progress]');

  const onClick = (event: Event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-series-button]') : null;
    if (button && bar.contains(button)) onSelect(Number(button.dataset.seriesButton));
  };
  bar.addEventListener('click', onClick);

  const setActive = (series: number) => {
    buttons.forEach((button) => {
      if (Number(button.dataset.seriesButton) === series) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  };

  return {
    setActive,
    setProgress: (value) => {
      if (progress) progress.style.transform = `scaleX(${value})`;
    },
    dispose: () => {
      bar.removeEventListener('click', onClick);
      setActive(-1);
      progress?.style.removeProperty('transform');
    },
  };
}
