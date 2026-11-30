import { decode, scrubHighlight, type TextMotion } from '../../features/text-motion/text-motion';
import { noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { DUR, EASE, MQ, STAGGER, ScrollTrigger } from '../../shared/motion/gsap';

export interface AboutMotionOptions {
  /** Triggers and splits wait for this (the preloader's `revealed`); start states do not. */
  readonly ready: Promise<void>;
}

/** Portrait: the image sits enlarged inside its frame so it can drift ±8% without showing an edge. */
const PORTRAIT = { scale: 1.18, from: 1.4, drift: 8 } as const;

/**
 * About section motion (markup in `AboutSection.astro`):
 * - the statement's words brighten as it scrolls through (`scrubHighlight`);
 * - the mono role and languages lines decode;
 * - the portrait opens from the bottom (`clip-path`) while its image settles, the frame's corner
 *   crosshairs register (rotate 90° → 0°, scale 0 → 1), then the image drifts from -8% to 8% inside
 *   the (sticky, on wide screens) frame, scrubbed across the section.
 * Reduced motion: everything in its final state.
 */
export function initAboutMotion({ ready }: AboutMotionOptions): Dispose {
  const about = document.querySelector<HTMLElement>('[data-about]');
  if (!about) return noop;
  const statement = about.querySelector<HTMLElement>('[data-about-statement]');
  const labels = gsap.utils.toArray<HTMLElement>('[data-about-decode]', about);
  const figure = about.querySelector<HTMLElement>('[data-about-portrait]');
  const picture = figure?.querySelector<HTMLElement>('picture') ?? null;
  const image = figure?.querySelector<HTMLElement>('img') ?? null;
  const marks = figure ? gsap.utils.toArray<HTMLElement>('.media-frame__mark', figure) : [];
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, (context) => {
    const motions: TextMotion[] = labels.map((label) => decode(label, { after: ready }));
    if (statement) motions.push(scrubHighlight(statement, { after: ready }));
    let alive = true;

    if (picture) gsap.set(picture, { clipPath: 'inset(100% 0% 0% 0%)' });
    if (image) gsap.set(image, { scale: PORTRAIT.from, yPercent: -PORTRAIT.drift });
    if (marks.length) gsap.set(marks, { rotate: 90, scale: 0 });

    const entrance = gsap.timeline({ paused: true });
    if (picture) entrance.to(picture, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.curtain, ease: EASE.inOut }, 0);
    if (image) entrance.to(image, { scale: PORTRAIT.scale, duration: DUR.curtain + 0.4, ease: EASE.out }, 0);
    if (marks.length) {
      entrance.to(marks, { rotate: 0, scale: 1, duration: DUR.base, ease: EASE.out, stagger: STAGGER.items }, 0.35);
    }

    void ready.then(() => {
      if (!alive || !figure) return;
      context.add(() => {
        ScrollTrigger.create({ trigger: figure, start: 'top 80%', once: true, onEnter: () => void entrance.play() });
        if (image) {
          gsap.to(image, {
            yPercent: PORTRAIT.drift,
            ease: 'none',
            scrollTrigger: { trigger: about, start: 'top bottom', end: 'bottom top', scrub: true },
          });
        }
      });
    });

    return () => {
      alive = false;
      entrance.kill();
      motions.forEach((motion) => motion.dispose());
    };
  });

  return () => mm.revert();
}
