import type { Dispose } from '../../shared/lib/dispose';
import gsap, { DUR, EASE, EXIT, Flip, MQ, ScrollTrigger, requestRefresh } from '../../shared/motion/gsap';

const ALL = 'all';

/** Filter transition timing, in seconds. */
const FLIP = {
  /** Kept cells travel to their new slots (and the collection resizes) over this. */
  move: DUR.base + 0.2,
  /** Spread of the travel starts across the kept cells, in DOM order. */
  spread: 0.12,
  /** Entering cells fade in once the leaving ones are mostly gone, spread over this. */
  enterAt: DUR.base * 0.45,
  enterSpread: 0.3,
  /** Items this far (in viewports) outside the screen just switch, without a transition. */
  margin: 0.25,
} as const;

/** Start state of a reveal-controller item (fade + rise), cleared once a filter takes the collection over. */
const REVEAL_PROPS = 'opacity,visibility,transform';

/**
 * Segmented filters: `[data-filter="<scope>"]` buttons with `data-filter-value` show or hide the
 * matching `[data-filter-scope="<scope>"] [data-filter-tags]` items (`data-filter-out`). With motion,
 * every change is a Flip: the state of the items on screen is captured, the items toggled, then the
 * kept ones travel to their new slots (transforms over the final layout), leaving ones are lifted out
 * of the flow and fade, shrinking to 0.96, and the ones arriving fade in. Only what is on screen
 * animates (that keeps the click cheap on long collections); the collection's height eases between
 * its two values so nothing below jumps. A click during a transition starts the next one from where
 * the items are. ScrollTrigger refreshes once it settles.
 */
export function initCollectionFilters(): Dispose {
  const controller = new AbortController();
  const motion = window.matchMedia(MQ.motion);
  const flips: Array<() => void> = [];

  document.querySelectorAll<HTMLElement>('[data-filter]').forEach((group) => {
    const scope = group.dataset.filter;
    const target = scope ? document.querySelector<HTMLElement>(`[data-filter-scope="${scope}"]`) : null;
    if (!scope || !target) return;
    const buttons = [...group.querySelectorAll<HTMLButtonElement>('[data-filter-value]')];
    const items = [...target.querySelectorAll<HTMLElement>('[data-filter-tags]')];
    let current = buttons.find((button) => button.getAttribute('aria-pressed') === 'true')?.dataset.filterValue ?? ALL;
    let flip: gsap.core.Timeline | null = null;
    let settled = false;

    const matches = (item: HTMLElement, value: string) =>
      value === ALL || (item.dataset.filterTags ?? '').split(' ').includes(value);

    /**
     * Collections revealed by the reveal controller (`[data-reveal-group]`) hand their items over
     * on the first filter: pending reveal triggers would fire on stale positions mid-transition (and
     * their `overwrite` would kill the Flip), so they are dropped and every item shown as it is.
     */
    const settleReveals = () => {
      if (settled || !target.hasAttribute('data-reveal-group')) return;
      settled = true;
      ScrollTrigger.getAll().forEach((trigger) => {
        if (items.includes(trigger.trigger as HTMLElement)) trigger.kill();
      });
      gsap.getTweensOf(items).forEach((tween) => tween.progress(1));
      gsap.set(items, { clearProps: REVEAL_PROPS });
    };

    const toggle = (value: string) => items.forEach((item) => item.toggleAttribute('data-filter-out', !matches(item, value)));

    const onScreen = () => {
      const margin = window.innerHeight * FLIP.margin;
      return items.filter((item) => {
        const box = item.getBoundingClientRect();
        return box.height > 0 && box.bottom > -margin && box.top < window.innerHeight + margin;
      });
    };

    const select = (value: string) => {
      if (value === current) return;
      current = value;
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filterValue === value)));
      target.dataset.filterActive = value;

      if (!motion.matches) {
        toggle(value);
        requestRefresh();
        return;
      }

      settleReveals();
      // Where the visible items are now (mid-flight included); then any running transition completes.
      const state = Flip.getState(onScreen(), { simple: true });
      flip?.progress(1);
      const from = target.offsetHeight;
      toggle(value);
      const to = target.offsetHeight;
      let leaving: Element[] = [];
      let entering: Element[] = [];

      flip = Flip.from(state, {
        targets: items,
        absoluteOnLeave: true,
        simple: true,
        prune: true,
        duration: FLIP.move,
        ease: EASE.inOut,
        stagger: { amount: FLIP.spread },
        onEnter: (elements: Element[]) => {
          entering = elements;
          return gsap.fromTo(
            elements,
            { autoAlpha: 0, scale: 0.96 },
            { autoAlpha: 1, scale: 1, duration: DUR.base, ease: EASE.out, delay: FLIP.enterAt, stagger: { amount: FLIP.enterSpread } },
          );
        },
        onLeave: (elements: Element[]) => {
          leaving = elements;
          return gsap.to(elements, { autoAlpha: 0, scale: 0.96, duration: DUR.base * EXIT, ease: EASE.in });
        },
        onComplete: () => {
          gsap.set([...leaving, ...entering], { clearProps: 'opacity,visibility,scale' });
          gsap.set(target, { clearProps: 'height' });
          flip = null;
          requestRefresh();
        },
      });
      // The collection eases between its two heights (its rows never stretch: `align-content: start`).
      flip.fromTo(target, { height: from }, { height: to, duration: FLIP.move, ease: EASE.inOut }, 0);
    };

    buttons.forEach((button) =>
      button.addEventListener('click', () => select(button.dataset.filterValue ?? ALL), { signal: controller.signal }),
    );
    flips.push(() => flip?.progress(1));
  });

  return () => {
    controller.abort();
    flips.forEach((complete) => complete());
  };
}
