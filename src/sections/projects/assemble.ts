/**
 * Every timing (in seconds) the exploded-view scene and stage use. The assemble is time-based, not
 * scrubbed, and must finish within ASSEMBLE_MAX for every plate count, the handoff delay included.
 */
export const ASSEMBLE_MAX = 1.2;
export const HANDOFF = 0.12; // enter delay while the previous product leaves
export const DROP = { lift: 640, duration: 0.45, stagger: 0.04, fade: 0.18 } as const; // z from collapsed + dir·lift; EASE.out
export const GATHER = 0.35; // origin to the collapsed stack; EASE.out
export const EXPLODE = { at: 0.3, duration: 0.55 } as const; // starts at + (n−1)·DROP.stagger; EASE.inOut
export const CORNERS = { delay: 0.15, duration: 0.35, spread: 0.06 } as const; // after explode start; rotation 90→0, scale 0→1, EASE.out
export const ANNOTATE = { delay: 0.2, duration: 0.25 } as const; // leaders and callouts fade in; ease none
export const CALLOUTS = { delay: 0.2, stagger: 0.03, tag: 0.3, subDelay: 0.05, sub: 0.3 } as const; // decodes
export const INFO = {
  meta: { at: 0.04, duration: 0.45 }, name: { at: 0.06, duration: 0.6, spread: 0.08 }, tabs: { at: 0.16, duration: 0.45, spread: 0.12 },
  indicator: { at: 0.5, duration: 0.25 }, summary: { at: 0.22, duration: 0.6, spread: 0.2 }, chips: { at: 0.34, duration: 0.4, spread: 0.15 },
  actions: { at: 0.4, duration: 0.45 }, odometer: { at: 0, duration: 0.7, digit: 0.07 }, footer: { at: 0.05, duration: 0.45 },
} as const;
/** The product exit. Named LEAVE, not EXIT, so it never shadows `EXIT` from `shared/motion/gsap.ts` (preflight F19). */
export const LEAVE = { annotate: 0.15, collapse: 0.3, sinkAt: 0.22, sink: 0.32, sinkLift: 680, sinkStagger: 0.02, fadeAt: 0.5, fade: 0.12, infoAt: 0.04, info: 0.2, lines: 0.3 } as const;
export const SELECT = { duration: 0.7 } as const; // plate re-layout and origin; EASE.inOut
export const SWAP = { out: 0.3, at: 0.3, in: 0.6, spread: 0.2, chipsAt: 0.38, chips: 0.4 } as const; // part panel crossfade
/** How far the chips rise as they fade in (enter and swap), px. */
export const CHIP_RISE = 8;
/** Per-line stagger of the lines leaving their masks (product exit, swap out), s. */
export const LINE_STAGGER = { name: 0.01, summary: 0.02 } as const;

export interface AssembleSchedule {
  readonly start: number; // 0, or HANDOFF
  readonly drops: readonly number[]; // per plate, top plate first
  readonly explodeAt: number;
  readonly calloutAt: readonly number[]; // per plate
  readonly end: number; // last write of the plates, the callouts and the info column
}

/** Latest end of the info column, relative to the schedule start: the spread or digit stagger tail included. */
const INFO_END = Math.max(
  ...Object.values(INFO).map((t) => t.at + t.duration + ('spread' in t ? t.spread : 'digit' in t ? t.digit : 0)),
);

/**
 * When each part of the assemble starts. Scrolling down (direction 1) drops the bottom plate first;
 * scrolling up drops the top one first. The explode waits for the last drop to start, then the callouts
 * decode top to bottom.
 */
export function assembleSchedule(plates: number, direction: 1 | -1, handoff: boolean): AssembleSchedule {
  if (!Number.isInteger(plates) || plates < 1) throw new RangeError(`assembleSchedule needs a whole number of plates, at least one; got ${plates}`);
  const start = handoff ? HANDOFF : 0;
  const drops = Array.from({ length: plates }, (_, i) => start + (direction > 0 ? plates - 1 - i : i) * DROP.stagger);
  const explodeAt = start + EXPLODE.at + (plates - 1) * DROP.stagger;
  const calloutAt = Array.from({ length: plates }, (_, j) => explodeAt + CALLOUTS.delay + j * CALLOUTS.stagger);
  const end = Math.max(
    explodeAt + EXPLODE.duration,
    explodeAt + CORNERS.delay + CORNERS.duration + CORNERS.spread,
    explodeAt + ANNOTATE.delay + ANNOTATE.duration,
    calloutAt[plates - 1] + CALLOUTS.subDelay + CALLOUTS.sub,
    start + INFO_END,
  );
  return { start, drops, explodeAt, calloutAt, end };
}
