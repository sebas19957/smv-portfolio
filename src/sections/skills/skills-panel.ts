import { replayDecode, settleDecode } from '../../features/text-motion/text-motion';
import type { Dispose } from '../../shared/lib/dispose';
import { countTo, formatPadded } from '../../shared/motion/count-to';
import gsap, { EASE } from '../../shared/motion/gsap';
import { restoreMeter, sweepMeter } from './level-meter';
import { panelFit, SPECTRUM_HEIGHT } from './stage-geometry';

export interface SkillsPanel {
  /** Fits every series to the panel height (row height, spectrum, title box) and re-applies the open clip. */
  measure(): void;
  /** Shows series `series` (−1 closes); returns d0, the delay its row animations start at. */
  show(series: number): number;
  readonly dispose: Dispose;
}

/** A series' inset from the panel's top, the room kept under it, and the gap above its rows and its spectrum. */
const INSET = { top: 20, bottom: 18 } as const;
const GAP = 18;
/** Panel wipes (clip-path), each with the delay its incoming rows start at. */
const WIPE = { open: { duration: 0.85, d0: 0.32 }, change: { duration: 0.7, d0: 0.14 }, close: { duration: 0.6 } } as const;
/** Rows wipe in one after another; each meter (and its sheet cell) plots a little into its row. */
const ROW = { duration: 0.62, stagger: 0.034, plotLead: 0.18 } as const;
const ROW_HIDDEN = 'inset(0% 100% 0% 0%)';
const ROW_SHOWN = 'inset(0% 0% 0% 0%)';
/** Header decodes: element and duration. */
const DECODES = [
  ['[data-series-index]', 0.5],
  ['[data-series-range]', 0.5],
  ['[data-series-title]', 0.75],
  ['[data-spectrum-label]', 0.6],
] as const;
/** Header counts: digits and duration. */
const COUNTS = { count: [2, 0.6], mean: [3, 1], peak: [3, 1] } as const satisfies Record<string, readonly [number, number]>;

/** Start of row `i`'s meter sweep when its rows start at `d0`: the sheet re-plots its cell on the same beat. */
export function rowPlotDelay(d0: number, i: number): number {
  return d0 + ROW.plotLead + i * ROW.stagger;
}

/** Panel clip with `bottom` px cut off the content's foot; `left` 100% is closed (wiped to the right edge). */
const clip = (bottom: number, left: 0 | 100) => `inset(0% 0% ${bottom}px ${left}%)`;

/** Drops the `style=""` browsers keep once the last inline property is gone. */
function dropEmptyStyle(el: HTMLElement): void {
  if (!el.style.length) el.removeAttribute('style');
}

interface Stat {
  readonly el: HTMLElement;
  readonly text: string;
  readonly value: number;
  readonly format: (value: number) => string;
  readonly duration: number;
}

/** What the panel measures, animates and restores in one series (`SkillSeries.astro`). */
function readSeries(el: HTMLElement) {
  const q = (selector: string) => el.querySelector<HTMLElement>(selector);
  const qa = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
  const stats: Stat[] = qa('[data-stat]').map((stat) => {
    const [digits, duration] = COUNTS[stat.dataset.stat as keyof typeof COUNTS] ?? COUNTS.count;
    const text = stat.textContent ?? '';
    return { el: stat, text, value: Number(text) || 0, format: formatPadded(digits), duration };
  });
  const rows = qa('[data-row]');
  return {
    el,
    header: q('header'),
    title: q('[data-series-title]'),
    decodes: DECODES.flatMap(([selector, duration]) => {
      const target = q(selector);
      return target ? [{ el: target, duration }] : [];
    }),
    stats,
    rows,
    meters: rows.flatMap((row) => row.querySelector<HTMLElement>('[data-meter]') ?? []),
    spectrum: q('[data-spectrum]'),
    lines: qa('[data-spectrum-line]'),
  };
}

type Series = ReturnType<typeof readSeries>;

/**
 * The pinned side panel (markup in `SkillsSection.astro` and `SkillSeries.astro`): one series at a
 * time, the readable content of the stop. It wipes open from the right, follows each series' height
 * by its clip, and replays the series' header (decoded labels, counted stats), rows (wiped in, meters
 * swept) and spectrum. Inactive series are hidden by opacity only, so they stay in the
 * accessibility tree; the panel is never a live region.
 *
 * Call `show` and `measure` inside the owner's `gsap.context` (it records every tween); `dispose`
 * after reverting that context: it settles the text and clears what the panel wrote inline.
 */
export function createSkillsPanel(root: HTMLElement): SkillsPanel {
  const panel = root.querySelector<HTMLElement>('[data-skills-panel]');
  const series: Series[] = panel ? [...panel.querySelectorAll<HTMLElement>('[data-swipe-track] > [data-series]')].map(readSeries) : [];
  /** Px clipped off each series' foot: the panel ends where its content does. */
  const bottoms = series.map(() => 0);
  const sweeps = new Map<Series, gsap.core.Timeline[]>();
  let current = -1;
  let wipe: gsap.core.Tween | null = null;

  const wipeTo = (to: string, duration: number, from?: string) => {
    if (!panel) return;
    const vars = { clipPath: to, duration, ease: EASE.inOut, overwrite: true };
    wipe = from ? gsap.fromTo(panel, { clipPath: from }, vars) : gsap.to(panel, vars);
  };

  function hide(outgoing: Series): void {
    outgoing.el.removeAttribute('data-active');
    gsap.to(outgoing.el, { opacity: 0, y: -10, duration: 0.26, ease: EASE.in, overwrite: true });
  }

  function reveal(incoming: Series, d0: number): void {
    incoming.el.setAttribute('data-active', '');
    gsap.set(incoming.el, { opacity: 1, y: 0, overwrite: true });
    incoming.decodes.forEach(({ el, duration }) => replayDecode(el, undefined, { duration }));
    incoming.stats.forEach(({ el, value, format, duration }) => countTo(el, value, { format, duration }));
    if (incoming.rows.length) {
      gsap.fromTo(
        incoming.rows,
        { clipPath: ROW_HIDDEN },
        { clipPath: ROW_SHOWN, duration: ROW.duration, ease: EASE.inOut, stagger: ROW.stagger, delay: d0, overwrite: true },
      );
    }
    // A series shown again before its last sweep ran must not sweep twice.
    sweeps.get(incoming)?.forEach((sweep) => sweep.kill());
    sweeps.set(
      incoming,
      incoming.meters.map((meter, i) => sweepMeter(meter, { delay: rowPlotDelay(d0, i) })),
    );
    // Not while dropped for room: GSAP would re-parent an unrendered element to read its transform.
    if (incoming.lines.length && incoming.spectrum?.style.display !== 'none') {
      gsap.fromTo(incoming.lines, { scaleY: 0 }, { scaleY: 1, duration: 0.8, ease: EASE.out, stagger: 0.05, delay: d0 + 0.3, overwrite: true });
    }
  }

  return {
    measure() {
      if (!panel) return;
      const height = panel.clientHeight;
      // Measure settled header text: a title mid-decode has the scramble's width, and a decode that has
      // not rendered yet (`show` in this same tick, e.g. a refresh at a restored mid-pin scroll) has
      // emptied its title and index line. `isTweening` misses the latter: that tween is not active yet.
      series.forEach(({ decodes, title }) => {
        decodes.forEach(({ el }) => {
          if (gsap.getTweensOf(el).length) settleDecode(el);
        });
        title?.style.removeProperty('min-height');
      });
      const heads = series.map(({ header, title }) => ({ header: (header?.offsetHeight ?? 0) + GAP, title: title?.offsetHeight ?? 0 }));
      series.forEach((s, k) => {
        const { header, title } = heads[k];
        const fit = panelFit(height - INSET.top - INSET.bottom, header, s.rows.length);
        s.el.style.setProperty('--row-h', `${fit.rowHeight}px`);
        if (s.spectrum) s.spectrum.style.display = fit.spectrum ? '' : 'none';
        // Fixed while the title decodes: a scramble's proportional glyphs must not reflow the rows.
        if (s.title) s.title.style.minHeight = `${title}px`;
        const content = INSET.top + header + s.rows.length * fit.rowHeight + (fit.spectrum ? SPECTRUM_HEIGHT + GAP : 0);
        bottoms[k] = Math.max(0, height - content);
      });
      if (current >= 0) gsap.set(panel, { clipPath: clip(bottoms[current], 0), overwrite: true });
    },

    show(k) {
      const outgoing = series[current];
      const incoming = series[k];
      if (!panel || k === current || (k >= 0 && !incoming)) return 0;
      if (outgoing) hide(outgoing);
      if (!incoming) {
        wipeTo(clip(bottoms[current], 100), WIPE.close.duration);
        current = -1;
        return 0;
      }
      const opening = current < 0;
      current = k;
      if (opening) {
        // Re-opened while still closing: carry on from where the wipe is.
        wipeTo(clip(bottoms[k], 0), WIPE.open.duration, wipe?.isActive() ? undefined : clip(bottoms[k], 100));
      } else {
        wipeTo(clip(bottoms[k], 0), WIPE.change.duration);
      }
      const d0 = opening ? WIPE.open.d0 : WIPE.change.d0;
      reveal(incoming, d0);
      return d0;
    },

    dispose() {
      sweeps.forEach((list) => list.forEach((sweep) => sweep.kill()));
      sweeps.clear();
      wipe = null;
      current = -1;
      series.forEach((s) => {
        // Reverting fires the counts and decodes at their start: write the server text back.
        s.decodes.forEach(({ el }) => settleDecode(el));
        s.stats.forEach(({ el, text }) => {
          el.textContent = text;
        });
        s.meters.forEach(restoreMeter);
        gsap.set([s.el, ...s.rows, ...s.lines], { clearProps: 'clipPath,opacity,transform' });
        s.el.style.removeProperty('--row-h');
        s.title?.style.removeProperty('min-height');
        s.spectrum?.style.removeProperty('display');
        s.el.removeAttribute('data-active');
        [s.el, ...s.rows, ...s.lines, ...(s.title ? [s.title] : []), ...(s.spectrum ? [s.spectrum] : [])].forEach(dropEmptyStyle);
      });
      if (panel) {
        gsap.set(panel, { clearProps: 'clipPath' });
        dropEmptyStyle(panel);
      }
    },
  };
}
