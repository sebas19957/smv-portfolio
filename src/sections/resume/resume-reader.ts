import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes } from '../../shared/lib/inline-style';
import { clamp } from '../../shared/lib/math';
import { countTo, formatPadded } from '../../shared/motion/count-to';
import { ownIn, pruneFinished } from '../../shared/motion/detached-context';
import { listFrame, panOffset, splitReading, type ListMetrics } from './reading-list';

export interface JobReader {
  /** Each list's line tops, track and window, and the stack's content and window; then re-applies the last reading. */
  measure(): void;
  /** Reads the job up to `read` (0–1): the duties first, then the achievements, while the stack pans along. */
  set(read: number): void;
  /** Kills the figure counts and writes back everything `set` changed. Safe before or after the owner reverts `ctx`. */
  readonly dispose: Dispose;
}

/** A figure counts up over this long once its line becomes current, in seconds. */
const FIGURE_COUNT = 1;
const formatCount = formatPadded(2);
const formatFigure = (value: number) => `${Math.round(value)}%`;

interface Figure {
  readonly el: HTMLElement;
  readonly value: number;
  readonly text: string;
}

interface ReadingList {
  readonly items: HTMLElement[];
  /** Each line's figures. */
  readonly figures: Figure[][];
  readonly counter: HTMLElement | null;
  readonly counterText: string;
  readonly track: HTMLElement | null;
  readonly window: HTMLElement | null;
  metrics: ListMetrics;
  /** The current line last written; `null` before the first `set`. */
  current: number | null;
}

function readList(section: HTMLElement | null): ReadingList {
  const qa = (selector: string) => (section ? [...section.querySelectorAll<HTMLElement>(selector)] : []);
  const q = (selector: string) => section?.querySelector<HTMLElement>(selector) ?? null;
  const items = qa('[data-list-track] > [data-list-item]');
  const counter = q('[data-list-current]');
  return {
    items,
    figures: items.map((item) =>
      [...item.querySelectorAll<HTMLElement>('[data-figure]')].map((el) => ({ el, value: Number(el.dataset.figure), text: el.textContent ?? '' })),
    ),
    counter,
    counterText: counter?.textContent ?? '',
    track: q('[data-list-track]'),
    window: q('[data-list-window]'),
    metrics: { tops: [], track: 0, window: 0 },
    current: null,
  };
}

/**
 * One job panel's reading (markup in `ReadingList.astro` and `ResumeJobPanel.astro`): each list runs
 * through its masked window (`listFrame`), marks its current line and the ones read (`data-state`) and
 * counts them, and the stack of chips pans through its own window (`panOffset`). An achievement that
 * becomes the current line counts its figures up, except on the first `set` (a reader opened mid-job
 * shows them as they are). Counts are recorded in `ctx` (the scene's detached context) through `ownIn`.
 */
export function createJobReader(panel: HTMLElement, ctx: gsap.Context): JobReader {
  const own = ownIn(ctx);
  const duties = readList(panel.querySelector<HTMLElement>('[data-list="duties"]'));
  const achievements = readList(panel.querySelector<HTMLElement>('[data-list="achievements"]'));
  const lists = [duties, achievements];
  const chipTrack = panel.querySelector<HTMLElement>('[data-chip-track]');
  const chipWindow = panel.querySelector<HTMLElement>('[data-chip-window]');
  const tracks = [duties.track, achievements.track, chipTrack].filter((el) => el !== null);
  const restoreStyles = keepStyleAttributes(tracks);
  const counts = new Map<HTMLElement, gsap.core.Tween>();

  let chips = { content: 0, window: 0 };
  let last: number | null = null;
  /** The transform last written on each track: a frame touches the DOM only where it changed. */
  let written = new Map<HTMLElement, string>();

  const translate = (el: HTMLElement, offset: number) => {
    const value = `translate3d(0px, ${-offset}px, 0px)`;
    if (written.get(el) === value) return;
    written.set(el, value);
    el.style.transform = value;
  };

  function countFigures(figures: readonly Figure[]): void {
    if (!figures.length) return;
    // A long session counts often: forget the finished counts first (dispose writes the figures back).
    pruneFinished(ctx);
    own(() => {
      figures.forEach(({ el, value }) => counts.set(el, countTo(el, value, { duration: FIGURE_COUNT, format: formatFigure })));
    });
  }

  function read(list: ReadingList, u: number): void {
    const n = list.items.length;
    const { current, offset } = listFrame(u, list.metrics);
    if (list.track) translate(list.track, offset);
    if (current === list.current) return;
    list.items.forEach((item, i) => {
      if (i === current) item.dataset.state = 'current';
      else if (i < current) item.dataset.state = 'past';
      else item.removeAttribute('data-state');
    });
    if (list.counter) list.counter.textContent = formatCount(clamp(current + 1, 0, n));
    const first = list.current === null;
    list.current = current;
    if (!first && current >= 0 && current < n) countFigures(list.figures[current]!);
  }

  function set(value: number): void {
    last = value;
    const { duties: u, achievements: v } = splitReading(value, duties.items.length, achievements.items.length);
    read(duties, u);
    read(achievements, v);
    if (chipTrack) translate(chipTrack, panOffset(value, chips.content, chips.window));
  }

  return {
    measure() {
      for (const list of lists) {
        list.metrics = {
          tops: list.items.map((item) => item.offsetTop),
          track: list.track?.offsetHeight ?? 0,
          window: list.window?.clientHeight ?? 0,
        };
      }
      chips = { content: chipTrack?.offsetHeight ?? 0, window: chipWindow?.clientHeight ?? 0 };
      if (last !== null) set(last);
    },
    set,
    dispose() {
      counts.forEach((tween) => tween.kill());
      counts.clear();
      // Killed counts would still be rendered at their start by a later revert of ctx: forget them.
      pruneFinished(ctx);
      for (const list of lists) {
        list.items.forEach((item) => item.removeAttribute('data-state'));
        if (list.counter) list.counter.textContent = list.counterText;
        list.figures.flat().forEach(({ el, text }) => {
          el.textContent = text;
        });
        list.current = null;
      }
      restoreStyles();
      written = new Map();
      last = null;
    },
  };
}
