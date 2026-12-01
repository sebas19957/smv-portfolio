import type { Dispose } from '../../shared/lib/dispose';
import { NAV_H } from '../../shared/lib/motion';
import gsap, { MQ, ScrollTrigger } from '../../shared/motion/gsap';
import { PIN_ENGAGED } from '../../shared/motion/pinned/pinned-section';
import { getScroll, onScroll } from '../smooth-scroll/scroll-store';

export interface NavScrollOptions {
  /** The nav never hides while this is true (mobile menu open). */
  readonly isPinned: () => boolean;
}

interface Sticky {
  readonly eyebrow: HTMLElement;
  top: number;
  bottom: number;
  height: number;
  written: string;
}

/**
 * Extra translation of a sticky eyebrow (top: nav height) while the nav is `h` hidden (0 → 1), so
 * the stuck eyebrow rises with the bar instead of leaving a gap above it, and in-flow eyebrows stay
 * put. `top` / `bottom` are its section's edges in viewport px. Transform only: no sticky offset
 * ever changes, so nothing is laid out again.
 */
export function eyebrowShift(top: number, bottom: number, height: number, h: number): number {
  const reach = -NAV_H * h;
  const clamp = (v: number) => Math.min(0, Math.max(reach, v));
  return Math.max(clamp(top - NAV_H), clamp(NAV_H * (1 - h) - (bottom - height)));
}

/**
 * Scroll-driven nav chrome:
 * - a page-progress hairline along the bar's bottom edge (`scaleX`, scrubbed over the whole page);
 * - past the hero the bar slides away while scrolling down (`yPercent -100`, 0.4s) and returns on
 *   the way up, reading Lenis' direction from the scroll store (no scroll listener of its own). The
 *   stuck eyebrow follows it up. It stays while a pinned section holds the viewport. Motion only;
 *   geometry is measured on ScrollTrigger refresh.
 */
export function initNavScroll(nav: HTMLElement, { isPinned }: NavScrollOptions): Dispose {
  const html = document.documentElement;
  const progress = nav.querySelector<HTMLElement>('[data-nav-progress]');
  const mm = gsap.matchMedia();

  mm.add('all', () => {
    if (!progress) return;
    gsap.fromTo(progress, { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });
  });

  mm.add(MQ.motion, () => {
    const hero = document.getElementById('home');
    const stickies: Sticky[] = [...document.querySelectorAll<HTMLElement>('[data-choreo] [data-draw-eyebrow]')].map(
      (eyebrow) => ({ eyebrow, top: 0, bottom: 0, height: 0, written: '' }),
    );
    let heroEnd = 0;
    let hidden = false;
    const state = { h: 0 };

    const measure = () => {
      const y = window.scrollY;
      heroEnd = hero ? hero.getBoundingClientRect().bottom + y - NAV_H : 0;
      stickies.forEach((sticky) => {
        const section = sticky.eyebrow.closest<HTMLElement>('[data-choreo]');
        if (!section) return;
        const rect = section.getBoundingClientRect();
        sticky.top = rect.top + y;
        sticky.bottom = rect.bottom + y;
        sticky.height = sticky.eyebrow.offsetHeight;
      });
    };

    const apply = (scroll: number) => {
      const { h } = state;
      nav.style.transform = h > 0 ? `translate3d(0, ${(-100 * h).toFixed(3)}%, 0)` : '';
      stickies.forEach((sticky) => {
        const shift = h > 0 ? eyebrowShift(sticky.top - scroll, sticky.bottom - scroll, sticky.height, h) : 0;
        const css = shift ? `0 ${shift.toFixed(2)}px` : '';
        if (css !== sticky.written) sticky.eyebrow.style.translate = sticky.written = css;
      });
    };

    const tween = gsap.to(state, {
      h: 1,
      duration: 0.4,
      ease: 'smv.inOut',
      paused: true,
      onUpdate: () => apply(getScroll().scroll),
    });

    const setHidden = (next: boolean) => {
      if (next === hidden) return;
      hidden = next;
      if (next) {
        html.dataset.nav = 'hidden';
        tween.play();
      } else {
        delete html.dataset.nav;
        tween.reverse();
      }
    };

    measure();
    ScrollTrigger.addEventListener('refresh', measure);
    const stop = onScroll(({ scroll, direction, velocity }) => {
      const pastHero = scroll > heroEnd;
      // A pinned stage sticks right under the bar and its eyebrow: hiding them would open a gap.
      const docked = isPinned() || html.hasAttribute(PIN_ENGAGED);
      if (!pastHero || docked || nav.contains(document.activeElement)) setHidden(false);
      else if (direction === 1 && velocity > 0.5) setHidden(true);
      else if (direction === -1 && velocity < -0.5) setHidden(false);
      if (state.h > 0) apply(scroll);
    });

    return () => {
      stop();
      ScrollTrigger.removeEventListener('refresh', measure);
      tween.kill();
      state.h = 0;
      apply(0);
      delete html.dataset.nav;
    };
  });

  return () => mm.revert();
}
