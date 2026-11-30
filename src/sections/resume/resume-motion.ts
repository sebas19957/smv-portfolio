import { decode, revealLines, type TextMotion } from '../../features/text-motion/text-motion';
import { noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { DUR, EASE, MQ, STAGGER, ScrollTrigger } from '../../shared/motion/gsap';

export interface ResumeMotionOptions {
  /** Triggers and splits wait for this (the preloader's `revealed`); start states do not. */
  readonly ready: Promise<void>;
}

/** Cues inside an experience row's entrance, in seconds. */
const ROW = { count: 0.6, decodeAt: 0.1, roleAt: 0.15, fadeAt: 0.45, chipsAt: 0.55, chipStagger: 0.035 } as const;

/** Cues inside an education cell's reveal, in seconds. */
const EDUCATION = { rise: 40, decodeAt: 0.35 } as const;

/** Counts a zero-padded index ("03") up from zero, keeping its width. Returns the restore. */
function countUp(el: HTMLElement, tl: gsap.core.Timeline, at: number): () => void {
  const text = el.textContent ?? '';
  const value = Number.parseInt(text, 10);
  if (Number.isNaN(value)) return () => {};
  const pad = (n: number) => String(Math.round(n)).padStart(text.length, '0');
  const tally = { value: 0 };
  el.textContent = pad(0);
  tl.to(
    tally,
    {
      value,
      duration: ROW.count,
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = pad(tally.value);
      },
    },
    at,
  );
  return () => {
    el.textContent = text;
  };
}

/**
 * Resume section motion (markup in `ResumeSection.astro`, `ExperienceRow.astro`, `EducationCell.astro`):
 * - each experience row, as it enters: the index counts up, the dates, company and list labels
 *   decode, the role rises line by line, the description fades up and the chips pop one by one;
 * - the task and achievement items rise in batches, one `items` stagger apart;
 * - wide screens: the stuck meta column's progress hairline fills (`scaleY`) across its row;
 * - education cells open from the bottom (`clip-path`) with their contents rising out of the cut,
 *   and their index numbers decode.
 * Text waits with opacity only, so nothing leaves the accessibility tree. Reduced motion: final state.
 */
export function initResumeMotion({ ready }: ResumeMotionOptions): Dispose {
  const section = document.getElementById('resume');
  if (!section) return noop;
  const rows = gsap.utils.toArray<HTMLElement>('[data-experience]', section);
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, (context) => {
    const motions: TextMotion[] = [];
    const restores: Array<() => void> = [];
    let alive = true;

    const entrances = rows.map((row) => {
      const tl = gsap.timeline({ paused: true });
      const index = row.querySelector<HTMLElement>('[data-experience-index]');
      if (index) restores.push(countUp(index, tl, 0));

      gsap.utils.toArray<HTMLElement>('[data-experience-decode]', row).forEach((label, i) => {
        const decoder = decode(label, { scrollTrigger: false, after: ready });
        motions.push(decoder);
        tl.call(() => decoder.play(), undefined, ROW.decodeAt + i * STAGGER.items);
      });

      const role = row.querySelector<HTMLElement>('[data-experience-role]');
      if (role) {
        const lines = revealLines(role, { scrollTrigger: false, after: ready });
        motions.push(lines);
        tl.call(() => lines.play(), undefined, ROW.roleAt);
      }

      const fades = gsap.utils.toArray<HTMLElement>('[data-experience-fade]', row);
      if (fades.length) {
        gsap.set(fades, { opacity: 0, y: 16 });
        tl.to(fades, { opacity: 1, y: 0, duration: DUR.reveal, ease: EASE.out }, ROW.fadeAt);
      }

      const chips = [...(row.querySelector('[data-experience-chips]')?.children ?? [])];
      if (chips.length) {
        gsap.set(chips, { opacity: 0, scale: 0.8 });
        tl.to(chips, { opacity: 1, scale: 1, duration: DUR.base, ease: EASE.out, stagger: ROW.chipStagger }, ROW.chipsAt);
      }
      return { row, tl };
    });

    const items = gsap.utils.toArray<HTMLElement>('[data-experience-item]', section);
    gsap.set(items, { opacity: 0, y: 16 });

    const education = gsap.utils.toArray<HTMLElement>('[data-education]', section).map((cell) => {
      const index = cell.querySelector<HTMLElement>('[data-education-index]');
      const decoder = index ? decode(index, { scrollTrigger: false, after: ready }) : null;
      if (decoder) motions.push(decoder);
      gsap.set(cell, { clipPath: 'inset(100% -1px -1px -1px)' });
      gsap.set(cell.children, { y: EDUCATION.rise });
      const tl = gsap.timeline({ paused: true });
      tl.to(cell, { clipPath: 'inset(0% -1px -1px -1px)', duration: DUR.reveal, ease: EASE.inOut, clearProps: 'clipPath' }, 0);
      tl.to(cell.children, { y: 0, duration: DUR.curtain, ease: EASE.out, stagger: 0.04, clearProps: 'transform' }, 0);
      if (decoder) tl.call(() => decoder.play(), undefined, EDUCATION.decodeAt);
      return { cell, tl };
    });

    void ready.then(() => {
      if (!alive) return;
      context.add(() => {
        entrances.forEach(({ row, tl }) =>
          ScrollTrigger.create({ trigger: row, start: 'top 80%', once: true, onEnter: () => void tl.play() }),
        );
        ScrollTrigger.batch(items, {
          start: 'top 90%',
          once: true,
          onEnter: (batch) =>
            void gsap.to(batch, { opacity: 1, y: 0, duration: DUR.reveal, ease: EASE.out, stagger: STAGGER.items, clearProps: 'opacity,transform' }),
        });
        ScrollTrigger.batch(
          education.map(({ cell }) => cell),
          {
            start: 'top 88%',
            once: true,
            onEnter: (batch) =>
              batch.forEach((cell, i) => education.find((entry) => entry.cell === cell)?.tl.delay(i * STAGGER.items).play()),
          },
        );
      });
    });

    return () => {
      alive = false;
      entrances.forEach(({ tl }) => tl.kill());
      education.forEach(({ tl }) => tl.kill());
      motions.forEach((motion) => motion.dispose());
      restores.forEach((restore) => restore());
    };
  });

  // The stuck meta column's progress hairline (sticky only exists on wide screens).
  mm.add(MQ.wide, () => {
    rows.forEach((row) => {
      const progress = row.querySelector<HTMLElement>('[data-experience-progress]');
      if (!progress) return;
      gsap.fromTo(
        progress,
        { scaleY: 0 },
        { scaleY: 1, ease: 'none', scrollTrigger: { trigger: row, start: 'top center', end: 'bottom center', scrub: true } },
      );
    });
  });

  return () => mm.revert();
}
