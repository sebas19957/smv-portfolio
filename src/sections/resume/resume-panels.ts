import { replayDecode, settleDecode } from '../../features/text-motion/text-motion';
import type { DurationCopy } from '../../i18n/types';
import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes, removeInline } from '../../shared/lib/inline-style';
import { countTo } from '../../shared/motion/count-to';
import { ownIn, pruneFinished } from '../../shared/motion/detached-context';
import gsap, { EASE, SplitText } from '../../shared/motion/gsap';
import { formatDuration } from './resume-dates';
import { decodeDuration, WIPE } from './resume-motion-values';
import { createJobReader, type JobReader } from './resume-reader';
import type { PlayheadFrame } from './resume-steps';

export interface ResumePanels {
  /** Fixes the job heads to the tallest one (`--resume-head-h` on the panels list), then measures every reader. */
  measure(): void;
  /** Swaps to panel `step` (its pin step); −1 hides them all. */
  show(step: number): void;
  /** Reads the frame's job through its lists, or lights the education cards. */
  read(frame: PlayheadFrame): void;
  /** Kills and forgets every tween the panels own and writes back the server markup. Safe before or after the owner reverts `ctx`. */
  readonly dispose: Dispose;
}

/**
 * Line splits of the role and description. Spans, as in `text-motion.ts`: valid inside the heading
 * and paragraph (`text-motion.css` gives `.tm-line` and its mask their boxes).
 */
const SPLIT = { type: 'lines', mask: 'lines', linesClass: 'tm-line', aria: 'none', autoSplit: true, tag: 'span' } as const;
/** Lines rise out of (and into) their masks by this much, in % of their height. */
const LINE_SHIFT = 115;
/** The badge wipes in from the left and away to the right; the cards wipe up in and up away. Both end shown at `WIPE.shown`. */
const BADGE = { hidden: WIPE.hidden, gone: 'inset(0% 0% 0% 100%)' } as const;
const CARD = { hidden: 'inset(100% 0% 0% 0%)', gone: 'inset(0% 0% 100% 0%)' } as const;

/** The outgoing panel, in seconds from the swap. */
const EXIT = {
  role: { duration: 0.42, stagger: 0.03 },
  desc: { at: 0.02, duration: 0.38, stagger: 0.02 },
  badge: { duration: 0.32 },
  fades: { duration: 0.2 },
  texts: { y: 20, duration: 0.34, stagger: 0.01 },
  chips: { duration: 0.2, stagger: 0.004 },
  cards: { duration: 0.45, stagger: 0.04 },
  /** Ending a chapter (to or from education, or to none) fades the whole panel out first. */
  chapter: { at: 0.12, duration: 0.3 },
  /** Otherwise the panel is dropped once its parts are out. */
  drop: 0.5,
} as const;

/** The incoming panel, in seconds from its start (0, or `after` behind an outgoing panel). */
const ENTER = {
  after: 0.16,
  chapter: { duration: 0.35 },
  badge: { at: 0.02, duration: 0.55 },
  role: { duration: 1, stagger: 0.09 },
  desc: { at: 0.12, duration: 0.95, stagger: 0.07 },
  fades: { at: 0.04, duration: 0.45, stagger: 0.06 },
  decodes: { at: 0.08, stagger: 0.05 },
  texts: { at: 0.14, y: 30, duration: 0.85, stagger: 0.035 },
  chips: { at: 0.26, scale: 1.5, duration: 0.38, stagger: 0.022 },
  months: { at: 0.3, duration: 1.1 },
  cards: { at: 0.12, duration: 1, stagger: 0.1 },
} as const;

interface Panel {
  readonly el: HTMLElement;
  readonly education: boolean;
  readonly head: HTMLElement | null;
  readonly badge: HTMLElement | null;
  readonly role: SplitText | null;
  readonly desc: SplitText | null;
  /** Wrappers of the decode targets: these fade, the targets decode. */
  readonly fades: HTMLElement[];
  readonly decodes: HTMLElement[];
  readonly months: { readonly el: HTMLElement; readonly value: number } | null;
  readonly texts: HTMLElement[];
  readonly chips: HTMLElement[];
  readonly cards: HTMLElement[];
  readonly reader: JobReader | null;
}

/**
 * The pinned panels (markup in `ResumeJobPanel.astro`, `ResumeEducationPanel.astro` and
 * `ResumePanelHead.astro`): one panel at a time, the readable content of the step. A swap plays the
 * outgoing panel out in the scroll direction (role and description lines rise out of their masks,
 * fades, list lines and chips drop, the badge and the education cards wipe away) and the incoming one
 * in (lines rise in, head texts decode, the span counts up as a duration, chips stamp in, cards wipe
 * in). A chapter change (to or from education) also fades the whole panel. Each job's reader marks and
 * moves its lists; the education cards light up in turn. Inactive panels are hidden by opacity only
 * (`data-active`, pinned CSS), so they stay in the accessibility tree; nothing is a live region.
 *
 * Every split and tween is recorded in `ctx` (the scene's detached context) through `ownIn`.
 */
export function createResumePanels(root: HTMLElement, ctx: gsap.Context, labels: DurationCopy): ResumePanels {
  const own = ownIn(ctx);
  const list = root.querySelector<HTMLElement>('[data-swipe-track]');
  const elements = list
    ? [...list.querySelectorAll<HTMLElement>(':scope > [data-resume-panel]')].sort((a, b) => Number(a.dataset.resumePanel) - Number(b.dataset.resumePanel))
    : [];
  const qa = (scope: ParentNode, selector: string) => [...scope.querySelectorAll<HTMLElement>(selector)];
  const textOf = (el: HTMLElement) => el.textContent ?? '';

  // Recorded before anything is written: the panels get back the style attributes the server gave them.
  const parts = (el: HTMLElement) => [
    el,
    ...qa(el, '[data-panel-badge], [data-panel-fade], [data-list-text], [data-edu-card]'),
    ...qa(el, '[data-chip-track] > *'),
  ];
  const restoreStyles = keepStyleAttributes([...(list ? [list] : []), ...elements.flatMap(parts)]);

  const splits: SplitText[] = [];
  const split = (el: HTMLElement | null) => {
    if (!el) return null;
    let made!: SplitText;
    own(() => {
      made = SplitText.create(el, SPLIT);
    });
    splits.push(made);
    return made;
  };

  const panels: Panel[] = elements.map((el) => {
    const months = el.querySelector<HTMLElement>('[data-panel-months]');
    const education = el.querySelector('[data-edu-card]') !== null;
    return {
      el,
      education,
      head: el.querySelector<HTMLElement>('[data-panel-head]'),
      badge: el.querySelector<HTMLElement>('[data-panel-badge]'),
      role: split(el.querySelector<HTMLElement>('[data-panel-role]')),
      desc: split(el.querySelector<HTMLElement>('[data-panel-desc]')),
      fades: qa(el, '[data-panel-fade]'),
      decodes: qa(el, '[data-panel-decode]'),
      months: months ? { el: months, value: Number(months.dataset.panelMonths) || 0 } : null,
      texts: qa(el, '[data-list-text]'),
      chips: qa(el, '[data-chip-track] > *'),
      cards: qa(el, '[data-edu-card]').sort((a, b) => Number(a.dataset.eduCard) - Number(b.dataset.eduCard)),
      reader: education ? null : createJobReader(el, ctx),
    };
  });
  const jobs = panels.filter((panel) => !panel.education);
  const cards = panels.flatMap((panel) => panel.cards);
  // The server texts: decodes and counts write their own.
  const texts = new Map(panels.flatMap((panel) => [...panel.decodes, ...(panel.months ? [panel.months.el] : [])]).map((el) => [el, textOf(el)]));
  /** The running span count of each panel (`countTo` kills the previous one on the same element). */
  const counts = new Map<HTMLElement, gsap.core.Tween>();

  let current = -1;
  let swap: gsap.core.Timeline | null = null;

  /** Takes `panel` out of view at once: a swap that was cut short may have left it active or mid-fade. */
  function rest(panel: Panel): void {
    panel.el.removeAttribute('data-active');
    removeInline(panel.el, 'opacity');
  }

  function playExit(tl: gsap.core.Timeline, panel: Panel, dir: number, chapter: boolean): void {
    const role = panel.role?.lines ?? [];
    const desc = panel.desc?.lines ?? [];
    if (role.length) tl.to(role, { yPercent: -LINE_SHIFT * dir, duration: EXIT.role.duration, ease: EASE.in, stagger: EXIT.role.stagger }, 0);
    if (desc.length) {
      tl.to(desc, { yPercent: -LINE_SHIFT * dir, duration: EXIT.desc.duration, ease: EASE.in, stagger: EXIT.desc.stagger }, EXIT.desc.at);
    }
    if (panel.badge) tl.to(panel.badge, { clipPath: BADGE.gone, duration: EXIT.badge.duration, ease: EASE.in }, 0);
    if (panel.fades.length) tl.to(panel.fades, { opacity: 0, duration: EXIT.fades.duration, ease: 'none' }, 0);
    if (panel.texts.length) {
      const { y, duration, stagger } = EXIT.texts;
      tl.to(panel.texts, { y: -y * dir, opacity: 0, duration, ease: EASE.in, stagger }, 0);
    }
    if (panel.chips.length) tl.to(panel.chips, { opacity: 0, duration: EXIT.chips.duration, stagger: EXIT.chips.stagger }, 0);
    if (panel.cards.length) tl.to(panel.cards, { clipPath: CARD.gone, duration: EXIT.cards.duration, ease: EASE.in, stagger: EXIT.cards.stagger }, 0);
    let end: number = EXIT.drop;
    if (chapter) {
      const { at, duration } = EXIT.chapter;
      tl.to(panel.el, { opacity: 0, duration, ease: 'none', overwrite: true }, at);
      end = at + duration;
    }
    // Inactive first, then the inline opacity cleared: the other order shows the panel for a frame.
    tl.call(() => rest(panel), undefined, end);
  }

  function playEnter(tl: gsap.core.Timeline, panel: Panel, dir: number, at: number, chapter: boolean): void {
    tl.call(
      () => {
        panel.el.setAttribute('data-active', '');
        // Without a chapter fade the pinned CSS shows it: a swap cut short must not leave it faded.
        if (!chapter) removeInline(panel.el, 'opacity');
      },
      undefined,
      at,
    );
    if (chapter) tl.fromTo(panel.el, { opacity: 0 }, { opacity: 1, duration: ENTER.chapter.duration, ease: 'none', overwrite: true }, at);
    if (panel.badge) {
      tl.fromTo(panel.badge, { clipPath: BADGE.hidden }, { clipPath: WIPE.shown, duration: ENTER.badge.duration, ease: EASE.inOut }, at + ENTER.badge.at);
    }
    const role = panel.role?.lines ?? [];
    const desc = panel.desc?.lines ?? [];
    if (role.length) {
      tl.fromTo(role, { yPercent: LINE_SHIFT * dir }, { yPercent: 0, duration: ENTER.role.duration, ease: EASE.out, stagger: ENTER.role.stagger }, at);
    }
    if (desc.length) {
      const { duration, stagger } = ENTER.desc;
      tl.fromTo(desc, { yPercent: LINE_SHIFT * dir }, { yPercent: 0, duration, ease: EASE.out, stagger }, at + ENTER.desc.at);
    }
    if (panel.fades.length) {
      const { duration, stagger } = ENTER.fades;
      tl.fromTo(panel.fades, { opacity: 0 }, { opacity: 1, duration, ease: 'none', stagger }, at + ENTER.fades.at);
    }
    panel.decodes.forEach((el, i) => {
      const text = texts.get(el) ?? '';
      replayDecode(el, undefined, { duration: decodeDuration(text), delay: at + ENTER.decodes.at + i * ENTER.decodes.stagger });
    });
    if (panel.texts.length) {
      const { y, duration, stagger } = ENTER.texts;
      tl.fromTo(panel.texts, { y: y * dir, opacity: 0 }, { y: 0, opacity: 1, duration, ease: EASE.out, stagger }, at + ENTER.texts.at);
    }
    if (panel.chips.length) {
      const { scale, duration, stagger } = ENTER.chips;
      tl.fromTo(panel.chips, { opacity: 0, scale }, { opacity: 1, scale: 1, duration, ease: EASE.out, stagger }, at + ENTER.chips.at);
    }
    if (panel.months) {
      const { el, value } = panel.months;
      counts.set(el, countTo(el, value, { duration: ENTER.months.duration, delay: at + ENTER.months.at, format: (v) => formatDuration(v, labels) }));
    }
    if (panel.cards.length) {
      const { duration, stagger } = ENTER.cards;
      tl.fromTo(panel.cards, { clipPath: CARD.hidden }, { clipPath: WIPE.shown, duration, ease: EASE.inOut, stagger }, at + ENTER.cards.at);
    }
  }

  function show(step: number): void {
    const incoming = panels[step] ?? null;
    const outgoing = panels[current] ?? null;
    if (incoming === outgoing) return;
    const prev = current;
    current = incoming ? step : -1;
    const dir = prev < 0 || step > prev ? 1 : -1;
    // A chapter starts or ends: the first panel shown, the panels hidden, or a move to or from education.
    const chapter = !incoming || !outgoing || incoming.education || outgoing.education;
    swap?.kill();
    // Each swap records some fifty tweens: forget the finished and cut-short ones first (dispose clears what they wrote).
    pruneFinished(ctx);
    panels.forEach((panel) => {
      if (panel !== incoming && panel !== outgoing) rest(panel);
    });
    own(() => {
      const tl = gsap.timeline();
      if (outgoing) playExit(tl, outgoing, dir, chapter);
      if (incoming) playEnter(tl, incoming, dir, outgoing ? ENTER.after : 0, chapter);
      swap = tl;
    });
  }

  return {
    measure() {
      if (list && jobs.length) {
        // Measure settled heads: a text whose decode has not started yet is empty (a collapsed line).
        jobs.forEach((panel) =>
          panel.decodes.forEach((el) => {
            if (gsap.getTweensOf(el).length) settleDecode(el);
          }),
        );
        removeInline(list, '--resume-head-h');
        const height = Math.max(0, ...jobs.map((panel) => panel.head?.offsetHeight ?? 0));
        if (height > 0) list.style.setProperty('--resume-head-h', `${height}px`);
      }
      jobs.forEach((panel) => panel.reader?.measure());
    },

    show,

    read(frame) {
      if (frame.job >= 0) jobs[frame.job]?.reader?.set(frame.read);
      cards.forEach((card, k) => {
        const state = k === frame.education ? 'current' : k < frame.education ? 'past' : null;
        if (card.getAttribute('data-state') === state) return;
        if (state === null) card.removeAttribute('data-state');
        else card.setAttribute('data-state', state);
      });
    },

    dispose() {
      swap?.kill();
      swap = null;
      counts.forEach((count) => count.kill());
      counts.clear();
      splits.forEach((made) => made.revert());
      // Decodes and counts wrote their own texts: the server ones go back.
      texts.forEach((text, el) => {
        settleDecode(el);
        el.textContent = text;
      });
      jobs.forEach((panel) => panel.reader?.dispose());
      // Everything above is killed now; left in ctx, a later revert would still render it at its start.
      pruneFinished(ctx);
      // clearProps also makes GSAP forget the transforms it parsed, for the next mount's tweens.
      const tweened = panels.flatMap((panel) => [panel.el, ...(panel.badge ? [panel.badge] : []), ...panel.fades, ...panel.texts, ...panel.chips, ...panel.cards]);
      if (tweened.length) gsap.set(tweened, { clearProps: 'transform,opacity,clipPath' });
      restoreStyles();
      panels.forEach((panel) => panel.el.removeAttribute('data-active'));
      cards.forEach((card) => card.removeAttribute('data-state'));
      current = -1;
    },
  };
}
