import type { IntroClock } from '../../features/intro/intro';
import { decode } from '../../features/text-motion/text-motion';
import { noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { DUR, EASE, MQ, STAGGER } from '../../shared/motion/gsap';

/** Hero entrance cues, in seconds after the intro starts (the preloader's `revealed`). */
export const HERO_ENTRANCE = {
  copyAt: 0.35,
  decodeAt: 0.45,
  cardAt: 0.75,
  countAt: 0.85,
} as const;

/**
 * Hero entrance and scroll-out (markup in `HeroSection.astro` / `HeroPortrait.astro`). The name
 * plays its own treatment (`hero-name.ts`); this drives the rest:
 * - entrance (on the intro start, registered with the intro clock so early input fast-forwards it):
 *   the portrait opens from the bottom (`clip-path`) while its image settles from 1.25×, the fixed
 *   line decodes, the copy and CTAs rise one `items` stagger apart, the social strip wipes in and
 *   the status card slides in with its numbers counting;
 * - scroll-out (scrubbed, wide screens): the two name lines drift apart, the portrait parallaxes
 *   up with its card lagging behind, and the copy dims to 0.35.
 * Start states are written synchronously, before the reveal controller releases the no-flash guard.
 */
export function initHeroEntrance(intro: IntroClock): Dispose {
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  if (!hero) return noop;
  const items = gsap.utils.toArray<HTMLElement>('[data-hero-item]:not([data-hero-portrait])', hero);
  const wipe = hero.querySelector<HTMLElement>('[data-hero-wipe]');
  const rise = items.filter((item) => item !== wipe);
  const figure = hero.querySelector<HTMLElement>('[data-hero-portrait]');
  const picture = figure?.querySelector<HTMLElement>('picture') ?? null;
  const image = figure?.querySelector<HTMLElement>('img') ?? null;
  const card = figure?.querySelector<HTMLElement>('.figure__card') ?? null;
  const lamp = figure?.querySelector<HTMLElement>('[data-hero-lamp]') ?? null;
  const count = figure?.querySelector<HTMLElement>('[data-hero-count]') ?? null;
  const fixedLine = hero.querySelector<HTMLElement>('[data-hero-decode]');
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, () => {
    gsap.set(rise, { autoAlpha: 0, y: 24 });
    if (wipe) gsap.set(wipe, { clipPath: 'inset(0% 100% 0% 0%)' });
    if (figure) gsap.set(figure, { autoAlpha: 1 });
    if (picture) gsap.set(picture, { clipPath: 'inset(100% 0% 0% 0%)' });
    if (image) gsap.set(image, { scale: 1.25, transformOrigin: '50% 100%' });
    if (card) gsap.set(card, { autoAlpha: 0, x: -24 });
    if (lamp) gsap.set(lamp, { opacity: 0 });
    const decoder = fixedLine ? decode(fixedLine, { scrollTrigger: false }) : null;

    // "6+" counts up from 0, keeping its suffix (tabular figures: the width never changes).
    const finalText = count?.textContent ?? '';
    const [, digits = '', suffix = ''] = /^(\d+)(.*)$/.exec(finalText) ?? [];
    const tally = { value: 0 };
    if (count && digits) count.textContent = `0${suffix}`;

    const tl = gsap.timeline({ paused: true });
    if (picture) tl.to(picture, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.curtain, ease: EASE.inOut }, 0);
    if (image) tl.to(image, { scale: 1, duration: DUR.curtain + 0.4, ease: EASE.out }, 0);
    if (decoder) tl.call(() => decoder.play(), undefined, HERO_ENTRANCE.decodeAt);
    tl.to(rise, { autoAlpha: 1, y: 0, duration: DUR.reveal, ease: EASE.out, stagger: STAGGER.items }, HERO_ENTRANCE.copyAt);
    if (wipe) {
      tl.to(
        wipe,
        { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.reveal, ease: EASE.inOut },
        HERO_ENTRANCE.copyAt + STAGGER.items * rise.length,
      );
    }
    if (card) tl.to(card, { autoAlpha: 1, x: 0, duration: DUR.reveal, ease: EASE.out }, HERO_ENTRANCE.cardAt);
    if (count && digits) {
      tl.to(
        tally,
        {
          value: Number(digits),
          duration: 1,
          ease: 'power2.out',
          onUpdate: () => (count.textContent = `${Math.round(tally.value)}${suffix}`),
        },
        HERO_ENTRANCE.countAt,
      );
    }
    if (lamp) tl.to(lamp, { keyframes: { opacity: [0, 1, 0.2, 1] }, duration: 0.5, ease: 'none' }, HERO_ENTRANCE.countAt + 0.2);
    intro.register(tl);

    return () => {
      tl.kill();
      decoder?.dispose();
      if (count) count.textContent = finalText;
    };
  });

  // Scroll-out: scrubbed across the hero leaving the viewport.
  mm.add(MQ.wide, () => {
    const section = hero.closest<HTMLElement>('section') ?? hero;
    const lines = gsap.utils.toArray<HTMLElement>('.name__line', hero);
    const copy = [hero.querySelector<HTMLElement>('[data-hero-name]'), hero.querySelector<HTMLElement>('[data-hero-body]')].filter(
      (el): el is HTMLElement => el !== null,
    );
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
    });
    if (lines[0]) tl.to(lines[0], { xPercent: -6 }, 0);
    if (lines[1]) tl.to(lines[1], { xPercent: 6 }, 0);
    if (picture) tl.to(picture, { yPercent: -12 }, 0);
    // The card travels about half as far as the portrait: it lags behind.
    if (card && picture) tl.to(card, { y: () => -0.06 * picture.offsetHeight }, 0);
    if (copy.length) tl.to(copy, { opacity: 0.35 }, 0);
  });

  return () => mm.revert();
}
