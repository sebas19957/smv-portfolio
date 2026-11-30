// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import gsap, { ScrollTrigger } from '../../shared/motion/gsap';
import { initSkillsSwipe } from './skills-swipe';

const LEVELS = [[95, 80], [70], [55, 40]];
const LEVEL_TEXT = ['095', '080', '070', '055', '040'];

const meterMarkup = (level: number) => `
  <span class="meter" style="--p: ${level / 100}" data-meter="${level}">
    <span class="meter__scale">
      <span data-meter-lit></span><span data-meter-fill></span><span data-meter-track></span>
    </span>
    <span data-meter-readout>${String(level).padStart(3, '0')}</span>
  </span>`;

/** The Task 9 DOM contract, trimmed to what the swipe controller reads. */
const markup = () => `
  <div data-skills>
    <nav data-skills-bar>
      <span data-bar-progress></span>
      ${LEVELS.map((_, i) => `<button type="button" data-series-button="${i}"></button>`).join('')}
    </nav>
    <ol data-swipe-track>
      ${LEVELS.map(
        (levels, i) =>
          `<li data-series="${i}"><div data-series-cells aria-hidden="true"><div data-cell="1" data-level="9"></div></div>
            <ol>${levels.map((level) => `<li data-row>${meterMarkup(level)}</li>`).join('')}</ol></li>`,
      ).join('')}
    </ol>
  </div>`;

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * IntersectionObserver stand-in (happy-dom has no layout): `flush()` reports each observed card's
 * share inside the root's padding box, as a rendered frame would.
 */
class FakeIntersectionObserver {
  static last: FakeIntersectionObserver | null = null;
  readonly observed = new Set<Element>();
  disconnected = false;
  readonly callback: IntersectionObserverCallback;
  readonly options: IntersectionObserverInit;

  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.last = this;
  }

  observe(el: Element) {
    this.observed.add(el);
  }

  unobserve(el: Element) {
    this.observed.delete(el);
  }

  disconnect() {
    this.observed.clear();
    this.disconnected = true;
  }

  flush() {
    const root = this.options.root as HTMLElement;
    const left = root.getBoundingClientRect().left + root.clientLeft;
    const right = left + root.clientWidth;
    const entries = [...this.observed].map((target) => {
      const box = target.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(box.right, right) - Math.max(box.left, left)) / box.width;
      return { target, intersectionRatio: ratio, isIntersecting: ratio > 0 } as unknown as IntersectionObserverEntry;
    });
    if (entries.length) this.callback(entries, this as unknown as IntersectionObserver);
  }
}

describe('initSkillsSwipe', () => {
  let root: HTMLElement;
  let track: HTMLElement;
  const cards = () => [...track.querySelectorAll<HTMLElement>(':scope > [data-series]')];
  const readouts = () => [...track.querySelectorAll('[data-meter-readout]')].map((el) => el.textContent);
  const current = () => [...root.querySelectorAll('[aria-current]')].map((el) => el.getAttribute('data-series-button'));
  const fills = (card: HTMLElement) => [...card.querySelectorAll('[data-meter-fill]')];
  const sweeping = (card: HTMLElement) => fills(card).every((fill) => gsap.getTweensOf(fill).length > 0);
  const tweenCounts = () => cards().flatMap(fills).map((fill) => gsap.getTweensOf(fill).length);
  const observer = () => FakeIntersectionObserver.last!;

  /** Swipes the track to `left`; cards snap 300px apart (happy-dom has no layout). */
  async function swipeTo(left: number): Promise<void> {
    track.scrollLeft = left;
    track.dispatchEvent(new Event('scroll'));
    await frame();
  }

  /** Then a rendered frame reports what is in view. */
  async function swipeAndLook(left: number): Promise<void> {
    await swipeTo(left);
    observer().flush();
  }

  /** Sizes the visible track (the track box sits at x = 0) and its scroll range. */
  function size(clientWidth: number, scrollWidth: number): void {
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: clientWidth });
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: scrollWidth });
  }

  beforeEach(() => {
    document.body.innerHTML = markup();
    root = document.querySelector<HTMLElement>('[data-skills]')!;
    track = root.querySelector<HTMLElement>('[data-swipe-track]')!;
    track.scrollTo = vi.fn();
    size(300, 1000);
    // 280px cards, 300px apart, moving with the track's scroll.
    cards().forEach((card, i) => {
      card.getBoundingClientRect = () => {
        const left = 300 * i - track.scrollLeft;
        return { left, right: left + 280, x: left, y: 0, top: 0, bottom: 100, width: 280, height: 100, toJSON: () => ({}) };
      };
    });
    FakeIntersectionObserver.last = null;
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    // The track's entrance trigger cannot measure in happy-dom: it fires right after `ready`.
    vi.spyOn(ScrollTrigger, 'create').mockImplementation((vars) => {
      queueMicrotask(() => vars.onEnter?.({} as ScrollTrigger));
      return {} as ScrollTrigger;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('starts on series 0, makes the track keyboard reachable and jumps from the bar', async () => {
    const dispose = initSkillsSwipe(root, { motion: false, ready: Promise.resolve() });
    expect(current()).toEqual(['0']);
    expect(track.getAttribute('tabindex')).toBe('0');
    root.querySelector<HTMLElement>('[data-series-button="2"]')!.click();
    expect(track.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 600 }));
    await swipeTo(290);
    expect(current()).toEqual(['1']);
    expect(readouts()).toEqual(LEVEL_TEXT);
    expect(FakeIntersectionObserver.last).toBeNull();
    dispose();
  });

  it('with motion, zeroes every meter and sweeps nothing before the track enters the viewport', async () => {
    const dispose = initSkillsSwipe(root, { motion: true, ready: new Promise(() => {}) });
    expect(readouts()).toEqual(['000', '000', '000', '000', '000']);
    await swipeTo(300);
    expect(cards().some(sweeping)).toBe(false);
    expect(FakeIntersectionObserver.last).toBeNull();
    dispose();
  });

  it('once the track has entered, sweeps every card wholly in view, current or not', async () => {
    size(580, 1000);
    const dispose = initSkillsSwipe(root, { motion: true, ready: Promise.resolve() });
    await frame();
    observer().flush();
    expect(current()).toEqual(['0']);
    expect(cards().map(sweeping)).toEqual([true, true, false]);
    dispose();
  });

  it('sweeps a card when a swipe brings it wholly into view, and never twice', async () => {
    const dispose = initSkillsSwipe(root, { motion: true, ready: Promise.resolve() });
    await frame();
    observer().flush();
    expect(cards().map(sweeping)).toEqual([true, false, false]);
    await swipeAndLook(150);
    expect(cards().map(sweeping)).toEqual([true, false, false]);
    await swipeAndLook(300);
    expect(cards().map(sweeping)).toEqual([true, true, false]);

    const counts = tweenCounts();
    await swipeAndLook(0);
    await swipeAndLook(300);
    expect(tweenCounts()).toEqual(counts);
    expect([...observer().observed]).toEqual([cards()[2]]);

    await swipeAndLook(600);
    expect(cards().map(sweeping)).toEqual([true, true, true]);
    expect(observer().disconnected).toBe(true);
    dispose();
  });

  describe('where the last snap positions tie (a wide track: cards 1 and 2 both fit at its end)', () => {
    beforeEach(() => size(580, 880));

    it('ends a click on the last segment with the last card current', async () => {
      track.scrollTo = vi.fn((options?: ScrollToOptions | number) => {
        track.scrollLeft = typeof options === 'object' ? (options.left ?? 0) : 0;
        track.dispatchEvent(new Event('scroll'));
      }) as HTMLElement['scrollTo'];
      const dispose = initSkillsSwipe(root, { motion: false, ready: Promise.resolve() });
      root.querySelector<HTMLElement>('[data-series-button="2"]')!.click();
      await frame();
      expect(track.scrollLeft).toBe(300);
      expect(current()).toEqual(['2']);
      dispose();
    });

    it('with motion, sweeps both tied cards when the track lands on its end', async () => {
      const dispose = initSkillsSwipe(root, { motion: true, ready: Promise.resolve() });
      await frame();
      await swipeAndLook(300);
      expect(current()).toEqual(['2']);
      expect(cards().map(sweeping)).toEqual([false, true, true]);
      dispose();
    });
  });

  it.each([
    ['its own dispose', (mount: () => () => void) => mount()],
    [
      'a gsap.matchMedia revert (a mode switch)',
      (mount: () => () => void) => {
        const mm = gsap.matchMedia();
        mm.add('(min-width: 1px)', () => mount());
        return () => mm.revert();
      },
    ],
  ])('leaves no attribute, inline style, listener or zeroed text behind after %s', async (_, mountWith) => {
    const dispose = mountWith(() => initSkillsSwipe(root, { motion: true, ready: Promise.resolve() }));
    await frame();
    await swipeAndLook(300);
    expect(sweeping(cards()[1])).toBe(true);
    dispose();

    expect(observer().disconnected).toBe(true);
    expect(track.hasAttribute('tabindex')).toBe(false);
    expect(current()).toEqual([]);
    expect(readouts()).toEqual(LEVEL_TEXT);
    for (const el of track.querySelectorAll('[data-meter-fill], [data-meter-track], [data-meter-lit]')) {
      expect(el.getAttribute('style') ?? '').toBe('');
    }
    root.querySelector<HTMLElement>('[data-series-button="1"]')!.click();
    await swipeTo(600);
    expect(track.scrollTo).not.toHaveBeenCalled();
    expect(current()).toEqual([]);
  });
});
