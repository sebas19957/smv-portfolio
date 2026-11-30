import type { Dispose } from '../../shared/lib/dispose';
import gsap, { EASE, MQ } from '../../shared/motion/gsap';

/** The curtain's wipe before navigating, in seconds. */
export const CURTAIN_WIPE = 0.6;

/**
 * Locale switch curtain: a click on `[data-locale-link]` (plain left click, other locale) covers the
 * page with the preloader's blueprint panel wiping up from the bottom, then navigates. The link's
 * href is read at that moment, so the section hash the nav adds on click is kept. The next page's
 * preloader runs in quick mode (the visit is no longer the first of the session), so the switch
 * reads as one motion. A page restored from the back/forward cache drops the curtain.
 */
export function initLocaleCurtain(): Dispose {
  const curtain = document.querySelector<HTMLElement>('[data-locale-curtain]');
  if (!curtain) return () => {};
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, () => {
    const controller = new AbortController();
    let tween: gsap.core.Tween | null = null;

    const reset = () => {
      tween?.kill();
      tween = null;
      curtain.hidden = true;
      gsap.set(curtain, { clearProps: 'clipPath' });
    };

    document.addEventListener(
      'click',
      (event) => {
        const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[data-locale-link]');
        if (!link || event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (link.getAttribute('aria-current') === 'true' || tween) return;
        event.preventDefault();
        curtain.hidden = false;
        tween = gsap.fromTo(
          curtain,
          { clipPath: 'inset(100% 0% 0% 0%)' },
          { clipPath: 'inset(0% 0% 0% 0%)', duration: CURTAIN_WIPE, ease: EASE.inOut, onComplete: () => location.assign(link.href) },
        );
      },
      { signal: controller.signal },
    );
    window.addEventListener('pageshow', (event) => event.persisted && reset(), { signal: controller.signal });

    return () => {
      controller.abort();
      reset();
    };
  });

  return () => mm.revert();
}
