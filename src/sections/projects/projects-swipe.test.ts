// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { layOutCards, sizeTrack, swipeTo } from '../../shared/lib/swipe-track.test-utils';
import type { ProjectsRail } from './projects-rail';
import { initProjectsSwipe } from './projects-swipe';
import { projectsMarkup, snapshot } from './projects.fixture';

describe('initProjectsSwipe', () => {
  let root: HTMLElement;
  let track: HTMLElement;
  let rail: { readonly [K in keyof ProjectsRail]: Mock<ProjectsRail[K]> };
  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const shownPanels = (product: number) =>
    [...root.querySelectorAll<HTMLElement>(`[data-xv-product="${product}"] [data-xv-panel][data-xv-on]`)].map((panel) => panel.dataset.xvPanel);

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup([2, 1, 3]); // parts per product
    root = document.querySelector<HTMLElement>('[data-xv]')!;
    track = el('[data-swipe-track]');
    // Cards 300px apart; the scroll range ends at card 2's position (600).
    sizeTrack(track, 300, 900);
    layOutCards(track, [...track.querySelectorAll<HTMLElement>(':scope > [data-xv-product]')]);
    track.scrollTo = vi.fn();
    rail = {
      set: vi.fn<ProjectsRail['set']>(),
      progress: vi.fn<ProjectsRail['progress']>(),
      clear: vi.fn<ProjectsRail['clear']>(),
      dispose: vi.fn<ProjectsRail['dispose']>(),
    };
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('binds the part tabs and marks the first product on the rail', () => {
    const swipe = initProjectsSwipe(root, rail);
    expect(track.getAttribute('tabindex')).toBe('0');
    expect(rail.set.mock.calls).toEqual([[0]]);
    expect(root.querySelectorAll('[data-xv-panel][role="tabpanel"]')).toHaveLength(6);

    el('[data-xv-product="0"] [data-xv-tab="1"]').click();
    expect(el('[data-xv-product="0"] [data-xv-tab="1"]').getAttribute('aria-selected')).toBe('true');
    expect(el('[data-xv-product="0"] [data-xv-tab="0"]').getAttribute('aria-selected')).toBe('false');
    expect(shownPanels(0)).toEqual(['1']);
    swipe.dispose();
  });

  it('follows the snapped card', async () => {
    const swipe = initProjectsSwipe(root, rail);
    await swipeTo(track, 600);
    expect(rail.set).toHaveBeenLastCalledWith(2);
    await swipeTo(track, 300);
    expect(rail.set).toHaveBeenLastCalledWith(1);
    swipe.dispose();
  });

  it('scrolls to a product instantly when asked, and selects a part', () => {
    const swipe = initProjectsSwipe(root, rail);
    swipe.scrollTo(1, { immediate: true });
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 300, behavior: 'auto' });

    swipe.select(2, 2);
    expect(el('[data-xv-product="2"] [data-xv-tab="2"]').getAttribute('aria-selected')).toBe('true');
    expect(shownPanels(2)).toEqual(['2']);
    swipe.dispose();
  });

  it('restores the markup on dispose', async () => {
    const server = snapshot(root);
    const swipe = initProjectsSwipe(root, rail);
    el('[data-xv-product="0"] [data-xv-tab="1"]').click();
    swipe.select(2, 1);
    await swipeTo(track, 300);
    swipe.dispose();

    expect(track.hasAttribute('tabindex')).toBe(false);
    expect(snapshot(root)).toEqual(server);
    expect(rail.clear).toHaveBeenCalledTimes(1);
    rail.set.mockClear();
    await swipeTo(track, 600);
    expect(rail.set).not.toHaveBeenCalled();
  });

  it('runs without a rail', async () => {
    const swipe = initProjectsSwipe(root, null);
    await swipeTo(track, 600);
    swipe.select(0, 1);
    expect(shownPanels(0)).toEqual(['1']);
    swipe.dispose();
  });
});
