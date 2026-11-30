// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap, { ScrollTrigger } from '../../shared/motion/gsap';
import type { PinnedControls, PinnedScene } from '../../shared/motion/pinned/pinned-section';
import { createStepModel } from '../../shared/motion/pinned/step-model';
import { STOP_COUNT } from './camera';
import { rulerMarks } from './sheet-layout';
import { SKILL_SERIES } from './skills-model';
import { createSkillsScene } from './skills-scene';
import { barProgress } from './stage-geometry';

// Spied, not replaced: lets a test read the scene's own context.
vi.mock('../../shared/motion/detached-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/motion/detached-context')>();
  return { ...actual, detachedContext: vi.fn(actual.detachedContext) };
});

const MARKS = rulerMarks();
/** Every element the scene writes to. */
const TOUCHED =
  '[data-block], [data-caption], [data-dimmable], [data-skills-key], [data-skills-legend], [data-cell], [data-cell-fill], [data-skills-panel], [data-skills-lens], [data-skills-cam], [data-skills-hint], [data-ruler-label], [data-ruler-tick], [data-ruler-hl], [data-vf-corner], [data-vf-tag-anchor], [data-vf-scan], [data-vf-tag], [data-bar-progress], [data-series], [data-row], [data-series-title], [data-spectrum], [data-spectrum-line], [data-legend-row], [data-meter-fill], [data-meter-track], [data-meter-lit]';
const CATEGORIES = SKILL_SERIES.map((series) => series.category);
/** Two cells per block are enough to tell the framed series from the rest. */
const LEVELS = [95, 80];
const OVERVIEW = 'Plate · 57 elements · 7 series';
const ALL = 'Plate · all 57 elements';

const cell = (index: number, level: number) =>
  `<div data-cell="${index}" data-level="${level}" style="--p: ${level / 100};"><span data-cell-z>${level}</span><span data-cell-fill></span></div>`;
const meter = (level: number) =>
  `<span style="--p: ${level / 100}" data-meter="${level}"><span data-meter-lit></span><span data-meter-fill></span><span data-meter-track></span><span data-meter-readout>0${level}</span></span>`;

/** A panel series (SkillSeries.astro): its rows link to the sheet cells by `data-row` = `data-cell`. */
const panelSeries = (category: string, k: number) => `
  <li data-series="${k}" data-pin-step="${k + 1}" data-vf-target="Tgt · ${category}">
    <header>
      <p><span data-series-index>Series 0${k + 1} / 07</span> <span data-series-range>C03–07 · R3–5</span></p>
      <h3 data-series-title>${category}</h3>
      <p><b data-stat="count">02</b> elements · mean <b data-stat="mean">088</b>% · peak <b data-stat="peak">095</b>%</p>
    </header>
    <ol>${LEVELS.map((level, i) => `<li data-row="${2 * k + i + 1}"><span>Skill ${2 * k + i + 1}</span>${meter(level)}</li>`).join('')}</ol>
    <div aria-hidden="true" data-spectrum>
      <p><span>Spectrum</span><span data-spectrum-label>2 lines · 80–95</span></p>
      <div>${LEVELS.map((level) => `<i style="left: ${level}%; height: 16px;" data-spectrum-line></i>`).join('')}</div>
    </div>
  </li>`;

/** The Task 9 DOM contract, trimmed to what the pinned scene reads and writes. */
const markup = () => `
  <div data-skills data-pin-track>
    <div data-pin-stage>
      <div data-skills-hud>
        <p data-skills-hint>Scroll</p>
        <p data-skills-readout data-template="ZOOM {zoom}×"></p>
        <div data-ruler-x>
          ${MARKS.columns.map((m) => `<span data-ruler-label data-col="${m.index}" data-at="${m.at}"></span>`).join('')}
          ${MARKS.columnEdges.map((at) => `<span data-ruler-tick data-at="${at}"></span>`).join('')}
          <span data-ruler-hl></span>
        </div>
        <div data-ruler-y>
          ${MARKS.rows.map((m) => `<span data-ruler-label data-row="${m.index}" data-at="${m.at}"></span>`).join('')}
          ${MARKS.rowEdges.map((at) => `<span data-ruler-tick data-at="${at}"></span>`).join('')}
          <span data-ruler-hl></span>
        </div>
        <div data-vf data-overview="${OVERVIEW}" data-all="${ALL}">
          <i data-vf-corner="tl"></i><i data-vf-corner="tr"></i><i data-vf-corner="bl"></i><i data-vf-corner="br"></i>
          <span data-vf-tag-anchor><span data-vf-tag>${OVERVIEW}</span></span>
          <i data-vf-scan></i>
        </div>
      </div>
      <div data-skills-lens>
        <div data-skills-cam>
          <div style="--x: 246;" data-dimmable>Intro</div>
          <aside style="--x: 1010;" data-dimmable>Note</aside>
          <div data-skills-sheet>
            ${CATEGORIES.map(
              (category, k) =>
                `<div style="--x: 0;" data-block data-category="${category}" data-series="${k}">${LEVELS.map((level, i) => cell(2 * k + i + 1, level)).join('')}</div>`,
            ).join('')}
            ${CATEGORIES.map((category) => `<div style="--x: 0;" data-caption data-category="${category}"></div>`).join('')}
            <span style="--x: 268;" data-dimmable></span>
            <figure style="--x: 869;" aria-hidden="true" data-skills-key data-dimmable>${cell(1, 95)}</figure>
            <div style="--x: 869;" aria-hidden="true" data-skills-legend>
              <p>Legend · 7 series · mean level 79%</p>
              ${CATEGORIES.map((category) => `<div data-legend-row><span>${category}</span>${meter(85)}</div>`).join('')}
            </div>
          </div>
        </div>
      </div>
      <nav data-skills-bar>
        <span data-bar-progress></span>
        ${CATEGORIES.map((_, k) => `<button type="button" data-series-button="${k}"></button>`).join('')}
      </nav>
      <div data-skills-panel>
        <ol data-swipe-track>${CATEGORIES.map(panelSeries).join('')}</ol>
      </div>
    </div>
  </div>`;

/** happy-dom has no layout: give the stage and its chrome the sizes a 1440x900 viewport has. */
function stubLayout(root: HTMLElement): void {
  const set = (selector: string, props: Record<string, number>) => {
    const el = root.querySelector(selector)!;
    for (const [key, value] of Object.entries(props)) Object.defineProperty(el, key, { configurable: true, value });
  };
  set('[data-pin-stage]', { clientWidth: 1278, clientHeight: 809 });
  set('[data-ruler-x]', { offsetTop: 44, offsetHeight: 24 });
  set('[data-ruler-y]', { offsetWidth: 30 });
  set('[data-skills-bar]', { offsetHeight: 54 });
  set('[data-skills-panel]', { clientHeight: 659 });
}

/** Resting on `stop` (the camera holds there). */
const rest = (stop: number) => ({ step: stop, localProgress: 0 });
const progressOf = (stop: number) => stop / (STOP_COUNT - 1);

describe('createSkillsScene', () => {
  let root: HTMLElement;
  let scene: PinnedScene;
  let controls: PinnedControls & { scrollToStep: Mock<PinnedControls['scrollToStep']> };
  let disposed = false;

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const sheetCells = () => all('[data-block] [data-cell]');
  const opacity = (node: Element) => Number(gsap.getProperty(node, 'opacity'));
  /** Plays every tween of `targets` to its end, as time would. */
  const settle = (targets: Element | Element[]) => gsap.getTweensOf(targets).forEach((tween) => tween.progress(1));
  /** The intro timeline holds the lens focus pull. */
  const intro = () => gsap.getTweensOf(el('[data-skills-lens]'))[0]?.parent as gsap.core.Timeline;
  const show = (stop: number) => scene.render(progressOf(stop), rest(stop));
  /** Tweens of `target` still to run (the finished intro keeps its own in its timeline). */
  const pending = (target: Element) => gsap.getTweensOf(target).filter((tween) => tween.progress() < 1).length;

  function mount(ready: Promise<void> = new Promise(() => {})): void {
    scene = createSkillsScene(root, controls, { ready });
    scene.measure?.();
  }

  beforeEach(() => {
    document.body.innerHTML = markup();
    root = document.querySelector<HTMLElement>('[data-skills]')!;
    stubLayout(root);
    controls = { model: createStepModel(Array(STOP_COUNT).fill(1)), scrollToStep: vi.fn<PinnedControls['scrollToStep']>() };
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) scene.dispose();
    outer?.kill();
    outer = null;
    document.body.innerHTML = '';
  });

  it('writes the intro start states and leaves cells outside the sheet alone', () => {
    mount();
    expect(Number(gsap.getProperty(el('[data-skills-lens]'), 'scale'))).toBeCloseTo(1.06);
    for (const node of sheetCells()) {
      expect(opacity(node)).toBe(0);
      expect(Number(gsap.getProperty(node, 'y'))).toBe(12);
      expect(node.querySelector('[data-cell-z]')!.textContent).toBe('0');
    }
    for (const node of all('[data-caption], [data-dimmable], [data-ruler-label], [data-ruler-tick], [data-vf-corner], [data-vf-tag-anchor]')) {
      expect(opacity(node)).toBe(0);
    }
    expect(el('[data-skills-key] [data-cell-z]').textContent).toBe('95');
    expect(opacity(el('[data-skills-key] [data-cell]'))).toBe(1);
  });

  it('plays the intro: the cells plot in and count up to their levels', () => {
    mount();
    show(0);
    intro().progress(1);
    expect(Number(gsap.getProperty(el('[data-skills-lens]'), 'scale'))).toBe(1);
    for (const node of sheetCells()) {
      const level = Number(node.dataset.level);
      expect(opacity(node)).toBe(1);
      expect(Number(gsap.getProperty(node, 'y'))).toBe(0);
      expect(node.querySelector('[data-cell-z]')!.textContent).toBe(String(level));
      expect(Number(gsap.getProperty(node.querySelector('[data-cell-fill]')!, 'scaleX'))).toBeCloseTo(level / 100);
    }
    for (const node of all('[data-caption], [data-dimmable], [data-ruler-label], [data-vf-corner], [data-vf-tag-anchor]')) {
      expect(opacity(node)).toBe(1);
    }
  });

  it('waits for ready, then hurries the intro once the pin has started', async () => {
    let arm = () => {};
    mount(new Promise<void>((resolve) => (arm = resolve)));
    scene.render(0.05, { step: 0, localProgress: 0.2 });
    expect(intro().paused()).toBe(true);
    arm();
    await Promise.resolve();
    scene.render(0.06, { step: 0, localProgress: 0.25 });
    expect(intro().paused()).toBe(false);
    expect(intro().timeScale()).toBeCloseTo(2.2);
  });

  it('dims every series but the framed one, and the furniture more for most series than for AI', () => {
    mount();
    show(0);
    intro().progress(1);
    const blocks = all('[data-block]');
    const captions = all('[data-caption]');
    const furniture = all('[data-dimmable]');
    const hint = el('[data-skills-hint]');
    const settleAll = () => settle([...blocks, ...captions, ...furniture, hint]);

    show(1);
    settleAll();
    expect(blocks.map(opacity)).toEqual([1, 0.13, 0.13, 0.13, 0.13, 0.13, 0.13]);
    expect(captions.map(opacity)).toEqual([1, 0.22, 0.22, 0.22, 0.22, 0.22, 0.22]);
    expect(furniture.map(opacity)).toEqual(furniture.map(() => 0.14));
    expect(opacity(hint)).toBe(0);

    show(7);
    settleAll();
    expect(blocks.map(opacity)).toEqual([0.13, 0.13, 0.13, 0.13, 0.13, 0.13, 1]);
    expect(furniture.map(opacity)).toEqual(furniture.map(() => 0.4));

    show(8);
    settleAll();
    const key = el('[data-skills-key]');
    expect([...blocks, ...captions, ...furniture.filter((node) => node !== key)].map(opacity).every((value) => value === 1)).toBe(true);
    expect(opacity(key)).toBe(0); // the legend has replaced it
    expect(opacity(hint)).toBe(0);
    show(0);
    settleAll();
    expect(opacity(hint)).toBe(1);
  });

  it('leaves the furniture to the intro, which fades it in to the shown stop', () => {
    mount();
    show(4);
    settle(all('[data-block]'));
    expect(all('[data-caption]').map(opacity).every((value) => value === 0)).toBe(true);
    intro().progress(1);
    settle(all('[data-caption], [data-dimmable]'));
    expect(all('[data-caption]').map(opacity)).toEqual([0.22, 0.22, 0.22, 1, 0.22, 0.22, 0.22]);
    expect(all('[data-dimmable]').map(opacity).every((value) => value === 0.14)).toBe(true);
  });

  it('lights the ruler labels over the framed series; only row * for AI', () => {
    mount();
    const lit = () => all('.is-on').map((label) => label.dataset.col ? `c${label.dataset.col}` : `r${label.dataset.row}`);
    show(1);
    expect(lit()).toEqual(['c3', 'c4', 'c5', 'c6', 'c7', 'r3', 'r4', 'r5']);
    show(7);
    expect(lit()).toEqual(['r6']);
    show(8);
    expect(lit()).toEqual([]);
  });

  it('decodes the viewfinder tag to what the shown stop frames', () => {
    mount();
    const tag = el('[data-vf-tag]');
    show(2);
    settle(tag);
    expect(tag.textContent).toBe('Tgt · backend');
    show(8);
    settle(tag);
    expect(tag.textContent).toBe(ALL);
    show(0);
    settle(tag);
    expect(tag.textContent).toBe(OVERVIEW);
  });

  it('drives the category bar and jumps to a series stop on click', () => {
    mount();
    show(2);
    expect(all('[aria-current]').map((button) => button.dataset.seriesButton)).toEqual(['1']);
    expect(el('[data-bar-progress]').style.transform).toBe(`scaleX(${barProgress(2)})`);
    el('[data-series-button="3"]').click();
    expect(controls.scrollToStep).toHaveBeenCalledWith(4);
    show(0);
    expect(all('[aria-current]')).toEqual([]);
  });

  it('opens the side panel on the framed series and closes it at the overview and the final stop', () => {
    mount();
    const series = (k: number) => el(`[data-swipe-track] > [data-series="${k}"]`);
    const clip = () => el('[data-skills-panel]').style.clipPath;
    const settlePanel = () => settle([el('[data-skills-panel]'), ...all('[data-swipe-track] > [data-series]')]);
    show(0);
    expect(all('[data-swipe-track] > [data-active]')).toEqual([]);
    show(2);
    settlePanel();
    expect(all('[data-swipe-track] > [data-active]')).toEqual([series(1)]);
    expect(clip()).toMatch(/^inset\(0% 0% \d+px 0%\)$/);
    show(3);
    settlePanel();
    expect(all('[data-swipe-track] > [data-active]')).toEqual([series(2)]);
    show(8);
    settlePanel();
    expect(all('[data-swipe-track] > [data-active]')).toEqual([]);
    expect(clip()).toMatch(/ 100%\)$/);
    expect(el('[data-skills-panel]').hasAttribute('aria-live')).toBe(false);
  });

  it('re-plots the framed block in step with its panel rows, and only that block', () => {
    mount();
    show(0);
    intro().progress(1);
    show(2);
    const block = all('[data-block][data-series="1"] [data-cell]');
    block.forEach((node, i) => {
      const fill = node.querySelector('[data-cell-fill]')!;
      expect(node.querySelector('[data-cell-z]')!.textContent).toBe('0');
      expect(Number(gsap.getProperty(fill, 'scaleX'))).toBe(0);
      // d0 is 0.32 when the panel opens; cell i plots with row i's meter.
      expect(gsap.getTweensOf(fill)[0].delay()).toBeCloseTo(0.32 + 0.18 + i * 0.034);
    });
    gsap.globalTimeline.getChildren(true, true, false).forEach((tween) => tween.progress(1));
    for (const node of all('[data-block] [data-cell]')) {
      expect(node.querySelector('[data-cell-z]')!.textContent).toBe(node.dataset.level);
      expect(Number(gsap.getProperty(node.querySelector('[data-cell-fill]')!, 'scaleX'))).toBeCloseTo(Number(node.dataset.level) / 100);
    }
  });

  it('sweeps the scan line across the viewfinder while the block plots', () => {
    mount();
    show(2);
    const scanEl = el('[data-vf-scan]');
    // The scan timeline tweens the camera's `{ p, a }` scan object.
    const scansScanObject = (tl: gsap.core.Timeline) =>
      tl.getChildren(false, true, false).some((tween: gsap.core.Animation) => {
        const target: unknown = (tween as gsap.core.Tween).targets()[0];
        return typeof target === 'object' && target !== null && 'p' in target && 'a' in target;
      });
    const scan = gsap.globalTimeline
      .getChildren(false, false, true)
      .filter((child): child is gsap.core.Timeline => child instanceof gsap.core.Timeline)
      .find(scansScanObject)!;
    expect(scan.duration()).toBeCloseTo(0.32 + 0.9 + 0.3);
    scan.progress(0.5);
    expect(scanEl.style.opacity).toBe('0.9');
    expect(scanEl.style.transform).toMatch(/^translate3d/);
    scan.progress(1);
    expect(scanEl.getAttribute('style')).toBeNull();
  });

  it('swaps the key for the legend at the final stop and restores both on the way back', () => {
    mount();
    show(0);
    intro().progress(1);
    const key = el('[data-skills-key]');
    const legend = el('[data-skills-legend]');
    const rows = all('[data-legend-row]');
    const readouts = all('[data-skills-legend] [data-meter-readout]');
    const settleSwap = () => settle([key, legend, ...rows, ...all('[data-skills-legend] *')]);

    show(7);
    settle(all('[data-dimmable]'));
    expect(opacity(key)).toBe(0.4);
    expect(inlineProps(legend)).toEqual([]);

    show(8);
    expect(legend.style.visibility).toBe('inherit');
    expect(opacity(legend)).toBe(1);
    expect(rows.every((row) => row.style.clipPath === 'inset(0% 100% 0% 0%)')).toBe(true);
    expect(readouts.every((readout) => readout.textContent === '000')).toBe(true);
    gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(1));
    expect(opacity(key)).toBe(0);
    expect(key.style.visibility).toBe(''); // aria-hidden: faded by opacity only (F20)
    expect(rows.every((row) => row.style.clipPath === 'inset(0% 0% 0% 0%)')).toBe(true);
    expect(readouts.map((readout) => readout.textContent)).toEqual(readouts.map(() => '085'));

    show(7);
    settleSwap();
    expect(opacity(key)).toBe(0.4);
    // Back to the state before stop 8: the legend hidden by its CSS, nothing inline.
    expect(inlineProps(legend)).toEqual([]);
    expect([...rows, ...all('[data-skills-legend] [data-meter] *')].filter((node) => node.hasAttribute('style'))).toEqual([]);
  });

  it('lets the last stop win the key fade when stops change faster than the fades', () => {
    mount();
    show(0);
    intro().progress(1);
    const key = el('[data-skills-key]');
    const legend = el('[data-skills-legend]');
    show(7);
    settle(all('[data-dimmable]'));
    // 8 → 7 → 8: the delayed fade-in of the way back must not land after the second fade-out.
    show(8);
    show(7);
    show(8);
    expect(pending(key)).toBe(1);
    settle([key, legend]);
    expect(opacity(key)).toBe(0);
    expect(legend.style.visibility).toBe('inherit');
    // 8 → 7 → 6: the dim of stop 6 wins over the pending fade-in.
    show(7);
    show(6);
    expect(pending(key)).toBe(1);
    settle([key, legend]);
    expect(opacity(key)).toBe(0.14);
  });

  it('lights a sheet cell while its panel row is hovered, never the key sample', () => {
    mount();
    show(1);
    const row = el('[data-swipe-track] [data-row="1"]');
    const sheetCell = el('[data-block] [data-cell="1"]');
    row.dispatchEvent(new MouseEvent('mouseenter'));
    expect(row.classList.contains('is-hot')).toBe(true);
    expect(sheetCell.classList.contains('is-hot')).toBe(true);
    expect(el('[data-skills-key] [data-cell="1"]').classList.contains('is-hot')).toBe(false);
    row.dispatchEvent(new MouseEvent('mouseleave'));
    expect(all('.is-hot')).toEqual([]);
    // A stop change clears what the cursor left lit.
    row.dispatchEvent(new MouseEvent('mouseenter'));
    show(2);
    expect(all('.is-hot')).toEqual([]);
  });

  it.each([
    ['dispose', () => scene.dispose()],
    [
      'a mode switch (the matchMedia context reverts before the scene disposes)',
      () => {
        outer?.revert();
        scene.dispose();
      },
    ],
  ])('leaves no inline style, counted number or decoded text after %s', async (_, leave) => {
    const panelText = text(el('[data-skills-panel]'));
    const legendText = text(el('[data-skills-legend]'));
    outer = gsap.context(() => mount(Promise.resolve()));
    await Promise.resolve();
    show(0);
    intro().progress(0.5);
    show(3);
    intro().progress(1);
    show(8); // the legend in, the panel closing
    el('[data-swipe-track] [data-row="5"]').dispatchEvent(new MouseEvent('mouseenter'));
    show(3);
    scene.render(0.8, { step: 7, localProgress: 0.9 }); // mid-flight to the final stop, tweens running
    leave();
    disposed = true;

    const touched = all(TOUCHED);
    // Time passes: a tween the scene started and did not revert would now write its values.
    settle(touched);
    gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(1));
    const styled = touched.filter((node) => inlineProps(node).length > 0);
    expect(styled.map((node) => `${node.tagName} ${inlineProps(node).join(',')}`)).toEqual([]);
    expect(all('[data-series]').filter((node) => node.style.getPropertyValue('--row-h'))).toEqual([]);
    for (const node of sheetCells()) expect(node.querySelector('[data-cell-z]')!.textContent).toBe(node.dataset.level);
    expect(el('[data-vf-tag]').textContent).toBe(OVERVIEW);
    expect(all('.is-on, .is-hot, [aria-current], [data-active]')).toEqual([]);
    expect(el('[data-skills-readout]').textContent).toBe('');
    expect(text(el('[data-skills-panel]'))).toBe(panelText);
    expect(text(el('[data-skills-legend]'))).toBe(legendText);
  });

  it('forgets finished tweens over a long session and still leaves no inline style once disposed', async () => {
    const finishAll = () => gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(1));
    mount(Promise.resolve());
    await Promise.resolve();
    const ctx = vi.mocked(detachedContext).mock.results.at(-1)!.value as gsap.Context;
    show(0);
    intro().progress(1);
    // 30 stop changes, about three laps of the 9 stops, each played to its end before the next.
    const recorded: number[] = [];
    for (let change = 1; change <= 30; change++) {
      show(change % STOP_COUNT);
      recorded.push((ctx.data as unknown[]).length);
      finishAll();
    }
    // Steady state: a lap records no more than the one before it.
    expect(recorded.slice(18, 27)).toEqual(recorded.slice(9, 18));
    show(3); // left mid-flight
    scene.dispose();
    disposed = true;

    const touched = all(TOUCHED);
    finishAll();
    expect(touched.filter((node) => inlineProps(node).length > 0).map((node) => `${node.tagName} ${inlineProps(node).join(',')}`)).toEqual([]);
  });

  it('stops lighting cells on hover once disposed', () => {
    mount();
    scene.dispose();
    disposed = true;
    el('[data-swipe-track] [data-row="1"]').dispatchEvent(new MouseEvent('mouseenter'));
    expect(all('.is-hot')).toEqual([]);
  });

  it('does not arm the intro once disposed', async () => {
    let arm = () => {};
    mount(new Promise<void>((resolve) => (arm = resolve)));
    const before = ScrollTrigger.getAll().length;
    scene.dispose();
    disposed = true;
    arm();
    await Promise.resolve();
    expect(ScrollTrigger.getAll().length).toBe(before);
  });
});

let outer: gsap.Context | null = null;

/** Inline properties other than the custom properties and spectrum-line placement the markup carries. */
function inlineProps(node: HTMLElement): string[] {
  const server = node.hasAttribute('data-spectrum-line') ? ['left', 'height'] : [];
  return Array.from({ length: node.style.length }, (_, i) => node.style.item(i)).filter((prop) => !prop.startsWith('--') && !server.includes(prop));
}

/**
 * Text with whitespace collapsed. happy-dom has no layout, so GSAP's transform parsing re-inserts
 * an element before its next element sibling, which moves the whitespace node between them.
 */
function text(node: Element): string {
  return (node.textContent ?? '').replace(/\s+/g, ' ');
}
