import { replayDecode } from '../../features/text-motion/text-motion';
import { present } from '../../shared/lib/present';
import { ownIn, pruneFinished } from '../../shared/motion/detached-context';
import gsap, { EASE, type SplitText } from '../../shared/motion/gsap';
import { CHIP_RISE, HANDOFF, INFO, LEAVE, LINE_STAGGER, SWAP } from './assemble';
import type { PartTabs } from './part-tabs';
import type { ProductStage } from './product-stage';

/*
 * The info column's choreography in the pinned Projects scene: a product's handover (its info enters
 * or leaves while its stage assembles or exits) and the part swap (the panels cross-fade). The scene
 * owns the state; each function takes the product, and the scene's detached context to record in.
 */

/**
 * How far lines travel out of (and into) their masks, in % of their height. The name's clip box
 * reaches 0.1em past its line box (`ProductName.astro`), so 110 would leave its descenders showing.
 */
const LINE_SHIFT = { name: 115, summary: 110 } as const;
const WIPE_HIDDEN = 'inset(0% 100% 0% 0%)';
const WIPE_SHOWN = 'inset(0% 0% 0% 0%)';
/** Part swap fades, s: the old panel's parts out, the new one's in. */
const SWAP_FADE = { out: 0.2, in: 0.3 } as const;
/** Tab indicator move, s. */
const INDICATOR_MOVE = 0.5;

export interface InfoPart {
  readonly accent: string;
  /** The tab's label: the footer reads `— <label>`. */
  readonly label: string;
  readonly summary: SplitText | null;
  /** The `h4` and team note: they fade. */
  readonly fades: readonly HTMLElement[];
  readonly chips: readonly HTMLElement[];
  readonly actions: HTMLElement | null;
  /** The fades, the chips and the actions: what an exit or a swap fades out. */
  readonly all: readonly HTMLElement[];
}

export interface InfoProduct {
  readonly el: HTMLElement;
  readonly stage: ProductStage;
  readonly tabs: PartTabs;
  readonly tabEls: readonly HTMLElement[];
  readonly tablist: HTMLElement | null;
  readonly indicator: HTMLElement | null;
  readonly metaRow: HTMLElement | null;
  readonly meta: HTMLElement | null;
  readonly metaText: string;
  /** The name's inner line spans (each clipped by its line). */
  readonly lines: readonly HTMLElement[];
  readonly parts: readonly InfoPart[];
  /** Every info element the scene tweens, the split lines aside (re-read at use). */
  readonly infoParts: readonly HTMLElement[];
  /** Indicator placement of each tab, from the last measure. */
  boxes: readonly { readonly x: number; readonly y: number; readonly width: number }[];
  /** The indicator's running move. */
  move: gsap.core.Tween | null;
  /** The running info enter or exit: one at a time (preflight F6). */
  info: gsap.core.Timeline | null;
  swap: gsap.core.Timeline | null;
  /** The running exit (its stage timeline), and the token its completion checks: an enter replaces it. */
  exit: gsap.core.Timeline | null;
  leaving: object | null;
}

/** A part panel's elements the info tweens. */
export function partElements(panel: HTMLElement): Pick<InfoPart, 'fades' | 'chips' | 'actions' | 'all'> {
  const fades = [panel.querySelector<HTMLElement>('[data-xv-part-title]'), panel.querySelector<HTMLElement>('[data-xv-team]')].filter(present);
  const chips = [...panel.querySelectorAll<HTMLElement>('[data-xv-chips] > li')];
  const actions = panel.querySelector<HTMLElement>('[data-xv-actions]');
  return { fades, chips, actions, all: [...fades, ...chips, actions].filter(present) };
}

/** Every info element of a product the scene tweens, the split lines aside. */
export function infoElements(li: HTMLElement): HTMLElement[] {
  const qa = (selector: string) => [...li.querySelectorAll<HTMLElement>(selector)];
  return [
    li.querySelector<HTMLElement>('[data-xv-meta-row]'),
    li.querySelector<HTMLElement>('[data-xv-tabs]'),
    ...qa('[data-xv-tabs] [data-xv-tab]'),
    ...qa('[data-xv-line-in]'),
    ...qa('[data-xv-panels] > [data-xv-panel]').flatMap((panel) => partElements(panel).all),
  ].filter(present);
}

/**
 * Reads a product's info column (`li`) as the server rendered it, with nothing running yet; `split`
 * splits a part's summary into masked lines.
 */
export function readInfo(li: HTMLElement, split: (summary: HTMLElement | null) => SplitText | null): Omit<InfoProduct, 'el' | 'stage' | 'tabs'> {
  const q = (selector: string) => li.querySelector<HTMLElement>(selector);
  const tabEls = [...li.querySelectorAll<HTMLElement>('[data-xv-tabs] [data-xv-tab]')];
  const parts = [...li.querySelectorAll<HTMLElement>('[data-xv-panels] > [data-xv-panel]')].map(
    (panel, k): InfoPart => ({ accent: panel.dataset.xvAccent ?? '', label: tabEls[k]?.dataset.xvLabel ?? '', summary: split(panel.querySelector<HTMLElement>('[data-xv-summary]')), ...partElements(panel) }),
  );
  const meta = q('[data-xv-meta]');
  return {
    tabEls,
    tablist: q('[data-xv-tabs]'),
    indicator: q('[data-xv-ind]'),
    metaRow: q('[data-xv-meta-row]'),
    meta,
    metaText: meta?.textContent ?? '',
    lines: [...li.querySelectorAll<HTMLElement>('[data-xv-line-in]')],
    parts,
    infoParts: infoElements(li),
    boxes: [],
    move: null,
    info: null,
    swap: null,
    exit: null,
    leaving: null,
  };
}

/** Reads where the indicator sits under each tab (layout reads: call from a measure). */
export function measureTabs(p: InfoProduct): void {
  p.boxes = p.tabEls.map((tab) => ({ x: tab.offsetLeft, y: tab.offsetTop + tab.offsetHeight - 1, width: tab.offsetWidth }));
}

/** Moves the indicator under tab `k`: at once, or over `INDICATOR_MOVE`. */
export function moveIndicator(p: InfoProduct, k: number, instant: boolean, ctx: gsap.Context): void {
  const box = p.boxes[k];
  const { indicator } = p;
  if (!indicator || !box) return;
  // Its own handle: the last move wins without touching the enter's fade (preflight F6).
  p.move?.kill();
  p.move = null;
  ownIn(ctx)(() => {
    if (instant) gsap.set(indicator, { x: box.x, y: box.y, scaleX: box.width });
    else p.move = gsap.to(indicator, { x: box.x, y: box.y, scaleX: box.width, duration: INDICATOR_MOVE, ease: EASE.inOut });
  });
}

export const selectedPart = (p: InfoProduct): InfoPart | undefined => p.parts[p.tabs.selected] ?? p.parts[0];
const summaryLines = (part: InfoPart | undefined) => (part?.summary?.lines ?? []) as HTMLElement[];

/** Clears what the info tweens left on `p` (no `ctx` record, so no revert writes it back). */
function clearInfo(p: InfoProduct, ctx: gsap.Context): void {
  const targets = [...p.infoParts, ...p.parts.flatMap(summaryLines)];
  if (targets.length) ctx.ignore(() => gsap.set(targets, { clearProps: 'transform,opacity,clipPath' }));
}

/** The exit is over (stage and info): the product is no longer drawn. Ignored once it entered again. */
function rest(p: InfoProduct, token: object, ctx: gsap.Context): void {
  if (p.leaving !== token) return;
  p.leaving = null;
  p.exit = null;
  p.info = null;
  p.el.removeAttribute('data-xv-shown');
  clearInfo(p, ctx);
}

/** Ends a running exit at once (preflight F5): a third product never stays on screen. */
export function finishExit(p: InfoProduct): void {
  if (!p.leaving) return;
  p.info?.progress(1);
  p.exit?.progress(1);
}

/** Hands `p` out: its info leaves (lines up out of their masks, the rest fades) while its stack exits. */
export function leaveInfo(p: InfoProduct, direction: 1 | -1, ctx: gsap.Context): void {
  p.el.removeAttribute('data-xv-active');
  p.swap?.progress(1); // a part swap in flight ends first (F6)
  p.info?.kill();
  const part = selectedPart(p);
  const token = {};
  p.leaving = token;
  let done = 0;
  const settle = () => {
    done += 1;
    if (done === 2) rest(p, token, ctx);
  };
  ownIn(ctx)(() => {
    const tl = gsap.timeline({ onComplete: settle });
    if (p.lines.length) tl.to(p.lines, { yPercent: -LINE_SHIFT.name * direction, duration: LEAVE.lines, ease: EASE.in, stagger: LINE_STAGGER.name, overwrite: true }, 0);
    const lines = summaryLines(part);
    if (lines.length) tl.to(lines, { yPercent: -LINE_SHIFT.summary * direction, duration: LEAVE.lines, ease: EASE.in, stagger: LINE_STAGGER.summary, overwrite: true }, 0);
    const fades = [p.metaRow, p.tablist, ...(part?.all ?? [])].filter(present);
    if (fades.length) tl.to(fades, { opacity: 0, duration: LEAVE.info, ease: 'none', overwrite: true }, LEAVE.infoAt);
    p.info = tl;
  });
  p.exit = p.stage.exit(direction, settle);
}

/**
 * Hands `p` in (after `HANDOFF` while another product leaves, `busy`): its stack assembles while
 * the meta decodes, the name and summary lines rise in, the tabs wipe, the chips and actions follow.
 */
export function enterInfo(p: InfoProduct, direction: 1 | -1, busy: boolean, ctx: gsap.Context): void {
  p.info?.kill();
  p.info = null;
  p.leaving = null; // an exit still running is cancelled: the stage's by its enter, the info's here
  p.exit = null;
  p.swap?.progress(1);
  clearInfo(p, ctx);
  p.el.setAttribute('data-xv-active', '');
  p.el.setAttribute('data-xv-shown', '');
  p.stage.enter(direction, busy);
  const start = busy ? HANDOFF : 0;
  const part = selectedPart(p);
  ownIn(ctx)(() => {
    if (p.meta) replayDecode(p.meta, p.metaText, { duration: INFO.meta.duration, delay: start + INFO.meta.at });
    const tl = gsap.timeline();
    const at = (offset: number) => start + offset;
    if (p.lines.length) {
      const { duration, spread } = INFO.name;
      tl.fromTo(
        p.lines,
        { yPercent: LINE_SHIFT.name * direction },
        { yPercent: 0, duration, ease: EASE.out, stagger: { amount: spread }, overwrite: true, clearProps: 'transform' },
        at(INFO.name.at),
      );
    }
    if (p.tabEls.length) {
      const { duration, spread } = INFO.tabs;
      // The wipe is cleared once done: an inline clip-path would cut the focus ring.
      tl.fromTo(
        p.tabEls,
        { clipPath: WIPE_HIDDEN },
        { clipPath: WIPE_SHOWN, duration, ease: EASE.inOut, stagger: { amount: spread }, overwrite: true, clearProps: 'clipPath' },
        at(INFO.tabs.at),
      );
    }
    // `auto`, not `true`: the indicator's move (x, y, scaleX) is another family on the same element.
    if (p.indicator) tl.fromTo(p.indicator, { opacity: 0 }, { opacity: 1, duration: INFO.indicator.duration, ease: 'none', overwrite: 'auto' }, at(INFO.indicator.at));
    const lines = summaryLines(part);
    if (lines.length) {
      const { duration, spread } = INFO.summary;
      tl.fromTo(lines, { yPercent: LINE_SHIFT.summary * direction }, { yPercent: 0, duration, ease: EASE.out, stagger: { amount: spread }, overwrite: true, clearProps: 'transform' }, at(INFO.summary.at));
    }
    if (part?.fades.length) {
      tl.fromTo(part.fades, { opacity: 0 }, { opacity: 1, duration: INFO.summary.duration, ease: 'none', overwrite: true, clearProps: 'opacity' }, at(INFO.summary.at));
    }
    if (part?.chips.length) {
      const { duration, spread } = INFO.chips;
      tl.fromTo(
        part.chips,
        { opacity: 0, y: CHIP_RISE },
        { opacity: 1, y: 0, duration, ease: EASE.out, stagger: { amount: spread }, overwrite: true, clearProps: 'opacity,transform' },
        at(INFO.chips.at),
      );
    }
    if (part?.actions) {
      tl.fromTo(part.actions, { clipPath: WIPE_HIDDEN }, { clipPath: WIPE_SHOWN, duration: INFO.actions.duration, ease: EASE.inOut, overwrite: true, clearProps: 'clipPath' }, at(INFO.actions.at));
    }
    p.info = tl;
  });
}

/**
 * Cross-fades `p`'s panels from part `from` to part `to`: the old part's lines rise out and its parts
 * fade, the panel switches at `SWAP.at`, then the new part's come in. The tabs are already selected.
 */
export function swapInfo(p: InfoProduct, from: number, to: number, ctx: gsap.Context): void {
  const old = p.parts[from];
  const next = p.parts[to];
  pruneFinished(ctx);
  ownIn(ctx)(() => {
    const tl = gsap.timeline({
      onComplete: () => {
        if (p.swap === tl) p.swap = null;
        const leftovers = [...summaryLines(old), ...(old?.all ?? [])];
        // `clipPath` too: the swap's fade overwrites an enter's actions wipe still running, start state and all.
        if (leftovers.length) ctx.ignore(() => gsap.set(leftovers, { clearProps: 'transform,opacity,clipPath' }));
      },
    });
    const oldLines = summaryLines(old);
    if (oldLines.length) tl.to(oldLines, { yPercent: -LINE_SHIFT.summary, duration: SWAP.out, ease: EASE.in, stagger: LINE_STAGGER.summary, overwrite: true }, 0);
    const oldFades = old?.all ?? [];
    if (oldFades.length) tl.to(oldFades, { opacity: 0, duration: SWAP_FADE.out, ease: 'none', overwrite: true }, 0);
    tl.call(() => p.tabs.showPanel(to), undefined, SWAP.at);
    const newLines = summaryLines(next);
    if (newLines.length) {
      tl.fromTo(newLines, { yPercent: LINE_SHIFT.summary }, { yPercent: 0, duration: SWAP.in, ease: EASE.out, stagger: { amount: SWAP.spread }, overwrite: true, clearProps: 'transform' }, SWAP.at);
    }
    if (next?.chips.length) {
      tl.fromTo(
        next.chips,
        { opacity: 0, y: CHIP_RISE },
        { opacity: 1, y: 0, duration: SWAP.chips, ease: EASE.out, stagger: { amount: INFO.chips.spread }, overwrite: true, clearProps: 'opacity,transform' },
        SWAP.chipsAt,
      );
    }
    const newFades = next ? [...next.fades, next.actions].filter(present) : [];
    if (newFades.length) tl.fromTo(newFades, { opacity: 0 }, { opacity: 1, duration: SWAP_FADE.in, ease: 'none', overwrite: true, clearProps: 'opacity' }, SWAP.at);
    p.swap = tl;
  });
}
