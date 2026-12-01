// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindSwipeTrack, nearestIndex } from './swipe-track';
import { frame } from './swipe-track.test-utils';

describe('nearestIndex', () => {
  it.each([[0, 0], [140, 0], [160, 1], [10_000, 2], [-50, 0]])('position %d → card %d', (position, index) => {
    expect(nearestIndex(position, [0, 300, 600])).toBe(index);
  });
  it('is -1 without items', () => expect(nearestIndex(10, [])).toBe(-1));
  it('keeps the first of equal offsets', () => expect(nearestIndex(600, [0, 600, 600])).toBe(1));
});

/** happy-dom has no layout: geometry is stubbed per element. */
function place(el: HTMLElement, left: number, width: number): void {
  el.getBoundingClientRect = () => ({ left, right: left + width, x: left, y: 0, top: 0, bottom: 100, width, height: 100, toJSON: () => ({}) });
}

function define(el: HTMLElement, values: Record<string, number>): void {
  for (const [key, value] of Object.entries(values)) Object.defineProperty(el, key, { configurable: true, value });
}

describe('bindSwipeTrack', () => {
  let track: HTMLElement;
  let items: HTMLElement[];
  let resize: () => void;
  let observed: Element[];

  beforeEach(() => {
    observed = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
      },
    );
    document.body.innerHTML = '<ol style="scroll-padding-left: 24px"><li></li><li></li><li></li></ol>';
    track = document.querySelector('ol')!;
    items = [...track.querySelectorAll('li')];
    // A positioned track at x = 100, already scrolled by 50, with a 2px border and 24px of snap padding:
    // the cards' snap positions are 0, 300 and 600 (the last one clamped to the scroll range).
    place(track, 100, 400);
    define(track, { clientLeft: 2, clientWidth: 396, scrollWidth: 996 });
    track.scrollLeft = 50;
    [0, 300, 700].forEach((offset, i) => place(items[i], 100 + 2 + 24 - 50 + offset, 280));
    track.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('scrolls to the snap position of a card, clamped to the scroll range', () => {
    const swipe = bindSwipeTrack(track, items, () => {});
    swipe.scrollTo(1);
    expect(track.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 300 }));
    swipe.scrollTo(2);
    expect(track.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 600 }));
    swipe.scrollTo(7);
    expect(track.scrollTo).toHaveBeenCalledTimes(2);
    swipe.dispose();
  });

  it('reports the nearest card as the track scrolls, in both directions', async () => {
    const onChange = vi.fn();
    const swipe = bindSwipeTrack(track, items, onChange);
    for (const position of [290, 560, 600, 320, 10]) {
      track.scrollLeft = position;
      track.dispatchEvent(new Event('scroll'));
      await frame();
    }
    expect(onChange.mock.calls.map(([index]) => index)).toEqual([1, 2, 1, 0]);
    swipe.dispose();
  });

  it('reports the last card at the end of the track, where the last snap positions tie', async () => {
    // The scroll range ends at 300: cards 1 and 2 both snap there (both fully in view).
    define(track, { scrollWidth: 696 });
    const onChange = vi.fn();
    const swipe = bindSwipeTrack(track, items, onChange);
    for (const position of [300, 200, 299.5, 0]) {
      track.scrollLeft = position;
      track.dispatchEvent(new Event('scroll'));
      await frame();
    }
    // Away from the end, equal offsets still resolve to the first (nearestIndex).
    expect(onChange.mock.calls.map(([index]) => index)).toEqual([2, 1, 2, 0]);
    swipe.dispose();
  });

  it('reports the first card when nothing overflows (the start is also the end)', async () => {
    define(track, { scrollWidth: 396 });
    const onChange = vi.fn();
    const swipe = bindSwipeTrack(track, items, onChange);
    track.scrollLeft = 0;
    track.dispatchEvent(new Event('scroll'));
    await frame();
    expect(onChange.mock.calls).toEqual([[0]]);
    swipe.dispose();
  });

  it('scrolls without smoothing when asked', () => {
    const swipe = bindSwipeTrack(track, items, () => {});
    swipe.scrollTo(1);
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 300, behavior: 'smooth' });
    swipe.scrollTo(2, { immediate: true });
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 600, behavior: 'auto' });
    swipe.dispose();
  });

  it('re-measures when the track or a card resizes', () => {
    const swipe = bindSwipeTrack(track, items, () => {});
    expect(observed).toEqual([track, ...items]);
    place(items[1], 100 + 2 + 24 - 50 + 250, 280);
    resize();
    swipe.scrollTo(1);
    expect(track.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 250 }));
    swipe.dispose();
  });

  it('stops reporting once disposed', async () => {
    const onChange = vi.fn();
    bindSwipeTrack(track, items, onChange).dispose();
    track.scrollLeft = 300;
    track.dispatchEvent(new Event('scroll'));
    await frame();
    expect(onChange).not.toHaveBeenCalled();
  });
});
