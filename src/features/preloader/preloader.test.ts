// @vitest-environment happy-dom
import type Lenis from 'lenis';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deepLinkSection, initPreloader, meterScale } from './preloader';

describe('deepLinkSection', () => {
  it('names the section a hash links to, and nothing without one', () => {
    expect(deepLinkSection('#skills')).toBe('skills');
    expect(deepLinkSection('')).toBeNull();
    expect(deepLinkSection('#')).toBeNull();
  });

  it('keeps the page at Projects under a project sheet opened by its link', () => {
    expect(deepLinkSection('#project-worktracesearch')).toBe('projects');
  });

  it('names nothing for a malformed escape instead of throwing', () => {
    expect(deepLinkSection('#%E0%A4%A')).toBeNull();
    expect(deepLinkSection('#project-%E0%A4%A')).toBeNull();
  });
});

describe('initPreloader without its overlay (the skip path)', () => {
  const stubLenis = () => ({ scrollTo: vi.fn(), start: vi.fn(), stop: vi.fn() });

  beforeEach(() => {
    document.body.innerHTML = '<section id="skills"></section>';
    window.history.replaceState(null, '', '/#skills');
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
    document.body.innerHTML = '';
  });

  it('re-applies the deep link once done, after the synchronous boot', async () => {
    const lenis = stubLenis();
    const preloader = initPreloader({ lenis: lenis as unknown as Lenis });
    expect(lenis.scrollTo).not.toHaveBeenCalled(); // the rest of the boot runs first
    await preloader.done;
    expect(lenis.scrollTo).toHaveBeenCalledWith(0, { immediate: true, force: true });
  });

  it('reports a deep link that cannot be restored instead of throwing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const lenis = stubLenis();
    lenis.scrollTo.mockImplementation(() => {
      throw new Error('lenis destroyed');
    });
    const preloader = initPreloader({ lenis: lenis as unknown as Lenis });
    await preloader.done;
    expect(lenis.scrollTo).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
  });
});

describe('meterScale', () => {
  it('maps the displayed counter value (0–100) to the progress hairline scale (0–1)', () => {
    expect(meterScale(0)).toBe(0);
    expect(meterScale(43.5)).toBeCloseTo(0.435);
    expect(meterScale(100)).toBe(1);
  });

  it('clamps values outside 0–100', () => {
    expect(meterScale(-4)).toBe(0);
    expect(meterScale(104)).toBe(1);
  });
});
