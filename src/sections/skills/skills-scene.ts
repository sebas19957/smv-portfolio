import { replayDecode, settleDecode } from '../../features/text-motion/text-motion';
import type { SkillCategory } from '../../i18n/types';
import { countTo } from '../../shared/motion/count-to';
import gsap, { EASE, ScrollTrigger } from '../../shared/motion/gsap';
import type { PinnedControls, PinnedScene } from '../../shared/motion/pinned/pinned-section';
import { STOP_COUNT } from './camera';
import { bindCategoryBar } from './category-bar';
import { restoreMeter, sweepMeter } from './level-meter';
import { cellPosition, PLACEMENT, seriesRange, SHEET } from './sheet-layout';
import { createSkillsCamera } from './skills-camera';
import { SKILL_SERIES } from './skills-model';
import { createSkillsPanel, rowPlotDelay } from './skills-panel';
import { barProgress } from './stage-geometry';

/** Opacity of what the camera does not frame at a series stop. */
const DIM = { block: 0.13, caption: 0.22, furniture: 0.14, furnitureAi: 0.4 } as const;
/** How a stop change re-lights the sheet. */
const ACTIVATE = { duration: 0.6, ease: EASE.out, overwrite: 'auto' } as const;
/** The key gives way to the legend at the final stop, and comes back after it has gone. */
const KEY_FADE = { out: { duration: 0.35, ease: EASE.in }, in: { duration: 0.5, ease: EASE.out, delay: 0.15 } } as const;
/** Final-stop legend: rows wipe in, then their mean meters sweep. */
const LEGEND = { rows: { duration: 0.7, stagger: 0.05, delay: 0.25 }, sweep: { delay: 0.45, stagger: 0.05 }, out: 0.3 } as const;
/** A series stop re-plots its block (level counts and fills) on the beat of its panel rows. */
const REPLOT_DURATION = 1.1;
const WIPE_HIDDEN = 'inset(0% 100% 0% 0%)';
const WIPE_SHOWN = 'inset(0% 0% 0% 0%)';
/** Intro speed-up once the pin has started under a still-running intro. */
const INTRO_HURRY = 2.2;
/** The AI strip has no grid columns ("Row *"): only its row lights up on the ruler. */
const AI_ROW = PLACEMENT.ai[0][1];

/**
 * One context per pinned mount, kept out of the caller's matchMedia context (built while that one
 * records). Nested, the outer revert would revert its tweens a second time after their own revert
 * and leave start states (opacity 0) on the static layout; detached, `dispose` reverts them once.
 */
function detachedContext(scope: HTMLElement): gsap.Context {
  let ctx: gsap.Context | null = null;
  const create = () => {
    ctx = gsap.context(() => {}, scope);
  };
  const recording = gsap.context(); // without a function: the context being recorded into, if any
  if (recording) recording.ignore(create);
  else create();
  return ctx!;
}

/** Intro wave delay of a cell: a diagonal sweep from the sheet's top-left corner. */
function cellWave(category: SkillCategory | undefined, slot: number): number {
  if (!category || !PLACEMENT[category]?.[slot]) return 0;
  const { x, y } = cellPosition(category, slot);
  return (x / SHEET.width) * 0.55 + (y / SHEET.height) * 0.35;
}

/**
 * The pinned Skills scene (mounted by `mountPinnedSection`): the camera flies the stops; each
 * displayed stop dims the series it does not frame, lights its rulers, re-targets the viewfinder
 * tag and marks the category bar, whose buttons jump to the series' stops. A series stop also shows
 * the series in the side panel and re-plots its block in step with the panel rows under a scan
 * line; the final stop swaps the key for the legend. The intro (lens focus pull, cells plotting in
 * as a diagonal wave and counting up, rulers, captions and viewfinder fading in) plays once the
 * preloader has revealed the page and the section comes into view.
 *
 * Every tween, including the ones started later from scroll, lives in one `gsap.context`, so
 * `dispose` (a mode switch) reverts them all and leaves no inline style, counted number or decoded
 * text behind: a static or swipe layout never shows a dimmed block.
 */
export function createSkillsScene(root: HTMLElement, controls: PinnedControls, options: { readonly ready: Promise<void> }): PinnedScene {
  const q = (selector: string) => root.querySelector<HTMLElement>(selector);
  const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const camera = createSkillsCamera(root);
  const panel = createSkillsPanel(root);
  const ctx = detachedContext(root);
  const own = (build: () => void) => ctx.ignore(() => ctx.add(build));

  const lens = q('[data-skills-lens]');
  const hint = q('[data-skills-hint]');
  const vf = q('[data-vf]');
  const tag = q('[data-vf-tag]');
  const anchor = q('[data-vf-tag-anchor]');
  const key = q('[data-skills-key]');
  const legend = q('[data-skills-legend]');
  const legendRows = qa('[data-skills-legend] [data-legend-row]');
  const legendMeters = qa('[data-skills-legend] [data-meter]');
  const blocks = qa('[data-block]');
  const captions = qa('[data-caption]');
  const furniture = qa('[data-dimmable]');
  const labels = qa('[data-ruler-label]');
  const rulerMarks = [...labels, ...qa('[data-ruler-tick]')];
  const viewfinder = [...qa('[data-vf-corner]'), ...(anchor ? [anchor] : [])];
  // Sheet cells only: the key's sample and the swipe cards' mini grids carry data-cell too.
  const blockCells = blocks.map((block) =>
    [...block.querySelectorAll<HTMLElement>('[data-cell]')].map((el, slot) => ({
      el,
      level: Number(el.dataset.level),
      z: el.querySelector<HTMLElement>('[data-cell-z]'),
      fill: el.querySelector<HTMLElement>('[data-cell-fill]'),
      wave: cellWave(block.dataset.category as SkillCategory | undefined, slot),
    })),
  );
  const cells = blockCells.flat();
  const cellEls = cells.map((cell) => cell.el);
  const cellsOfSeries = (k: number) => blockCells[blocks.findIndex((block) => Number(block.dataset.series) === k)] ?? [];
  const overview = vf?.dataset.overview ?? '';
  const targets = SKILL_SERIES.map((_, k) => q(`[data-vf-target][data-series="${k}"]`)?.dataset.vfTarget ?? '');

  const barEl = q('[data-skills-bar]');
  const bar = barEl ? bindCategoryBar(barEl, (series) => controls.scrollToStep(series + 1)) : null;

  let active = -1;
  let tagText = overview;
  let alive = true;
  let armed = false;
  let hurried = false;
  let introDone = false;

  const FINAL = STOP_COUNT - 1;
  const seriesOf = (stop: number) => (stop >= 1 && stop <= FINAL - 1 ? stop - 1 : -1);
  const categoryOf = (stop: number) => SKILL_SERIES[seriesOf(stop)]?.category ?? null;
  const captionOpacity = (el: HTMLElement) => {
    const category = categoryOf(active);
    return !category || el.dataset.category === category ? 1 : DIM.caption;
  };
  const furnitureOpacity = () => {
    const category = categoryOf(active);
    return !category ? 1 : category === 'ai' ? DIM.furnitureAi : DIM.furniture;
  };
  // Function values are read when each tween starts, so they follow the stop shown by then.
  // The key is furniture too, but the legend replaces it at the final stop.
  const furnitureTo = (el: HTMLElement) =>
    captions.includes(el) ? captionOpacity(el) : el === key && active === FINAL ? 0 : furnitureOpacity();
  const dimmable = [...captions, ...furniture.filter((el) => el !== key)];
  /**
   * Fades the furniture to the shown stop. The key gets a tween of its own that kills its last one:
   * the swap's fade-in is delayed, and under `overwrite: 'auto'` a pending tween is not killed, so
   * it would land after a quicker stop change and win.
   */
  const dimFurniture = (keyFade: gsap.TweenVars = ACTIVATE) => {
    gsap.to(dimmable, { opacity: (_: number, el: HTMLElement) => furnitureTo(el), ...ACTIVATE });
    // Opacity only, never visibility (F20).
    if (key) gsap.to(key, { opacity: furnitureTo(key), ...keyFade, overwrite: true });
  };

  // ---------- Legend (final stop) ----------
  let legendSweeps: gsap.core.Timeline[] = [];
  function showLegend(): void {
    if (!legend) return;
    gsap.set(legend, { autoAlpha: 1, overwrite: true });
    if (legendRows.length) {
      gsap.fromTo(legendRows, { clipPath: WIPE_HIDDEN }, { clipPath: WIPE_SHOWN, ...LEGEND.rows, ease: EASE.inOut, overwrite: true });
    }
    legendSweeps.forEach((sweep) => sweep.kill());
    legendSweeps = legendMeters.map((meter, i) => sweepMeter(meter, { delay: LEGEND.sweep.delay + i * LEGEND.sweep.stagger }));
  }
  /** Back to the markup's state: the legend hidden by its CSS, rows and meters as rendered. */
  function resetLegend(): void {
    legendSweeps.forEach((sweep) => sweep.kill());
    legendSweeps = [];
    if (!legend) return;
    gsap.killTweensOf(legendRows);
    gsap.set([legend, ...legendRows], { clearProps: 'opacity,visibility,clipPath' });
    legendMeters.forEach(restoreMeter);
  }
  function hideLegend(): void {
    if (legend) gsap.to(legend, { autoAlpha: 0, duration: LEGEND.out, ease: EASE.in, overwrite: true, onComplete: resetLegend });
  }

  // ---------- Series stops: the sheet re-plots in step with the panel ----------
  function replot(k: number, d0: number): void {
    cellsOfSeries(k).forEach(({ z, fill, level }, i) => {
      const delay = rowPlotDelay(d0, i);
      if (z) countTo(z, level, { duration: REPLOT_DURATION, delay });
      // `overwrite: true` also drops an intro plot still waiting for this fill.
      if (fill) gsap.fromTo(fill, { scaleX: 0 }, { scaleX: level / 100, duration: REPLOT_DURATION, delay, ease: EASE.out, overwrite: true });
    });
  }

  /** A plotter scan crosses the viewfinder while the block plots. */
  let scanning: gsap.core.Timeline | null = null;
  function scanAcross(d0: number): void {
    const { scan } = camera;
    scanning?.kill();
    scanning = gsap
      .timeline({ onUpdate: camera.redraw })
      .set(scan, { p: 0, a: 0 }, 0)
      .to(scan, { a: 0.9, duration: 0.15 }, d0 + 0.1)
      .to(scan, { p: 1, duration: 1, ease: EASE.inOut }, d0 + 0.1)
      .to(scan, { a: 0, duration: 0.3 }, d0 + 0.9);
  }

  // ---------- Row hover: the row and its sheet cell light together ----------
  const cellByIndex = new Map(cellEls.map((el) => [el.dataset.cell, el]));
  const hovers = qa('[data-swipe-track] [data-row]').map((row) => {
    const cell = cellByIndex.get(row.dataset.row);
    const light = (on: boolean) => () => {
      row.classList.toggle('is-hot', on);
      cell?.classList.toggle('is-hot', on);
    };
    const hover = { row, on: light(true), off: light(false) };
    row.addEventListener('mouseenter', hover.on);
    row.addEventListener('mouseleave', hover.off);
    return hover;
  });
  const coolAll = () => hovers.forEach(({ off }) => off());

  // ---------- Intro ----------
  let intro!: gsap.core.Timeline;
  own(() => {
    if (lens) gsap.set(lens, { scale: 1.06 });
    gsap.set(cellEls, { opacity: 0, y: 12 });
    gsap.set([...captions, ...furniture, ...rulerMarks, ...viewfinder], { opacity: 0 });

    intro = gsap.timeline({
      paused: true,
      onComplete: () => {
        // The furniture was left to the intro: from here on, stop changes dim it.
        introDone = true;
        own(() => dimFurniture());
      },
    });
    if (lens) intro.to(lens, { scale: 1, duration: 1.8, ease: EASE.out }, 0);
    intro.to(cellEls, { opacity: 1, y: 0, duration: 0.7, ease: EASE.out, stagger: (i: number) => cells[i].wave }, 0.1);
    cells.forEach(({ z, fill, level, wave }) => {
      if (z) intro.add(countTo(z, level, { duration: 0.9 }), 0.1 + wave);
      if (fill) intro.fromTo(fill, { scaleX: 0 }, { scaleX: level / 100, duration: 0.9, ease: EASE.out }, 0.1 + wave);
    });
    intro
      .to(rulerMarks, { opacity: 1, duration: 0.4, stagger: 0.02 }, 0.2)
      .to([...captions, ...furniture], { opacity: (_: number, el: HTMLElement) => furnitureTo(el), duration: 0.6, ease: EASE.out, stagger: 0.04 }, 0.45)
      // The anchor fades, not the tag: replayDecode kills every tween on the element it decodes.
      .to(viewfinder, { opacity: 1, duration: 0.3, stagger: 0.05 }, 0.8)
      .call(() => tag && own(() => replayDecode(tag, tagText, { duration: 0.8 })), undefined, 0.8);
  });

  void options.ready.then(() => {
    if (!alive) return;
    armed = true;
    own(() => {
      // The section root is the pin track.
      ScrollTrigger.create({ trigger: root, start: 'top 78%', once: true, onEnter: () => intro.play() });
    });
  });

  // ---------- Stops ----------
  function lightRulers(stop: number): void {
    const category = categoryOf(stop);
    const range = category ? seriesRange(category) : null;
    const within = (value: string | undefined, from: number, to: number) => value !== undefined && Number(value) >= from && Number(value) <= to;
    labels.forEach((label) => {
      const { col, row } = label.dataset;
      let on = false;
      if (range) on = within(col, range.c0, range.c1) || within(row, range.r0, range.r1);
      else if (category) on = within(row, AI_ROW, AI_ROW);
      label.classList.toggle('is-on', on);
    });
  }

  function activate(stop: number): void {
    const prev = active;
    active = stop;
    const k = seriesOf(stop);
    tagText = k >= 0 ? targets[k] : stop === 0 ? overview : (vf?.dataset.all ?? '');
    coolAll(); // the hovered row's series is leaving the panel
    own(() => {
      gsap.to(blocks, { opacity: (_: number, el: HTMLElement) => (k < 0 || Number(el.dataset.series) === k ? 1 : DIM.block), ...ACTIVATE });
      if (introDone) dimFurniture(stop === FINAL ? KEY_FADE.out : prev === FINAL ? KEY_FADE.in : ACTIVATE);
      if (stop === FINAL) showLegend();
      else if (prev === FINAL) hideLegend();
      if (hint) gsap.to(hint, { opacity: stop === 0 ? 1 : 0, duration: 0.3, ease: EASE.out, overwrite: 'auto' });
      if (tag) replayDecode(tag, tagText, { duration: 0.6 });
      const d0 = panel.show(k);
      if (k >= 0) {
        replot(k, d0);
        scanAcross(d0);
      }
    });
    lightRulers(stop);
    bar?.setActive(k);
  }

  return {
    render(progress, position) {
      const frame = camera.render(position);
      bar?.setProgress(barProgress(frame.position));
      if (frame.stop !== active) activate(frame.stop);
      // Scrolled into the pin before the intro finished: let it catch up.
      if (armed && !hurried && progress > 0 && intro.progress() < 1) {
        hurried = true;
        intro.timeScale(INTRO_HURRY).play();
      }
    },
    measure() {
      // The camera sizes the panel; the panel then fits its series to that size.
      camera.measure();
      own(() => panel.measure());
    },
    dispose() {
      alive = false;
      camera.dispose();
      bar?.dispose();
      hovers.forEach(({ row, on, off }) => {
        row.removeEventListener('mouseenter', on);
        row.removeEventListener('mouseleave', off);
        off();
      });
      ctx.revert();
      intro.kill();
      scanning = null;
      panel.dispose();
      resetLegend();
      // Belt and braces for the tweens started from scroll: no inline style may outlive the mode.
      const singles = [key, legend, lens, hint].filter((node) => node !== null);
      const fills = cells.flatMap(({ fill }) => (fill ? [fill] : []));
      gsap.set([...blocks, ...captions, ...furniture, ...cellEls, ...fills, ...rulerMarks, ...viewfinder, ...singles], {
        clearProps: 'opacity,visibility,transform',
      });
      // Reverting fires the count and decode updates at their start: write the server text back last.
      cells.forEach(({ el, z }) => {
        if (z) z.textContent = el.dataset.level ?? '';
      });
      if (tag) {
        settleDecode(tag);
        tag.textContent = overview;
      }
      labels.forEach((label) => label.classList.remove('is-on'));
      active = -1;
    },
  };
}
