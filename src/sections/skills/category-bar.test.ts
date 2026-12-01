// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindCategoryBar } from './category-bar';

describe('bindCategoryBar', () => {
  let bar: HTMLElement;
  const button = (series: number) => bar.querySelector<HTMLButtonElement>(`[data-series-button="${series}"]`)!;
  const progress = () => bar.querySelector<HTMLElement>('[data-bar-progress]')!;
  const current = () => [...bar.querySelectorAll('[aria-current]')].map((el) => el.getAttribute('data-series-button'));

  beforeEach(() => {
    document.body.innerHTML = `
      <nav data-skills-bar>
        <span data-bar-progress></span>
        <button type="button" data-series-button="0"><span>01</span></button>
        <button type="button" data-series-button="1"><span>02</span></button>
        <button type="button" data-series-button="2"><span>03</span></button>
      </nav>`;
    bar = document.querySelector<HTMLElement>('[data-skills-bar]')!;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('reports the clicked series, also from a click on a button child', () => {
    const onSelect = vi.fn();
    const control = bindCategoryBar(bar, onSelect);
    button(2).click();
    button(1).querySelector('span')!.click();
    progress().click();
    expect(onSelect.mock.calls).toEqual([[2], [1]]);
    control.dispose();
  });

  it('marks one series as the current step, or none', () => {
    const control = bindCategoryBar(bar, () => {});
    control.setActive(1);
    expect(current()).toEqual(['1']);
    expect(button(1).getAttribute('aria-current')).toBe('step');
    control.setActive(2);
    expect(current()).toEqual(['2']);
    control.setActive(-1);
    expect(current()).toEqual([]);
    control.dispose();
  });

  it('scales the progress hairline', () => {
    const control = bindCategoryBar(bar, () => {});
    control.setProgress(0.25);
    expect(progress().style.transform).toBe('scaleX(0.25)');
    control.dispose();
  });

  it('removes its listener, the current step and the transform on dispose', () => {
    const onSelect = vi.fn();
    const control = bindCategoryBar(bar, onSelect);
    control.setActive(0);
    control.setProgress(0.6);
    control.dispose();
    button(0).click();
    expect(onSelect).not.toHaveBeenCalled();
    expect(current()).toEqual([]);
    expect(progress().getAttribute('style') ?? '').toBe('');
  });
});
