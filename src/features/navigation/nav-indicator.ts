import type { Dispose } from '../../shared/lib/dispose';
import gsap, { MQ, fontsReady } from '../../shared/motion/gsap';

export interface NavIndicator {
  /** Moves the shared pill to the active section's link. */
  setActive(id: string): void;
  readonly dispose: Dispose;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Base width of the indicator box; `scaleX` stretches it to the pill's width (transform only). */
const BASE_W = 100;

/**
 * One shared active pill for the desktop links (`[data-nav-indicator]`). Each pill's box is
 * measured when the bar resizes or the fonts land (never while moving); the indicator then slides
 * between them with `quickTo` on `x` and `scaleX`. It follows hover and settles back on the active
 * link. Motion on wide screens only; elsewhere the per-link CSS pills stay.
 */
export function initNavIndicator(nav: HTMLElement): NavIndicator {
  const host = nav.querySelector<HTMLElement>('.site-nav__start');
  const indicator = nav.querySelector<HTMLElement>('[data-nav-indicator]');
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('.nav-link[data-nav-link]')];
  let active = 'home';
  let place: (id: string) => void = () => {};
  if (!host || !indicator || !links.length) return { setActive: (id) => (active = id), dispose: () => {} };

  const mm = gsap.matchMedia();
  mm.add(MQ.wide, () => {
    const controller = new AbortController();
    const { signal } = controller;
    const boxes = new Map<string, Box>();
    const xTo = gsap.quickTo(indicator, 'x', { duration: 0.55, ease: 'smv.out' });
    const sTo = gsap.quickTo(indicator, 'scaleX', { duration: 0.55, ease: 'smv.out' });
    let target = active;
    let measured = false;
    let shown = false;
    nav.dataset.indicator = '';

    const move = (id: string, instant: boolean) => {
      const box = boxes.get(id);
      if (!box) return;
      target = id;
      const scale = box.w / BASE_W;
      // quickTo's second argument is the start value: equal start and end places it instantly.
      xTo(box.x, instant ? box.x : undefined);
      sTo(scale, instant ? scale : undefined);
    };

    const measure = () => {
      const origin = host.getBoundingClientRect();
      links.forEach((link) => {
        const pill = link.querySelector<HTMLElement>('.nav-link__pill') ?? link;
        const rect = pill.getBoundingClientRect();
        if (link.dataset.navLink) {
          boxes.set(link.dataset.navLink, { x: rect.left - origin.left, y: rect.top - origin.top, w: rect.width, h: rect.height });
        }
      });
      const any = boxes.get(target) ?? boxes.values().next().value;
      if (!any) return;
      indicator.style.top = `${any.y}px`;
      indicator.style.height = `${any.h}px`;
      move(target, true);
      measured = true;
      show();
    };

    // The links' intro animates their group's opacity, which isolates the difference blend (the
    // pill would flash white): the indicator only fades in once that inline opacity is gone.
    let introDone = false;
    const settled = () => !host.style.opacity && host.style.visibility !== 'hidden';
    const show = () => {
      if (shown || !measured || !introDone) return;
      shown = true;
      gsap.to(indicator, { opacity: 1, duration: 0.3, ease: 'none' });
    };
    const watch = new MutationObserver(() => {
      if (!settled()) return;
      watch.disconnect();
      introDone = true;
      show();
    });
    if (settled()) introDone = true;
    else watch.observe(host, { attributes: true, attributeFilter: ['style'] });

    place = (id) => move(id, !measured);
    const resize = new ResizeObserver(measure);
    resize.observe(host);
    void fontsReady().then(() => !signal.aborted && measure());

    links.forEach((link) =>
      link.addEventListener('pointerenter', () => link.dataset.navLink && move(link.dataset.navLink, false), { signal }),
    );
    host.addEventListener('pointerleave', () => move(active, false), { signal });

    return () => {
      controller.abort();
      resize.disconnect();
      watch.disconnect();
      place = () => {};
      delete nav.dataset.indicator;
      gsap.killTweensOf(indicator);
      indicator.removeAttribute('style');
    };
  });

  return {
    setActive: (id) => {
      active = id;
      place(id);
    },
    dispose: () => mm.revert(),
  };
}
