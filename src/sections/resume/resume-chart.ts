import { replayDecode, settleDecode } from '../../features/text-motion/text-motion';
import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes, removeInline } from '../../shared/lib/inline-style';
import { round2 } from '../../shared/lib/math';
import { clamp01 } from '../../shared/lib/motion';
import { ownIn, pruneFinished } from '../../shared/motion/detached-context';
import gsap, { EASE } from '../../shared/motion/gsap';
import { formatYearMonth } from './resume-dates';
import {
  crosshair,
  LABEL_GAP,
  LABEL_REST,
  laneOf,
  placeLabel,
  spanView,
  tagMonth,
  type LabelFrame,
  type LabelPlacement,
  type LaneCenters,
  type PlayheadFrame,
  type SpanLane,
} from './resume-steps';
import { axisX, type ResumeTimeline } from './resume-timeline';

/** The tag reads the NOW text this close to the NOW edge, in months. */
const NOW_SNAP = 0.02;
/** The NOW ruler label hides under the tag: hidden up to 46px from the edge, fully shown 26px later. */
const NOW_LABEL_FADE = { from: 46, over: 26 } as const;
/** The crosshair follows its lane a little behind the playhead. */
const CROSS_FOLLOW = { duration: 0.55, ease: EASE.out } as const;
/** Seconds a label fades in over where it lands when it jumps (it stops riding ahead of the playhead). */
const LABEL_LAND = 0.15;
/** A dimension line: the last one fades out while the new one draws in, extension lines first. */
const DIMENSION = {
  out: 0.22,
  ext: { at: 0, duration: 0.45, stagger: 0.06 },
  line: { at: 0.12, duration: 0.75 },
  arrows: { at: 0.72, duration: 0.35 },
  label: { duration: 0.6, delay: 0.3 },
} as const;

export interface DimensionTarget {
  readonly lane: SpanLane;
  readonly index: number;
}

export interface ResumeChart {
  /** Axis width, span boxes, label widths and lane centres; then re-renders the last frame. */
  measure(): void;
  /** Playhead, tag, NOW label, year, crosshair, spans and labels. Writes only what changed. */
  render(frame: PlayheadFrame): void;
  /** Draws the dimension line over one span (the others fade out); `null` shows none. */
  showDimension(target: DimensionTarget | null): void;
  /**
   * Clears what `render` wrote directly and what the chart's tweens wrote, and writes the server texts
   * back. Call it after the owner reverted `ctx`: reverting fires the decodes at their start, so the
   * texts are written last.
   */
  readonly dispose: Dispose;
}

interface ChartSpan {
  readonly el: HTMLElement;
  readonly lane: SpanLane;
  readonly index: number;
  readonly row: number;
  /** 0–1 from NOW. */
  readonly left: number;
  /** Where the free lane to the right of the span ends, 0–1: the next span's left on its row, or the axis end. */
  readonly freeTo: number;
  readonly fill: HTMLElement | null;
  readonly label: HTMLElement | null;
  labelWidth: number;
  labelHalf: number;
  placement: LabelPlacement;
  /** The label is hidden: riding on, it would run onto the next span. */
  hidden: boolean;
}

interface ChartDimension extends DimensionTarget {
  readonly el: HTMLElement;
  readonly ext: HTMLElement[];
  readonly line: HTMLElement[];
  readonly arrows: HTMLElement[];
  readonly label: HTMLElement | null;
}

/**
 * The pinned dimension-line chart (markup in `ResumeChart.astro`). `render` draws a playhead frame
 * straight into the DOM: the playhead and its `YYYY·MM` tag, the NOW label hiding under it, the year
 * it is in, the crosshair gliding to its lane (a `quickTo`), each span's state and fill, and the
 * labels in the crosshair's way stepping aside. `showDimension` draws one span's dimension line.
 * Every tween is recorded in `ctx` (the scene's detached context), through `ownIn`.
 */
export function createResumeChart(root: HTMLElement, ctx: gsap.Context, timeline: ResumeTimeline): ResumeChart {
  const own = ownIn(ctx);
  const q = (selector: string) => root.querySelector<HTMLElement>(selector);
  const qa = (selector: string, scope: ParentNode = root) => [...scope.querySelectorAll<HTMLElement>(selector)];

  const axis = q('[data-chart-axis]');
  const playhead = q('[data-playhead]');
  const tag = q('[data-playhead] [data-playhead-tag]');
  const cross = q('[data-playhead] [data-playhead-cross]');
  const nowLabel = q('[data-ruler] > [data-now-label]');
  const years = qa('[data-ruler] [data-year-label]');
  const nowText = root.dataset.nowText ?? tag?.textContent ?? '';

  const spans: ChartSpan[] = qa('[data-resume-lanes] [data-span]').flatMap((el) => {
    const lane = laneOf(el);
    const index = Number(el.dataset.index);
    const span = timeline[lane][index];
    if (!span) return [];
    const after = timeline[lane].filter((other) => other.row === span.row && other.left > span.left).map((other) => other.left);
    const fill = el.querySelector<HTMLElement>('[data-span-fill]');
    const label = el.querySelector<HTMLElement>('[data-span-label]');
    const freeTo = Math.min(1, ...after);
    return [{ el, lane, index, row: span.row, left: span.left, freeTo, fill, label, labelWidth: 0, labelHalf: 0, placement: LABEL_REST, hidden: false }];
  });
  const labels = spans.flatMap(({ label }) => (label ? [label] : []));

  const dims: ChartDimension[] = qa('[data-dims] > [data-dim]').map((el) => ({
    el,
    lane: laneOf(el),
    index: Number(el.dataset.index),
    ext: qa('[data-dim-ext]', el),
    line: qa('[data-dim-line]', el),
    arrows: qa('[data-dim-arrow]', el),
    label: el.querySelector<HTMLElement>('[data-dim-label]'),
  }));
  const dimParts = dims.flatMap(({ el, ext, line, arrows }) => [el, ...ext, ...line, ...arrows]);
  const dimTexts = new Map(dims.flatMap(({ label }) => (label ? [[label, label.textContent ?? ''] as const] : [])));
  const dimOf = (target: DimensionTarget | null) => (target ? (dims.find((d) => d.lane === target.lane && d.index === target.index) ?? null) : null);
  const fills = spans.flatMap(({ fill }) => (fill ? [fill] : []));
  // Every element the chart styles, with the style attribute the server gave it (dims keep their placement).
  const restoreStyles = keepStyleAttributes([playhead, nowLabel, cross, ...fills, ...labels, ...dimParts].filter((el) => el !== null));

  let width = 0;
  let centers: LaneCenters = { work: 0, education: [0, 0] };
  let last: PlayheadFrame | null = null;
  /** The playhead's x on the axis, px; `null` until a frame is drawn. */
  let head: number | null = null;
  /** The head the labels were last placed for. */
  let placedHead: number | null = null;
  let shown: DimensionTarget | null = null;

  let crossY: gsap.QuickToFunc | null = null;
  own(() => {
    // The labels follow the crosshair where it is, frame by frame, not where it is heading.
    if (cross) crossY = gsap.quickTo(cross, 'y', { ...CROSS_FOLLOW, onUpdate: () => placeLabels() });
  });

  // ---------- Writes: a frame touches the DOM only where a value changed ----------
  let written = new WeakMap<Element, Map<string, string | null>>();
  const changes = (el: Element, key: string, value: string | null): boolean => {
    let memo = written.get(el);
    if (!memo) written.set(el, (memo = new Map()));
    if (memo.has(key) && memo.get(key) === value) return false;
    memo.set(key, value);
    return true;
  };
  const setStyle = (el: HTMLElement, prop: string, value: string | null) => {
    if (!changes(el, prop, value)) return;
    if (value === null) removeInline(el, prop);
    else el.style.setProperty(prop, value);
  };
  const setAttr = (el: HTMLElement, name: string, value: string | null) => {
    if (!changes(el, `@${name}`, value)) return;
    if (value === null) el.removeAttribute(name);
    else el.setAttribute(name, value);
  };
  const setText = (el: HTMLElement, value: string) => {
    if (changes(el, '#text', value)) el.textContent = value;
  };
  const lightYear = (year: string) => {
    if (changes(root, 'year', year)) years.forEach((label) => toggleClass(label, 'is-on', label.dataset.year === year));
  };

  function measure(): void {
    width = axis?.clientWidth ?? 0;
    spans.forEach((span) => {
      span.labelWidth = span.label?.offsetWidth ?? 0;
      span.labelHalf = (span.label?.offsetHeight ?? 0) / 2;
    });
    const centre = (span: ChartSpan | undefined) => (span ? span.el.offsetTop + span.el.offsetHeight / 2 : null);
    const work = centre(spans.find((span) => span.lane === 'work')) ?? 0;
    const row = (r: number) => centre(spans.find((span) => span.lane === 'education' && span.row === r));
    const row0 = row(0) ?? work;
    centers = { work, education: [row0, row(1) ?? row0] };
    if (last) render(last);
  }

  /**
   * Records a label fade. These flip on every ride within one job, with no dimension change to prune
   * the context: forget the finished ones first, so a long scrub does not grow it.
   */
  function ownLabel(build: () => void): void {
    pruneFinished(ctx);
    own(build);
  }

  /**
   * Writes each label where `placeLabel` puts it, for the playhead and where the crosshair is now (it
   * glides between rows in 0.55s). A label that hides goes at once (the crosshair is about to reach
   * it); one that shows again, or jumps back behind the playhead, fades in where it lands (0.15s).
   * Runs on every frame and on every step of the crosshair's glide.
   */
  function placeLabels(): void {
    if (head === null) return;
    const frame: LabelFrame = {
      head,
      cross: centers.work + (cross ? Number(gsap.getProperty(cross, 'y')) : 0),
      moved: placedHead === null ? null : Math.abs(head - placedHead),
    };
    for (const span of spans) {
      const { label } = span;
      if (!label) continue;
      const slot = {
        x0: span.left * width,
        freeTo: span.freeTo * width,
        width: span.labelWidth,
        half: span.labelHalf,
        row: span.lane === 'work' ? centers.work : (centers.education[span.row] ?? centers.work),
      };
      const { placement, hidden, jumped } = placeLabel(slot, frame, span.placement);
      span.placement = placement;
      setStyle(label, 'transform', placement.x === LABEL_GAP.pad ? null : `translateX(${round2(placement.x - LABEL_GAP.pad)}px)`);
      setAttr(label, 'data-on-fill', placement.onFill ? '' : null);
      if (hidden !== span.hidden) {
        span.hidden = hidden;
        ownLabel(() => (hidden ? gsap.set(label, { opacity: 0, overwrite: true }) : fadeIn(label)));
      } else if (jumped && !hidden) {
        ownLabel(() => fadeIn(label));
      }
    }
    placedHead = head;
  }

  function render(frame: PlayheadFrame): void {
    last = frame;
    const x = axisX(timeline, frame.date) * width;
    head = x;
    const month = tagMonth(frame.date, timeline);
    if (playhead) setStyle(playhead, 'transform', `translate3d(${x.toFixed(2)}px, 0px, 0px)`);
    if (tag) setText(tag, frame.date >= timeline.now + 1 - NOW_SNAP ? nowText : formatYearMonth(month));
    if (nowLabel) setStyle(nowLabel, 'opacity', String(round2(clamp01((x - NOW_LABEL_FADE.from) / NOW_LABEL_FADE.over))));
    lightYear(String(Math.floor(month / 12)));

    const { y } = crosshair(frame, timeline, centers);
    if (cross && changes(cross, 'y', String(y))) crossY?.(y);
    for (const span of spans) {
      const view = spanView(span.lane, span.index, timeline, frame);
      setAttr(span.el, 'data-state', view.state === 'idle' ? null : view.state);
      if (span.fill) setStyle(span.fill, 'transform', `scaleX(${view.fill.toFixed(4)})`);
    }
    placeLabels();
  }

  function showDimension(target: DimensionTarget | null): void {
    if (target?.lane === shown?.lane && target?.index === shown?.index) return;
    // Each change records a dozen tweens: forget the finished ones first (dispose clears what they wrote).
    pruneFinished(ctx);
    const prev = dimOf(shown);
    const next = dimOf(target);
    shown = target;
    own(() => {
      // `overwrite: true` throughout: the last change wins over a fade still running (A, B, A in a row).
      if (prev) gsap.to(prev.el, { opacity: 0, duration: DIMENSION.out, ease: 'none', overwrite: true });
      if (!next) return;
      const tl = gsap.timeline().set(next.el, { opacity: 1, overwrite: true }, 0);
      const { ext, line, arrows } = DIMENSION;
      if (next.ext.length) {
        tl.fromTo(next.ext, { scaleY: 0 }, { scaleY: 1, duration: ext.duration, ease: EASE.out, stagger: ext.stagger, overwrite: true }, ext.at);
      }
      if (next.line.length) tl.fromTo(next.line, { scaleX: 0 }, { scaleX: 1, duration: line.duration, ease: EASE.inOut, overwrite: true }, line.at);
      if (next.arrows.length) {
        tl.fromTo(next.arrows, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: arrows.duration, ease: EASE.out, overwrite: true }, arrows.at);
      }
      if (next.label) replayDecode(next.label, undefined, DIMENSION.label);
    });
  }

  return {
    measure,
    render,
    showDimension,
    dispose() {
      // The crosshair's quickTo restarts outside ctx once pruned: stop it, and every tween the chart owns.
      crossY?.tween.kill();
      gsap.killTweensOf([...dimParts, ...labels]);
      const parts = cross ? [...dimParts, cross] : dimParts;
      gsap.set([...parts, ...labels], { clearProps: 'opacity' });
      // clearProps also makes GSAP forget the transforms it parsed, for the next mount's tweens. Only
      // where one is still inline: clearing a transform makes GSAP re-parse it, which moves the element
      // under <html> and back when the chart is display:none (swipe). A transform reverted with ctx is
      // gone already, and GSAP re-parses it on its next tween.
      const transformed = parts.filter((el) => el.style.transform !== '');
      if (transformed.length) gsap.set(transformed, { clearProps: 'transform' });
      restoreStyles();
      spans.forEach((span) => {
        span.el.removeAttribute('data-state');
        span.label?.removeAttribute('data-on-fill');
        span.placement = LABEL_REST;
        span.hidden = false;
      });
      years.forEach((label) => toggleClass(label, 'is-on', false));
      dimTexts.forEach((text, label) => {
        settleDecode(label);
        label.textContent = text;
      });
      if (tag) tag.textContent = nowText;
      written = new WeakMap();
      last = null;
      head = null;
      placedHead = null;
      shown = null;
    },
  };
}

function fadeIn(label: HTMLElement): void {
  gsap.fromTo(label, { opacity: 0 }, { opacity: 1, duration: LABEL_LAND, ease: 'none', overwrite: true });
}

/** `classList.toggle` that drops the empty `class=""` it would leave behind. */
function toggleClass(el: HTMLElement, name: string, on: boolean): void {
  el.classList.toggle(name, on);
  if (!el.classList.length) el.removeAttribute('class');
}
