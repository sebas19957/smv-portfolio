import type { Dispose } from '../../shared/lib/dispose';
import gsap, { MQ } from '../../shared/motion/gsap';
import { onScroll } from '../smooth-scroll/scroll-store';

/** Pull strengths, as a share of the pointer's offset from the element's centre. */
export const MAGNET = {
  /** The element itself (at the very edge it has moved by 30% of its half-size). */
  element: 0.3,
  /** Its contents, on top of the element (together 50%): a small parallax. */
  label: 0.2,
  /** `data-magnetic="inner"` cells keep their box (and its hairlines) and move only their contents. */
  inner: 0.35,
  follow: 0.4,
  release: 0.7,
} as const;

interface Magnet {
  readonly el: HTMLElement;
  readonly inner: boolean;
  readonly moveX: gsap.QuickToFunc;
  readonly moveY: gsap.QuickToFunc;
  /** Contents follow (null when the element has no child elements). */
  readonly labelX: gsap.QuickToFunc | null;
  readonly labelY: gsap.QuickToFunc | null;
  readonly labels: readonly Element[];
  readonly targets: readonly Element[];
  cx: number;
  cy: number;
  /** Needs measuring again (just entered, or the page scrolled under it). */
  stale: boolean;
  /** The follow tweens must restart from the values the release left behind. */
  resync: boolean;
  release: gsap.core.Tween | null;
}

function createMagnet(el: HTMLElement): Magnet {
  const inner = el.dataset.magnetic === 'inner';
  // Direct children (label spans and icon SVGs) carry the parallax.
  const labels = [...el.children];
  const quick = (target: Element | Element[], prop: 'x' | 'y') =>
    gsap.quickTo(target, prop, { duration: MAGNET.follow, ease: 'power3' });
  return {
    el,
    inner,
    moveX: quick(el, 'x'),
    moveY: quick(el, 'y'),
    labelX: labels.length ? quick(labels, 'x') : null,
    labelY: labels.length ? quick(labels, 'y') : null,
    labels,
    targets: [el, ...labels],
    cx: 0,
    cy: 0,
    stale: true,
    resync: false,
    release: null,
  };
}

/** Centre of the element's layout box, without the translation the magnet itself applied. */
function measure(magnet: Magnet): void {
  const rect = magnet.el.getBoundingClientRect();
  const x = Number(gsap.getProperty(magnet.el, 'x')) || 0;
  const y = Number(gsap.getProperty(magnet.el, 'y')) || 0;
  magnet.cx = rect.left - x + rect.width / 2;
  magnet.cy = rect.top - y + rect.height / 2;
  magnet.stale = false;
}

/**
 * Magnetic controls (`[data-magnetic]`): the element leans toward the pointer and its contents
 * lean further (parallax); on leave everything springs back with `smv.out` over 0.7s. Desktop with
 * a fine pointer only. One delegated `pointermove` serves every magnet, and the element is measured
 * on enter (again after a scroll), never per move.
 */
export function initMagnetic(): Dispose {
  const mm = gsap.matchMedia();

  mm.add(MQ.desktop, () => {
    const controller = new AbortController();
    const magnets = new Map<HTMLElement, Magnet>();
    let active: Magnet | null = null;

    const followTweens = (magnet: Magnet) =>
      [magnet.moveX, magnet.moveY, magnet.labelX, magnet.labelY].flatMap((quick) => (quick ? [quick.tween] : []));

    const release = (magnet: Magnet) => {
      followTweens(magnet).forEach((tween) => tween.pause());
      magnet.release = gsap.to(magnet.targets, { x: 0, y: 0, duration: MAGNET.release, ease: 'smv.out' });
      magnet.resync = true;
    };

    /** Feeds the follow tweens, restarting them from the current values after a release. */
    const follow = (magnet: Magnet, ex: number, ey: number, lx: number, ly: number) => {
      const from = (target: Element | undefined, prop: 'x' | 'y') =>
        magnet.resync && target ? Number(gsap.getProperty(target, prop)) || 0 : undefined;
      if (magnet.resync) magnet.release?.kill();
      if (!magnet.inner) {
        magnet.moveX(ex, from(magnet.el, 'x'));
        magnet.moveY(ey, from(magnet.el, 'y'));
      }
      magnet.labelX?.(lx, from(magnet.labels[0], 'x'));
      magnet.labelY?.(ly, from(magnet.labels[0], 'y'));
      magnet.resync = false;
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const el = (event.target as Element | null)?.closest<HTMLElement>('[data-magnetic]') ?? null;
      if (el !== active?.el) {
        if (active) release(active);
        active = null;
        if (!el) return;
        let magnet = magnets.get(el);
        if (!magnet) magnets.set(el, (magnet = createMagnet(el)));
        magnet.stale = true;
        active = magnet;
      }
      if (!active) return;
      if (active.stale) measure(active);
      const dx = event.clientX - active.cx;
      const dy = event.clientY - active.cy;
      if (active.inner) follow(active, 0, 0, dx * MAGNET.inner, dy * MAGNET.inner);
      else follow(active, dx * MAGNET.element, dy * MAGNET.element, dx * MAGNET.label, dy * MAGNET.label);
    };
    const onLeave = () => {
      if (active) release(active);
      active = null;
    };

    document.addEventListener('pointermove', onMove, { passive: true, signal: controller.signal });
    document.documentElement.addEventListener('pointerleave', onLeave, { signal: controller.signal });
    const stopScroll = onScroll(() => {
      if (active) active.stale = true;
    });

    return () => {
      controller.abort();
      stopScroll();
      magnets.forEach((magnet) => {
        magnet.release?.kill();
        followTweens(magnet).forEach((tween) => tween.kill());
        gsap.set(magnet.targets, { clearProps: 'transform' });
      });
    };
  });

  return () => mm.revert();
}
