import { noop, type Dispose } from '../../shared/lib/dispose';
import { bindSwipeTrack } from '../../shared/lib/swipe-track';
import { bindPartTabs, type PartTabs } from './part-tabs';
import type { ProjectsRail } from './projects-rail';

export interface ProjectsSwipe {
  /** Scrolls the track to a product's card: smoothly, unless `immediate` or reduced motion. */
  scrollTo(product: number, options?: { readonly immediate?: boolean }): void;
  /** Selects a part of a product, its panel shown at once. */
  select(product: number, part: number): void;
  readonly dispose: Dispose;
}

const INERT: ProjectsSwipe = { scrollTo: () => {}, select: () => {}, dispose: noop };

/**
 * Swipe mode (under 64rem): the product cards scroll-snap in CSS alone. This binds each card's part
 * tabs (a tab shows its panel at once), marks the snapped card on the rail (the first one at mount)
 * and makes the track keyboard reachable (`tabindex="0"`, so Safari can scroll it with the arrow
 * keys). Dispose leaves no attribute, mark or listener behind.
 */
export function initProjectsSwipe(root: HTMLElement, rail: ProjectsRail | null): ProjectsSwipe {
  const track = root.querySelector<HTMLElement>('[data-swipe-track]');
  if (!track) return INERT;
  const products = [...track.querySelectorAll<HTMLElement>(':scope > [data-xv-product]')];

  const tabs = products.map((product) => {
    const bound: PartTabs = bindPartTabs(product, (part) => bound.select(part));
    return bound;
  });
  const swipe = bindSwipeTrack(track, products, (index) => rail?.set(index));
  rail?.set(0);
  track.setAttribute('tabindex', '0');

  return {
    scrollTo: (product, options) => swipe.scrollTo(product, options),
    select: (product, part) => tabs[product]?.select(part),
    dispose: () => {
      swipe.dispose();
      tabs.forEach((bound) => bound.dispose());
      track.removeAttribute('tabindex');
      rail?.clear();
    },
  };
}
