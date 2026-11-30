import type { Dispose } from '../../shared/lib/dispose';
import gsap, { DUR, EASE, MQ, STAGGER, ScrollTrigger } from '../../shared/motion/gsap';
import { decode, revealChars, revealLines, type TextMotion } from '../text-motion/text-motion';

/** Block reveal presets (fade + 24px rise, no blur). */
export const REVEAL_FROM: gsap.TweenVars = { autoAlpha: 0, y: 24 };
export const REVEAL_TO: gsap.TweenVars = {
  autoAlpha: 1,
  y: 0,
  duration: DUR.reveal,
  ease: EASE.out,
  overwrite: true,
  clearProps: 'all',
};

const { autoAlpha: _autoAlpha, ...REVEAL_MOTION } = REVEAL_FROM;
const HEADING_REVEAL_FROM: gsap.TweenVars = { ...REVEAL_MOTION, opacity: 0 };

/**
 * Start state of a reveal target. Headings wait with opacity only (no `visibility: hidden`): they
 * look the same, but stay in the accessibility tree, so the page outline is complete for assistive
 * tech before they scroll into view. Everything else keeps autoAlpha, out of the tab order.
 */
export function revealFrom(el: Element): gsap.TweenVars {
  return /^H[1-6]$/.test(el.tagName) ? HEADING_REVEAL_FROM : REVEAL_FROM;
}

declare global {
  interface Window {
    __motionFailsafe?: number;
  }
}

export interface RevealOptions {
  /** Triggers and text splits wait for this (the preloader's `revealed`); start states do not. */
  readonly ready: Promise<void>;
}

/**
 * Section choreography: every `[data-choreo]` section is drawn like a plan when it enters:
 * 1. the full-bleed rule draws left → right and the sticky eyebrow's band wipes in with it;
 * 2. the frame crosshairs register (rotate 90° → 0°, scale 0 → 1);
 * 3. the eyebrow's mono labels decode;
 * 4. its `h2.heading-xl` rises letter by letter out of masked lines, then the accent word's color wipes in;
 * 5. its `.lead` paragraphs rise line by line.
 */
function choreograph(section: HTMLElement, ready: Promise<void>, motions: TextMotion[]): gsap.core.Timeline {
  const rule = section.querySelector<HTMLElement>('[data-draw-rule]');
  const ticks = section.querySelectorAll<HTMLElement>('[data-draw-tick]');
  const eyebrow = section.querySelector<HTMLElement>('[data-draw-eyebrow]');
  const labels = eyebrow ? [...eyebrow.querySelectorAll<HTMLElement>('p')] : [];

  if (rule) gsap.set(rule, { scaleX: 0 });
  if (ticks.length) gsap.set(ticks, { rotate: 90, scale: 0 });
  if (eyebrow) gsap.set(eyebrow, { clipPath: 'inset(0% 100% 0% 0%)' });
  const decoders = labels.map((label) => decode(label, { scrollTrigger: false, after: ready }));
  motions.push(...decoders);

  const tl = gsap.timeline({ paused: true });
  if (rule) tl.to(rule, { scaleX: 1, duration: DUR.reveal, ease: EASE.inOut, clearProps: 'transform' }, 0);
  if (eyebrow) tl.to(eyebrow, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.reveal, ease: EASE.inOut, clearProps: 'clipPath' }, 0);
  if (ticks.length) {
    tl.to(ticks, { rotate: 0, scale: 1, duration: DUR.base, ease: EASE.out, stagger: STAGGER.items, clearProps: 'transform' }, 0.3);
  }
  decoders.forEach((decoder, i) => tl.call(() => decoder.play(), undefined, 0.35 + i * STAGGER.items));

  section.querySelectorAll<HTMLElement>('h2.heading-xl[data-reveal]').forEach((heading) => {
    motions.push(revealChars(heading, { after: ready }));
  });
  section.querySelectorAll<HTMLElement>('.lead[data-reveal]').forEach((lead) => {
    motions.push(revealLines(lead, { after: ready, scrollTrigger: { start: 'top 88%' } }));
  });
  return tl;
}

/**
 * Scroll reveals:
 * - `[data-choreo]` sections: the construction sequence above, once, at `top 88%`;
 * - `[data-reveal]` blocks fade and rise 24px at `top 85%`;
 * - `[data-reveal-group]` grids reveal in batches (`ScrollTrigger.batch`) one `items` stagger apart.
 * Start states are applied right away and the CSS no-flash guard released; the triggers (and the
 * text splits, which also wait for the web fonts) only arm once `ready` resolves, so nothing plays
 * under the preloader.
 */
export function initReveals({ ready }: RevealOptions): Dispose {
  const html = document.documentElement;
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, (context) => {
    const motions: TextMotion[] = [];
    let alive = true;

    const sections = gsap.utils.toArray<HTMLElement>('[data-choreo]');
    const choreos = sections.map((section) => ({ section, tl: choreograph(section, ready, motions) }));
    const textTargets = new Set(
      sections.flatMap((section) => [...section.querySelectorAll('h2.heading-xl[data-reveal], .lead[data-reveal]')]),
    );

    const blocks = gsap.utils
      .toArray<HTMLElement>('[data-reveal]:not([data-reveal-group] [data-reveal])')
      .filter((el) => !textTargets.has(el));
    blocks.forEach((el) => gsap.set(el, revealFrom(el)));

    const groups = gsap.utils.toArray<HTMLElement>('[data-reveal-group]').map((group) => {
      const items = [...group.querySelectorAll<HTMLElement>('[data-reveal]')];
      gsap.set(items, REVEAL_FROM);
      return items;
    });

    void ready.then(() => {
      if (!alive) return;
      context.add(() => {
        choreos.forEach(({ section, tl }) =>
          ScrollTrigger.create({ trigger: section, start: 'top 88%', once: true, onEnter: () => void tl.play() }),
        );
        blocks.forEach((el) =>
          ScrollTrigger.create({ trigger: el, start: 'top 85%', once: true, onEnter: () => void gsap.to(el, REVEAL_TO) }),
        );
        groups.forEach((items) => {
          if (!items.length) return;
          ScrollTrigger.batch(items, {
            start: 'top 88%',
            once: true,
            onEnter: (batch) => void gsap.to(batch, { ...REVEAL_TO, stagger: STAGGER.items }),
          });
        });
      });
    });

    return () => {
      alive = false;
      motions.forEach((motion) => motion.dispose());
    };
  });

  // Start states are now inline: release the CSS guard and cancel the fail-safe.
  html.classList.add('motion-ready');
  if (window.__motionFailsafe) window.clearTimeout(window.__motionFailsafe);

  return () => mm.revert();
}
