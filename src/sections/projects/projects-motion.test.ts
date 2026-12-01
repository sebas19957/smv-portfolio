// @vitest-environment happy-dom
import type Lenis from 'lenis';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MQ, ScrollTrigger } from '../../shared/motion/gsap';
import { createProductStage } from './product-stage';
import { initProjectsMotion, type ProjectsMotion } from './projects-motion';
import { createProjectsScene, type ProjectsScene } from './projects-scene';
import { projectsMarkup, snapshot } from './projects.fixture';

vi.mock('./product-stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./product-stage')>();
  return { ...actual, createProductStage: vi.fn(actual.createProductStage) };
});
vi.mock('./projects-scene', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./projects-scene')>();
  return { ...actual, createProjectsScene: vi.fn(actual.createProjectsScene) };
});

/** Parts per product. */
const PARTS = [2, 1, 3];

/** A media query list that matches only the queries in `matching`. */
const mediaList =
  (matching: ReadonlySet<string>) =>
  (media: string): MediaQueryList =>
    ({
      media,
      matches: matching.has(media),
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;

/** A media query list that never matches: no layout mode mounts, so `reveal` takes the static path. */
const neverMatches = mediaList(new Set());

describe('initProjectsMotion reveal (static layout)', () => {
  let motion: ProjectsMotion;
  let scrolled: Element[];

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup(PARTS);
    vi.stubGlobal('matchMedia', vi.fn(neverMatches));
    scrolled = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      scrolled.push(this);
    });
    motion = initProjectsMotion({ ready: Promise.resolve(), lenis: null });
  });

  afterEach(() => {
    motion.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('resolves without scrolling for no slug or an unknown slug', async () => {
    await expect(motion.reveal(null)).resolves.toBeUndefined();
    await expect(motion.reveal('nope')).resolves.toBeUndefined();
    expect(scrolled).toEqual([]);
  });

  it('scrolls to the part in the static layout', { timeout: 3000 }, async () => {
    await motion.reveal('p2-1');
    expect(scrolled).toEqual([document.querySelector('[data-xv-product="2"] [data-xv-panel="1"]')]);
  });

  it('places the part without waiting for a refresh when asked not to (a navigation behind the sheet)', async () => {
    const listen = vi.spyOn(ScrollTrigger, 'addEventListener');
    await motion.reveal('p2-1', { refresh: false });
    expect(listen).not.toHaveBeenCalledWith('refresh', expect.anything());
    expect(scrolled).toEqual([document.querySelector('[data-xv-product="2"] [data-xv-panel="1"]')]);
  });

  it('never rejects', { timeout: 3000 }, async () => {
    vi.mocked(Element.prototype.scrollIntoView).mockImplementation(() => {
      throw new Error('layout gone');
    });
    await expect(motion.reveal('p2-1')).resolves.toBeUndefined();
  });
});

describe('initProjectsMotion (pinned layout)', () => {
  let motion: ProjectsMotion | null;
  let scrolled: Element[];
  let root: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup(PARTS);
    root = document.querySelector<HTMLElement>('[data-xv]')!;
    vi.stubGlobal('matchMedia', vi.fn(mediaList(new Set([MQ.pinned, MQ.wideLayout]))));
    scrolled = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      scrolled.push(this);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    motion = null;
  });

  afterEach(() => {
    motion?.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('falls back to the static layout, rail jumps included, when the scene fails to mount', () => {
    // The server markup, with the ticks the rail enables in every layout.
    const copy = root.cloneNode(true) as HTMLElement;
    copy.querySelectorAll<HTMLButtonElement>('[data-xv-tick]').forEach((tick) => (tick.disabled = false));
    const expected = snapshot(copy);
    const real = vi.mocked(createProductStage).getMockImplementation()!;
    vi.mocked(createProductStage)
      .mockImplementationOnce(real)
      .mockImplementationOnce(() => {
        throw new Error('stage');
      });

    motion = initProjectsMotion({ ready: Promise.resolve(), lenis: null });
    expect(console.error).toHaveBeenCalled(); // mountPinnedSection caught it and unpinned
    expect(snapshot(root)).toEqual(expected);
    root.querySelector<HTMLButtonElement>('[data-xv-tick="2"]')!.click();
    expect(scrolled).toEqual([root.querySelector('[data-swipe-track] > [data-xv-product="2"]')]);
  });

  it.each([
    ['stopped (under the open sheet): started for the jump, stopped again', true, ['start', 'reveal', 'stop']],
    ['running: left alone', false, ['reveal']],
  ])('reveals through the scene with Lenis %s, even when the jump throws', async (_, stopped, expected) => {
    const calls: string[] = [];
    const lenis = { isStopped: stopped, start: () => calls.push('start'), stop: () => calls.push('stop'), scrollTo: vi.fn() };
    const reveal = vi.fn<ProjectsScene['reveal']>(() => {
      calls.push('reveal');
      throw new Error('jump');
    });
    vi.mocked(createProjectsScene).mockImplementationOnce(() => ({ jump: vi.fn(), reveal, render: vi.fn(), measure: vi.fn(), dispose: vi.fn() }));
    motion = initProjectsMotion({ ready: Promise.resolve(), lenis: lenis as unknown as Lenis });

    await expect(motion.reveal('p2-1', { refresh: false })).resolves.toBeUndefined();
    expect(reveal).toHaveBeenCalledWith(2, 1);
    expect(calls).toEqual(expected);
  });
});
