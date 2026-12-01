// @vitest-environment happy-dom
import type Lenis from 'lenis';
import { describe, expect, it, vi } from 'vitest';
import { jumpTo } from './jump-to';

describe('jumpTo', () => {
  it('scrolls with Lenis, with no options, when it is running', () => {
    const el = document.createElement('div');
    el.scrollIntoView = vi.fn();
    const lenis = { scrollTo: vi.fn() } as unknown as Lenis;
    jumpTo(el, lenis);
    expect(lenis.scrollTo).toHaveBeenCalledWith(el);
    expect(el.scrollIntoView).not.toHaveBeenCalled();
  });

  it('falls back to scrollIntoView without Lenis', () => {
    const el = document.createElement('div');
    el.scrollIntoView = vi.fn();
    jumpTo(el, null);
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    jumpTo(el);
    expect(el.scrollIntoView).toHaveBeenCalledTimes(2);
  });
});
