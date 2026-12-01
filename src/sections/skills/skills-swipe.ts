import { noop, type Dispose } from '../../shared/lib/dispose';
import { bindSwipeTrack } from '../../shared/lib/swipe-track';
import gsap, { ScrollTrigger } from '../../shared/motion/gsap';
import { bindCategoryBar } from './category-bar';
import { restoreMeter, sweepMeter, zeroMeter } from './level-meter';

/** Delay between the meters of one card's sweep, in seconds. */
const METER_STAGGER = 0.034;

/** Share of a card inside the track that counts as wholly in view (absorbs subpixel edges). */
const IN_VIEW = 0.98;

export interface SkillsSwipeOptions {
  /** Meters sweep when their card first comes wholly into view; without it they sit at their levels. */
  readonly motion: boolean;
  /** The sweeps arm once this resolves (the preloader's `revealed`). */
  readonly ready: Promise<void>;
}

/**
 * Swipe mode (under 64rem): the series cards scroll-snap in CSS alone; this wires the sticky
 * category bar to them. The bar marks the current card (`bindSwipeTrack`) and a click on it scrolls
 * the track to that card. With motion, every meter starts at zero; once the track enters the
 * viewport, a card's meters sweep, one stagger apart, the first time the card is wholly in view in
 * the track: current or not, at load (a wide track shows several), at the end, or on the way past.
 * Dispose leaves no attribute, inline style, observer or zeroed readout behind.
 */
export function initSkillsSwipe(root: HTMLElement, { motion, ready }: SkillsSwipeOptions): Dispose {
  const track = root.querySelector<HTMLElement>('[data-swipe-track]');
  const barEl = root.querySelector<HTMLElement>('[data-skills-bar]');
  if (!track || !barEl) return noop;
  const cards = [...track.querySelectorAll<HTMLElement>(':scope > [data-series]')];
  const metersOf = new Map(
    cards.map((card) => [card, [...card.querySelectorAll<HTMLElement>('[data-row] [data-meter]')]]),
  );
  const meters = [...metersOf.values()].flat();

  // Owns the zero states (every meter, in one pass) and every later sweep, so one revert kills them
  // all; `restoreMeter` then clears what they wrote, however many times an enclosing matchMedia
  // reverts this context.
  const ctx = gsap.context(() => {
    if (motion) meters.forEach(zeroMeter);
  });
  let visibility: IntersectionObserver | null = null;
  let alive = true;

  // Each card sweeps once: it leaves `pending` and the observer with its sweep, and the observer
  // goes once none is left.
  const pending = new Set(cards);
  const watchCards = () => {
    visibility = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          const card = entry.target as HTMLElement;
          if (entry.intersectionRatio < IN_VIEW || !pending.delete(card)) return;
          observer.unobserve(card);
          ctx.add(() => metersOf.get(card)?.forEach((meter, i) => sweepMeter(meter, { delay: i * METER_STAGGER })));
        });
        if (!pending.size) observer.disconnect();
      },
      { root: track, threshold: IN_VIEW },
    );
    pending.forEach((card) => visibility?.observe(card));
  };

  const bar = bindCategoryBar(barEl, (index) => swipe.scrollTo(index));
  const swipe = bindSwipeTrack(track, cards, (index) => bar.setActive(index));
  bar.setActive(0);
  track.setAttribute('tabindex', '0');

  if (motion) {
    void ready.then(() => {
      if (!alive) return;
      ctx.add(() => {
        ScrollTrigger.create({
          trigger: track,
          start: 'top 85%',
          once: true,
          onEnter: () => {
            if (alive) watchCards();
          },
        });
      });
    });
  }

  return () => {
    alive = false;
    swipe.dispose();
    bar.dispose();
    visibility?.disconnect();
    ctx.revert();
    if (motion) meters.forEach(restoreMeter);
    track.removeAttribute('tabindex');
  };
}
