// @vitest-environment happy-dom
import type { Window as HappyWindow } from 'happy-dom';
import type Lenis from 'lenis';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { Dispose } from '../../lib/dispose';
import { ScrollTrigger } from '../gsap';
import { mountPinnedSection, PIN_ENGAGED, PIN_JUMP_DURATION, type PinnedControls, type PinnedScene } from './pinned-section';

const QUERY = '(min-width: 800px)';
const html = document.documentElement;

function setWidth(width: number): void {
  (window as unknown as HappyWindow).happyDOM.setViewport({ width, height: 768 });
}

/** gsap ignores media changes less than 2ms apart. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('mountPinnedSection', () => {
  let track: HTMLElement;
  let stage: HTMLElement;
  let lenis: { scrollTo: Mock<Lenis['scrollTo']> };
  let controls: PinnedControls | null;
  let scene: { render: Mock<PinnedScene['render']>; measure: Mock<() => void>; dispose: Mock<Dispose> };
  let dispose = () => {};

  function mount(): void {
    dispose = mountPinnedSection({
      track,
      stage,
      weights: [1, 1],
      lenis: lenis as unknown as Lenis,
      stepVh: 50,
      query: QUERY,
      scene: (c) => {
        controls = c;
        return scene;
      },
    });
  }

  beforeEach(async () => {
    setWidth(1024);
    await settle();
    document.body.innerHTML = `<section data-pin-track><div data-pin-stage><a id="s0" href="#" data-pin-step="0">a</a><a id="s1" href="#" data-pin-step="1">b</a></div></section><button id="out">c</button>`;
    track = document.querySelector<HTMLElement>('[data-pin-track]')!;
    stage = document.querySelector<HTMLElement>('[data-pin-stage]')!;
    lenis = { scrollTo: vi.fn<Lenis['scrollTo']>() };
    controls = null;
    scene = { render: vi.fn<PinnedScene['render']>(), measure: vi.fn<() => void>(), dispose: vi.fn<Dispose>() };
  });

  afterEach(() => {
    dispose();
    dispose = () => {};
    document.body.innerHTML = '';
    html.removeAttribute(PIN_ENGAGED);
  });

  const triggers = () => ScrollTrigger.getAll().filter((st) => st.trigger === track);

  /** Runs the pin's onToggle, as ScrollTrigger does when the pin starts or ends. */
  function toggle(isActive: boolean): void {
    triggers()
      .find((st) => st.vars.onToggle)
      ?.vars.onToggle?.({ isActive } as ScrollTrigger);
  }

  it('pins the track and drives the scene while the query matches', () => {
    mount();
    expect(track.hasAttribute('data-pinned')).toBe(true);
    expect(track.style.getPropertyValue('--pin-length')).toBe('100.00vh');
    expect(controls?.model.count).toBe(2);
    expect(scene.measure).toHaveBeenCalled();
    expect(scene.render).toHaveBeenCalledWith(0, { step: 0, localProgress: 0 });
  });

  it('jumps to a focused step that is not the current one', () => {
    mount();
    document.getElementById('s0')!.focus();
    expect(lenis.scrollTo).not.toHaveBeenCalled();
    document.getElementById('s1')!.focus();
    expect(lenis.scrollTo).toHaveBeenCalledWith(expect.any(Number), { duration: PIN_JUMP_DURATION, immediate: true });
  });

  it('ignores a re-focus of the same element (the window or tab coming back)', () => {
    mount();
    const s1 = document.getElementById('s1')!;
    s1.focus();
    s1.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(lenis.scrollTo).toHaveBeenCalledOnce();
  });

  it('forgets the focused element only when focus moves outside the track', () => {
    mount();
    const s1 = document.getElementById('s1')!;
    s1.focus();
    s1.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })); // window blur
    s1.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(lenis.scrollTo).toHaveBeenCalledOnce();
    s1.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('out') }));
    s1.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(lenis.scrollTo).toHaveBeenCalledTimes(2);
  });

  it('does not jump on a focus that is not focus-visible (a mouse click)', () => {
    mount();
    const s1 = document.getElementById('s1')!;
    // happy-dom matches :focus-visible like :focus, so stub it the way a mouse-click focus behaves.
    const matches = s1.matches.bind(s1);
    vi.spyOn(s1, 'matches').mockImplementation((selector) => selector !== ':focus-visible' && matches(selector));
    s1.focus();
    expect(lenis.scrollTo).not.toHaveBeenCalled();
  });

  it('counts the pin as active on its exact first and last scroll positions too', () => {
    // A nav jump lands exactly on the pin start, where the progress trigger is not active yet.
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 600, 1024, 2000));
    mount();
    ScrollTrigger.refresh();
    const progress = triggers().find((st) => !st.vars.onToggle)!;
    const holding = triggers().find((st) => st.vars.onToggle)!;
    expect(progress.start).toBeGreaterThan(1);
    expect(holding.start).toBe(progress.start - 1);
    expect(holding.end).toBe(progress.end + 1);
  });

  it('flags the document while the pin holds the viewport', () => {
    mount();
    toggle(true);
    expect(track.hasAttribute('data-pin-active')).toBe(true);
    expect(html.hasAttribute(PIN_ENGAGED)).toBe(true);
    toggle(false);
    expect(track.hasAttribute('data-pin-active')).toBe(false);
    expect(html.hasAttribute(PIN_ENGAGED)).toBe(false);
  });

  it('keeps the document flag while another pinned section still holds the viewport', () => {
    document.body.insertAdjacentHTML('beforeend', '<section data-pin-track data-pin-active></section>');
    mount();
    toggle(true);
    toggle(false);
    expect(html.hasAttribute(PIN_ENGAGED)).toBe(true);
  });

  it.each([
    ['dispose', async () => dispose()],
    ['a mode switch', async () => { setWidth(600); await settle(); }],
  ])('leaves no attribute, inline style or listener after %s', async (_, leave) => {
    const added = vi.spyOn(track, 'addEventListener');
    const removed = vi.spyOn(track, 'removeEventListener');
    mount();
    toggle(true); // happy-dom has no layout to activate the trigger by scrolling
    expect(triggers()).toHaveLength(2); // the progress trigger and the ±1px holding trigger
    await leave();
    expect(ScrollTrigger.getAll()).toEqual([]);
    expect(added).toHaveBeenCalled();
    expect(removed.mock.calls).toEqual(added.mock.calls);
    expect(scene.dispose).toHaveBeenCalledOnce();
    expect(track.hasAttribute('data-pinned')).toBe(false);
    expect(track.hasAttribute('data-pin-active')).toBe(false);
    expect(html.hasAttribute(PIN_ENGAGED)).toBe(false);
    expect(track.hasAttribute('style')).toBe(false);
    document.getElementById('s1')!.focus();
    controls!.scrollToStep(1);
    expect(lenis.scrollTo).not.toHaveBeenCalled();
  });

  it('falls back to the unpinned layout when the scene factory throws, without throwing itself', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('scene factory failed');
    expect(() => {
      dispose = mountPinnedSection({
        track,
        stage,
        weights: [1],
        lenis: null,
        query: QUERY,
        scene: () => {
          throw failure;
        },
      });
    }).not.toThrow();
    expect(track.hasAttribute('data-pinned')).toBe(false);
    expect(track.hasAttribute('style')).toBe(false);
    expect(triggers()).toEqual([]);
    expect(error).toHaveBeenCalledWith(expect.any(String), failure);
  });

  it.each([
    ['dispose', async () => dispose()],
    ['a mode switch', async () => { setWidth(600); await settle(); }],
  ])('reports a throwing scene dispose without throwing out of %s, and still removes its attributes', async (_, leave) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('scene dispose failed');
    const uncaught: unknown[] = [];
    const onError = (event: ErrorEvent) => uncaught.push(event.error);
    window.addEventListener('error', onError);
    scene.dispose.mockImplementation(() => {
      throw failure;
    });
    mount();
    toggle(true);
    await expect(leave()).resolves.toBeUndefined();
    window.removeEventListener('error', onError);
    expect(uncaught).toEqual([]);
    expect(error).toHaveBeenCalledWith(expect.any(String), failure);
    expect(track.hasAttribute('data-pinned')).toBe(false);
    expect(track.hasAttribute('data-pin-active')).toBe(false);
    expect(html.hasAttribute(PIN_ENGAGED)).toBe(false);
    expect(track.hasAttribute('style')).toBe(false);
    expect(ScrollTrigger.getAll()).toEqual([]);
  });

  it('mounts a fresh scene when the mode comes back', async () => {
    const factory = vi.fn(() => scene);
    dispose = mountPinnedSection({ track, stage, weights: [1], lenis: null, query: QUERY, scene: factory });
    setWidth(600);
    await settle();
    setWidth(1024);
    await settle();
    expect(factory).toHaveBeenCalledTimes(2);
    expect(track.hasAttribute('data-pinned')).toBe(true);
  });
});
