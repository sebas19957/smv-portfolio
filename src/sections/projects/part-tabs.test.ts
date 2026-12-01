// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindPartTabs, type PartTabs } from './part-tabs';
import { projectsMarkup, snapshot } from './projects.fixture';

describe('bindPartTabs', () => {
  let product: HTMLElement;
  const tab = (k: number) => product.querySelector<HTMLElement>(`[data-xv-tab="${k}"]`)!;
  const tabs = () => [...product.querySelectorAll<HTMLElement>('[data-xv-tab]')];
  const panels = () => [...product.querySelectorAll<HTMLElement>('[data-xv-panel]')];
  const shownPanels = () => panels().filter((panel) => panel.hasAttribute('data-xv-on')).map((panel) => panel.dataset.xvPanel);
  const press = (target: HTMLElement, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup([4]);
    product = document.querySelector<HTMLElement>('[data-xv-product="0"]')!;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('makes the panels tabpanels and selects a clicked tab', () => {
    const bound: PartTabs = bindPartTabs(product, (k) => bound.select(k));
    expect(panels().map((panel) => panel.getAttribute('role'))).toEqual(['tabpanel', 'tabpanel', 'tabpanel', 'tabpanel']);

    // A click lands on the label inside the button.
    tab(2).querySelector('span')!.click();
    expect(tabs().map((el) => el.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true', 'false']);
    expect(tabs().map((el) => el.getAttribute('tabindex'))).toEqual(['-1', '-1', '0', '-1']);
    expect(shownPanels()).toEqual(['2']);
    expect(bound.selected).toBe(2);
    bound.dispose();
  });

  it('moves focus and selection with the arrow keys, wrapping, and Home/End', () => {
    const onSelect = vi.fn();
    const bound = bindPartTabs(product, onSelect);

    expect(press(tab(0), 'ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tab(1));
    expect(onSelect).toHaveBeenLastCalledWith(1);

    press(tab(0), 'ArrowLeft');
    expect(document.activeElement).toBe(tab(3));
    expect(onSelect).toHaveBeenLastCalledWith(3);

    press(tab(0), 'End');
    expect(document.activeElement).toBe(tab(3));
    expect(onSelect).toHaveBeenLastCalledWith(3);

    press(tab(0), 'Home');
    expect(document.activeElement).toBe(tab(0));
    expect(onSelect).toHaveBeenLastCalledWith(0);
    expect(onSelect).toHaveBeenCalledTimes(4);

    expect(press(tab(0), 'ArrowDown').defaultPrevented).toBe(false);
    expect(onSelect).toHaveBeenCalledTimes(4);
    bound.dispose();
  });

  it('leaves the shown panel alone when asked, until showPanel', () => {
    const bound = bindPartTabs(product, () => {});
    bound.select(1, { showPanel: false });
    expect(tab(1).getAttribute('aria-selected')).toBe('true');
    expect(bound.selected).toBe(1);
    expect(shownPanels()).toEqual(['0']);

    bound.showPanel(1);
    expect(shownPanels()).toEqual(['1']);
    bound.dispose();
  });

  it('restores the server markup on dispose', () => {
    const server = snapshot(product);
    const onSelect = vi.fn();
    const bound = bindPartTabs(product, onSelect);
    bound.select(3);
    bound.dispose();

    expect(snapshot(product)).toEqual(server);
    tab(1).click();
    press(tab(1), 'ArrowRight');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('keeps the tablist until its last binding is disposed (two modes overlap during a switch)', () => {
    const server = snapshot(product);
    const leaving = vi.fn();
    const old = bindPartTabs(product, leaving);
    old.select(1);
    const next: PartTabs = bindPartTabs(product, (k) => next.select(k));
    expect(next.selected).toBe(1);

    old.dispose();
    expect(panels().every((panel) => panel.getAttribute('role') === 'tabpanel')).toBe(true);
    expect(shownPanels()).toEqual(['1']);
    tab(2).click();
    expect(leaving).not.toHaveBeenCalled();
    expect(shownPanels()).toEqual(['2']);

    next.dispose();
    expect(snapshot(product)).toEqual(server);
  });
});
