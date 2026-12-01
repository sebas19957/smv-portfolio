// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindRail } from './projects-rail';
import { projectsMarkup, snapshot } from './projects.fixture';

describe('bindRail', () => {
  let root: HTMLElement;
  const ticks = () => [...root.querySelectorAll<HTMLButtonElement>('[data-xv-tick]')];
  const fill = () => root.querySelector<HTMLElement>('[data-xv-rail-fill]')!;
  const current = () => ticks().map((tick) => tick.getAttribute('aria-current'));
  const done = () => ticks().map((tick) => tick.hasAttribute('data-xv-done'));

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup([2, 1, 3]); // parts per product
    root = document.querySelector<HTMLElement>('[data-xv]')!;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('enables the ticks and reports picks', () => {
    const onPick = vi.fn();
    const rail = bindRail(root, onPick);
    expect(ticks().map((tick) => tick.disabled)).toEqual([false, false, false]);

    // A click lands on the number inside the button.
    ticks()[2].querySelector('span')!.click();
    expect(onPick.mock.calls).toEqual([[2]]);
    rail.dispose();
  });

  it('marks the current step and the done ones, and fills with progress', () => {
    const rail = bindRail(root, () => {});
    rail.set(2);
    expect(current()).toEqual([null, null, 'step']);
    expect(done()).toEqual([true, true, false]);

    rail.set(1);
    expect(current()).toEqual([null, 'step', null]);
    expect(done()).toEqual([true, false, false]);

    rail.progress(0.5);
    expect(fill().style.transform).toBe('scaleY(0.5000)');
    rail.dispose();
  });

  it('clears its marks, and dispose disables the ticks', () => {
    const server = snapshot(root.querySelector('[data-xv-rail]')!);
    const onPick = vi.fn();
    const rail = bindRail(root, onPick);
    rail.set(2);
    rail.progress(0.25);

    rail.clear();
    expect(current()).toEqual([null, null, null]);
    expect(done()).toEqual([false, false, false]);
    expect(fill().hasAttribute('style')).toBe(false);
    // The same value is written again after a clear.
    rail.progress(0.25);
    expect(fill().style.transform).toBe('scaleY(0.2500)');

    rail.dispose();
    expect(snapshot(root.querySelector('[data-xv-rail]')!)).toEqual(server);
    expect(ticks().every((tick) => tick.disabled)).toBe(true);
    // Ignored even if something enables a tick again.
    ticks()[1].disabled = false;
    ticks()[1].click();
    expect(onPick).not.toHaveBeenCalled();
  });
});
