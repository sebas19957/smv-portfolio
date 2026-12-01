// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PIN_ENGAGED } from '../../shared/motion/pinned/pinned-section';
import { publishScroll } from '../smooth-scroll/scroll-store';
import { initNavScroll } from './nav-scroll';

/** Scrolling down, well past the hero. */
const down = { scroll: 2000, limit: 9000, progress: 0.2, velocity: 3, direction: 1 } as const;

describe('initNavScroll', () => {
  const html = document.documentElement;
  let dispose = () => {};

  beforeEach(() => {
    document.body.innerHTML = '<nav></nav><main><section id="home"></section></main>';
    dispose = initNavScroll(document.querySelector('nav')!, { isPinned: () => false });
  });

  afterEach(() => {
    dispose();
    html.removeAttribute(PIN_ENGAGED);
    document.body.innerHTML = '';
  });

  it('slides the bar away while scrolling down past the hero', () => {
    publishScroll(down);
    expect(html.dataset.nav).toBe('hidden');
  });

  it('keeps the bar while a pinned section holds the viewport, since its stage is laid out under it', () => {
    publishScroll(down);
    html.toggleAttribute(PIN_ENGAGED, true);
    publishScroll({ ...down, scroll: 2100 });
    expect(html.dataset.nav).toBeUndefined();
    publishScroll({ ...down, scroll: 2200 });
    expect(html.dataset.nav).toBeUndefined();
  });
});
