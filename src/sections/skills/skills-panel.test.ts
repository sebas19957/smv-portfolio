// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import gsap from '../../shared/motion/gsap';
import { createSkillsPanel, rowPlotDelay, type SkillsPanel } from './skills-panel';

/** Three series: 15 rows (fills the panel), 4 rows (leaves room below) and 6 rows. */
const LEVELS = [
  [95, 95, 90, 90, 95, 75, 85, 95, 90, 85, 90, 80, 80, 85, 75],
  [90, 85, 80, 80],
  [90, 90, 90, 85, 80, 85],
];
const pad = (width: number, value: number) => String(value).padStart(width, '0');
const mean = (levels: number[]) => Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length);

/** The SkillSeries.astro contract, trimmed to what the panel reads and writes. */
function seriesMarkup(levels: number[], k: number): string {
  const lines = [...new Set(levels)].sort((a, b) => a - b);
  return `
    <li class="series" data-series="${k}" data-pin-step="${k + 1}" data-vf-target="Tgt · ${k}">
      <header data-head>
        <p><span data-series-index>Series ${pad(2, k + 1)} / 07</span> <span data-series-range>C0${k + 1}–07 · R3–5</span></p>
        <h3 data-series-title>Series title ${k}</h3>
        <p><b data-stat="count">${pad(2, levels.length)}</b> elements · mean <b data-stat="mean">${pad(3, mean(levels))}</b>% · peak <b data-stat="peak">${pad(3, Math.max(...levels))}</b>%</p>
      </header>
      <div aria-hidden="true">${levels.map((level, i) => `<div data-cell="${i + 1}" data-level="${level}"><span data-cell-z>${level}</span></div>`).join('')}</div>
      <ol>
        ${levels
          .map(
            (level, i) => `
          <li data-row="${10 * k + i + 1}">
            <span>Skill ${i + 1}</span>
            <span style="--p: ${level / 100}" data-meter="${level}" role="meter" aria-valuenow="${level}">
              <span><span data-meter-lit></span><span data-meter-fill></span><span data-meter-track></span></span>
              <span data-meter-readout>${pad(3, level)}</span>
            </span>
          </li>`,
          )
          .join('')}
      </ol>
      <div aria-hidden="true" data-spectrum>
        <p><span>Spectrum</span><span data-spectrum-label>${lines.length} lines · ${lines[0]}–${lines.at(-1)}</span></p>
        <div>${lines.map((level) => `<i style="left: ${level}%; height: 16px;" data-spectrum-line></i>`).join('')}</div>
      </div>
    </li>`;
}

const markup = () => `
  <div data-skills>
    <div data-skills-panel>
      <ol data-swipe-track>${LEVELS.map(seriesMarkup).join('')}</ol>
    </div>
  </div>`;

/** happy-dom has no layout: the panel's inner height and every series header (title included). */
function stubLayout(root: HTMLElement, panelHeight: number): void {
  const define = (el: Element, key: string, value: number) => Object.defineProperty(el, key, { configurable: true, value });
  define(root.querySelector('[data-skills-panel]')!, 'clientHeight', panelHeight);
  root.querySelectorAll('[data-head]').forEach((head) => define(head, 'offsetHeight', 82));
  root.querySelectorAll('[data-series-title]').forEach((title) => define(title, 'offsetHeight', 40));
}

describe('createSkillsPanel', () => {
  let root: HTMLElement;
  let panel: SkillsPanel;
  let ctx: gsap.Context;
  let serverText = '';

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const series = (k: number) => el(`[data-series="${k}"]`);
  const panelEl = () => el('[data-skills-panel]');
  /** What the scene does: every panel tween belongs to its context. */
  const run = <T>(fn: () => T): T => {
    let result!: T;
    ctx.add(() => {
      result = fn();
    });
    return result;
  };
  /** Plays every tween under the panel to its end, as time would. */
  const settle = () => {
    const targets = [panelEl(), ...all('[data-skills-panel] *')];
    gsap.getTweensOf(targets).forEach((tween) => tween.progress(1));
    // Counts and sweeps tween proxies and timelines, not the elements themselves.
    gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(1));
  };
  const opacity = (node: Element) => Number(gsap.getProperty(node, 'opacity'));
  /**
   * Text with whitespace collapsed. happy-dom has no layout, so GSAP's transform parsing re-inserts
   * each series before its next element sibling, which moves the whitespace node between them.
   */
  const text = (node: Element) => (node.textContent ?? '').replace(/\s+/g, ' ');

  function mount(panelHeight = 659): void {
    stubLayout(root, panelHeight);
    ctx = gsap.context(() => {});
    panel = createSkillsPanel(root);
    run(() => panel.measure());
  }

  beforeEach(() => {
    document.body.innerHTML = markup();
    root = document.querySelector<HTMLElement>('[data-skills]')!;
    serverText = text(panelEl());
  });

  afterEach(() => {
    ctx?.revert();
    panel?.dispose();
    document.body.innerHTML = '';
  });

  it('fits each series to the panel: rows at comfort height with the spectrum while they fit', () => {
    // 659px panel: 621px available, a 100px header (82 + 18), 521px for rows and spectrum.
    mount(659);
    expect(series(0).style.getPropertyValue('--row-h')).toBe('28px'); // (521 − 100) / 15
    expect(series(1).style.getPropertyValue('--row-h')).toBe('42px'); // capped
    for (const k of [0, 1, 2]) expect(el(`[data-series="${k}"] [data-spectrum]`).style.display).toBe('');
    expect(all('[data-series-title]').map((title) => title.style.minHeight)).toEqual(['40px', '40px', '40px']);
  });

  it('drops the spectrum first, then shrinks the rows to the 22px floor on short panels', () => {
    // 477px panel (1280x700): 339px for 15 rows; the spectrum would leave them 15px.
    mount(477);
    expect(series(0).style.getPropertyValue('--row-h')).toBe('22px');
    expect(el('[data-series="0"] [data-spectrum]').style.display).toBe('none');
    expect(series(1).style.getPropertyValue('--row-h')).toBe('42px');
    expect(el('[data-series="1"] [data-spectrum]').style.display).toBe('');
  });

  it('opens from the right onto the first series, clipped to its content, and returns d0 0.32', () => {
    mount(659);
    const d0 = run(() => panel.show(0));
    expect(d0).toBeCloseTo(0.32);
    // Content: 20 + 100 + 15·28 + 100 + 18 = 658, so 1px is clipped off the bottom.
    expect(panelEl().style.clipPath).toBe('inset(0% 0% 1px 100%)');
    expect(series(0).hasAttribute('data-active')).toBe(true);
    expect(opacity(series(0))).toBe(1);
    settle();
    expect(panelEl().style.clipPath).toBe('inset(0% 0% 1px 0%)');
  });

  it('plays the incoming series in: decodes, counts, row wipes, meter sweeps and spectrum lines', () => {
    mount(659);
    run(() => panel.show(0));
    const head = all('[data-series="0"] [data-stat]').map((stat) => stat.textContent);
    expect(head).toEqual(['00', '000', '000']);
    expect(all('[data-series="0"] [data-row]').every((row) => row.style.clipPath === 'inset(0% 100% 0% 0%)')).toBe(true);
    expect(all('[data-series="0"] [data-meter-readout]').every((readout) => readout.textContent === '000')).toBe(true);
    expect(all('[data-series="0"] [data-spectrum-line]').every((line) => Number(gsap.getProperty(line, 'scaleY')) === 0)).toBe(true);
    // The rows wipe in from d0, one 0.034s apart; each meter starts 0.18s into its row.
    const rows = gsap.getTweensOf(all('[data-series="0"] [data-row]'))[0];
    expect(rows.delay()).toBeCloseTo(0.32);
    expect(rowPlotDelay(0.32, 2)).toBeCloseTo(0.32 + 0.18 + 2 * 0.034);

    settle();
    expect(all('[data-series="0"] [data-stat]').map((stat) => stat.textContent)).toEqual(['15', '087', '095']);
    expect(el('[data-series="0"] [data-series-title]').textContent).toBe('Series title 0');
    expect(el('[data-series="0"] [data-series-index]').textContent).toBe('Series 01 / 07');
    expect(el('[data-series="0"] [data-spectrum-label]').textContent).toBe('5 lines · 75–95');
    expect(all('[data-series="0"] [data-row]').every((row) => row.style.clipPath === 'inset(0% 0% 0% 0%)')).toBe(true);
    expect(all('[data-series="0"] [data-meter-readout]').map((readout) => readout.textContent)).toEqual(LEVELS[0].map((level) => pad(3, level)));
    expect(all('[data-series="0"] [data-spectrum-line]').every((line) => Number(gsap.getProperty(line, 'scaleY')) === 1)).toBe(true);
  });

  it('switches series: the outgoing one fades up and out, the clip follows the new content, d0 0.14', () => {
    mount(659);
    run(() => panel.show(0));
    settle();
    const d0 = run(() => panel.show(1));
    expect(d0).toBeCloseTo(0.14);
    expect(series(0).hasAttribute('data-active')).toBe(false);
    expect(series(1).hasAttribute('data-active')).toBe(true);
    settle();
    expect(opacity(series(0))).toBe(0);
    expect(Number(gsap.getProperty(series(0), 'y'))).toBe(-10);
    expect(opacity(series(1))).toBe(1);
    // 659 − (20 + 100 + 4·42 + 118) = 253.
    expect(panelEl().style.clipPath).toBe('inset(0% 0% 253px 0%)');
    // Inactive series stay in the accessibility tree: no visibility or display on them.
    for (const node of all('[data-swipe-track] > [data-series]')) {
      expect(node.style.visibility).toBe('');
      expect(node.style.display).toBe('');
    }
  });

  it('closes to the right on -1 and re-applies the open clip when measured again', () => {
    mount(659);
    run(() => panel.show(1));
    settle();
    stubLayout(root, 640);
    run(() => panel.measure());
    expect(panelEl().style.clipPath).toBe('inset(0% 0% 234px 0%)');
    expect(run(() => panel.show(-1))).toBe(0);
    expect(series(1).hasAttribute('data-active')).toBe(false);
    settle();
    expect(panelEl().style.clipPath).toBe('inset(0% 0% 234px 100%)');
    expect(panelEl().hasAttribute('aria-live')).toBe(false);
  });

  it('measures the settled header when measured in the same tick as show, before its decodes render', () => {
    mount(659);
    // Text-dependent layout: an emptied title or index line collapses, as it does in a browser.
    for (const head of all('[data-head]')) {
      const title = head.querySelector<HTMLElement>('[data-series-title]')!;
      const index = head.querySelector<HTMLElement>('[data-series-index]')!;
      Object.defineProperty(title, 'offsetHeight', { configurable: true, get: () => (title.textContent ? 40 : 0) });
      Object.defineProperty(head, 'offsetHeight', { configurable: true, get: () => (index.textContent ? 22 : 0) + title.offsetHeight + 20 });
    }
    // A ScrollTrigger refresh at a restored mid-pin scroll: its first render shows a series, then measures.
    run(() => {
      panel.show(1);
      panel.measure();
    });
    expect(el('[data-series="1"] [data-series-title]').style.minHeight).toBe('40px');
    // 659 − (20 + 100 + 4·42 + 118) = 253, as measured at rest.
    expect(panelEl().style.clipPath).toBe('inset(0% 0% 253px 0%)');
  });

  it('never stacks two sweeps on a series shown again before its first one ran', () => {
    mount(659);
    run(() => panel.show(0));
    run(() => panel.show(1));
    run(() => panel.show(0));
    const meters = all('[data-series="0"] [data-meter-fill]');
    expect(gsap.getTweensOf(meters).filter((tween) => tween.isActive() || tween.progress() < 1).length).toBe(meters.length);
  });

  it('leaves no inline style, attribute, counted number or decoded text once reverted and disposed', () => {
    mount(659);
    run(() => panel.show(0));
    settle();
    run(() => panel.show(2));
    gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(0.4)); // mid-flight
    ctx.revert();
    panel.dispose();

    const touched = [panelEl(), ...all('[data-skills-panel] *')];
    // Time passes: a tween that survived would now write its values.
    gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(1));
    const props = (node: HTMLElement) =>
      Array.from({ length: node.style.length }, (_, i) => node.style.item(i)).filter((prop) => !['--p', 'left', 'height'].includes(prop));
    expect(touched.filter((node) => props(node).length).map((node) => `${node.tagName} ${props(node).join(',')}`)).toEqual([]);
    expect(all('[data-active]')).toEqual([]);
    expect(text(panelEl())).toBe(serverText);
  });
});
