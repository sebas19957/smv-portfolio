import { replayDecode, settleDecode } from '../../features/text-motion/text-motion';
import type { DurationCopy } from '../../i18n/types';
import { keepStyleAttributes } from '../../shared/lib/inline-style';
import { detachedContext, ownIn } from '../../shared/motion/detached-context';
import gsap, { EASE, ScrollTrigger } from '../../shared/motion/gsap';
import type { PinnedControls, PinnedScene } from '../../shared/motion/pinned/pinned-section';
import type { StepPosition } from '../../shared/motion/pinned/step-model';
import { createResumeChart, type ResumeChart } from './resume-chart';
import { bindSpanJumps } from './resume-lanes';
import { decodeDuration, WIPE } from './resume-motion-values';
import { createResumePanels, type ResumePanels } from './resume-panels';
import { activeDimension, playheadFrame } from './resume-steps';
import type { ResumeTimeline } from './resume-timeline';

/** Intro speed-up once the pin has started under a still-running intro (as Skills). */
const INTRO_HURRY = 2.2;
/** The intro plays once the section's top is above this share of the viewport. */
const INTRO_ENTER = 0.85;
/**
 * Intro beats, in seconds. The last span's wipe ends at 0.45 + 5 · 0.08 + 0.9 = 1.75s (Skills runs
 * 1.8s); the dimensions wait for the live cue, once the crosshair has started to land.
 */
const INTRO = {
  base: { at: 0, duration: 1.1 },
  ticks: { at: 0.2, duration: 0.5, stagger: 0.005 },
  texts: { at: 0.25, stagger: 0.04 },
  spans: { at: 0.45, duration: 0.9, stagger: 0.08 },
  line: { at: 0.6, duration: 0.8 },
  cross: { at: 0.8, duration: 0.9 },
  live: 0.85,
  tag: { at: 0.9, duration: 0.5 },
} as const;

/**
 * Builds the chart, the panels and the span jumps, in that order. A step that throws disposes the
 * ones built before it, in reverse, reverting `ctx` where the scene's `dispose` does (after the
 * panels, before the chart), then rethrows: the controller leaves the section unpinned, with the
 * server markup and its buttons as the server sent them.
 */
function buildParts(root: HTMLElement, ctx: gsap.Context, timeline: ResumeTimeline, labels: DurationCopy, controls: PinnedControls) {
  let chart: ResumeChart | null = null;
  let panels: ResumePanels | null = null;
  try {
    chart = createResumeChart(root, ctx, timeline);
    panels = createResumePanels(root, ctx, labels);
    // Ref-counted with the static mode's binding: disposing this one never disables buttons that one owns.
    const jumps = bindSpanJumps(root, (step) => controls.scrollToStep(step));
    return { chart, panels, jumps };
  } catch (error) {
    panels?.dispose();
    ctx.revert();
    chart?.dispose();
    throw error;
  }
}

export interface ResumeSceneOptions {
  /** Triggers arm once this resolves (the preloader's `revealed`); start states do not wait. */
  readonly ready: Promise<void>;
  readonly timeline: ResumeTimeline;
  /** The pinned steps' weights (`resumeStepWeights`), as given to `mountPinnedSection`. */
  readonly weights: readonly number[];
}

/**
 * The pinned Resume scene (mounted by `mountPinnedSection`): each scrubbed position becomes a playhead
 * frame (`playheadFrame`) that the chart draws, and the active span's dimension line draws in. The step's
 * panel swaps in and reads its lists (or lights the education cards) from the same frame. The span
 * buttons jump to their step. The intro assembles the chart once the preloader has revealed the page
 * and the section comes into view: the ruler base and ticks draw, the HUD, gutter and year texts decode,
 * the spans wipe in, the playhead and its crosshair land, then the tag. Dimensions and panels wait for
 * its live cue, which redraws the last frame so the active ones show without waiting for a scroll.
 *
 * Every tween, including the ones started later from scroll, is recorded in one detached context
 * (`detachedContext`, `ownIn`). `dispose` (a mode switch) reverts it, clears what forgotten tweens and
 * direct writes left, and writes every emptied text back: the static layout gets the server markup.
 */
export function createResumeScene(root: HTMLElement, controls: PinnedControls, options: ResumeSceneOptions): PinnedScene {
  const { timeline, weights } = options;
  // The labels the server formatted the spans with: the panels count each span up in them. Read
  // before anything is created, so a page without them fails to mount with nothing to undo.
  const labels = JSON.parse(root.dataset.duration ?? 'null') as DurationCopy | null;
  if (!labels) throw new Error('[resume] the section has no data-duration labels');
  const q = (selector: string) => root.querySelector<HTMLElement>(selector);
  const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const ctx = detachedContext(root);
  const own = ownIn(ctx);
  const { chart, panels, jumps } = buildParts(root, ctx, timeline, labels, controls);

  const base = q('[data-ruler] [data-ruler-base]');
  const ticks = qa('[data-ruler] [data-ruler-tick]');
  const spans = qa('[data-resume-lanes] [data-span]');
  const line = q('[data-playhead] [data-playhead-line]');
  const cross = q('[data-playhead] [data-playhead-cross]');
  const tag = q('[data-playhead] [data-playhead-tag]');
  const drawn = [base, ...ticks, line, cross].filter((el) => el !== null);
  const wiped = [...spans, tag].filter((el) => el !== null);
  // Recorded before the start states: ticks and spans keep their server placement, byte for byte.
  const restoreStyles = keepStyleAttributes([...drawn, ...wiped]);
  // Decode targets, each a single text node. Recorded before the intro empties them: it decodes each
  // back to its recorded text (decoding the emptied one would end on nothing), and dispose writes it back.
  const texts = [...qa('[data-resume-hud] [data-hud-decode]'), ...qa('[data-gutter] [data-gutter-label]'), ...qa('[data-ruler] [data-year-label]')];
  const recorded = new Map(texts.map((el) => [el, el.textContent ?? '']));

  let alive = true;
  let armed = false;
  let hurried = false;
  /** Set by the intro's live cue: from then on the active span's dimension shows. */
  let live = false;
  /** The last scrubbed position: the live cue redraws it. */
  let lastPosition: StepPosition = { step: 0, localProgress: 0 };
  /** The step whose panel is shown; −1 before the live cue. */
  let shown = -1;

  /** Draws the last scrubbed position. */
  function draw(): void {
    const frame = playheadFrame(lastPosition, timeline, weights, EASE.inOut);
    chart.render(frame);
    if (!live) return;
    chart.showDimension(activeDimension(frame));
    if (lastPosition.step !== shown) {
      shown = lastPosition.step;
      panels.show(shown);
    }
    panels.read(frame);
  }

  // ---------- Intro ----------
  let intro!: gsap.core.Timeline;
  own(() => {
    if (base) gsap.set(base, { scaleX: 0 });
    if (ticks.length) gsap.set(ticks, { scaleY: 0 });
    if (spans.length) gsap.set(spans, { clipPath: WIPE.hidden });
    if (line) gsap.set(line, { scaleY: 0 });
    if (cross) gsap.set(cross, { scale: 0, rotation: -90, transformOrigin: '50% 50%' });
    if (tag) gsap.set(tag, { clipPath: WIPE.hidden });
    texts.forEach((el) => {
      el.textContent = '';
    });

    intro = gsap.timeline({ paused: true });
    // The draws clear their transform once done (identity by then), while the chart is shown: dispose
    // then has nothing to clear on them under a display:none chart (swipe), where clearing a transform
    // makes GSAP re-parse it by moving the element under <html> and back.
    if (base) intro.to(base, { scaleX: 1, duration: INTRO.base.duration, ease: EASE.inOut, clearProps: 'transform' }, INTRO.base.at);
    if (ticks.length) {
      const { at, duration, stagger } = INTRO.ticks;
      intro.to(ticks, { scaleY: 1, duration, ease: EASE.out, stagger, clearProps: 'transform' }, at);
    }
    texts.forEach((el, i) => {
      const text = recorded.get(el) ?? '';
      // The text was emptied above: decode to the recorded one, never to the (empty) current one.
      intro.call(() => own(() => replayDecode(el, text, { duration: decodeDuration(text) })), undefined, INTRO.texts.at + i * INTRO.texts.stagger);
    });
    // The wipe is cleared once done: an inline clip-path would cut the focus ring and a riding label.
    if (spans.length) {
      const { at, duration, stagger } = INTRO.spans;
      intro.to(spans, { clipPath: WIPE.shown, duration, ease: EASE.inOut, stagger, clearProps: 'clipPath' }, at);
    }
    if (line) intro.to(line, { scaleY: 1, duration: INTRO.line.duration, ease: EASE.inOut, clearProps: 'transform' }, INTRO.line.at);
    // Not the crosshair: by then its transform carries the lane offset the chart glides it to.
    if (cross) intro.to(cross, { scale: 1, rotation: 0, duration: INTRO.cross.duration, ease: EASE.out }, INTRO.cross.at);
    intro.call(
      () => {
        live = true;
        draw();
      },
      undefined,
      INTRO.live,
    );
    if (tag) intro.to(tag, { clipPath: WIPE.shown, duration: INTRO.tag.duration, ease: EASE.inOut, clearProps: 'clipPath' }, INTRO.tag.at);
  });

  void options.ready.then(() => {
    if (!alive) return;
    armed = true;
    own(() => {
      // The section root is the pin track.
      ScrollTrigger.create({ trigger: root, start: `top ${INTRO_ENTER * 100}%`, once: true, onEnter: () => intro.play() });
    });
    // Made with the section already past its start (a switch back to the pin with it in view), a once
    // trigger fires only on the next scroll: the chart must not wait unassembled for it.
    if (root.getBoundingClientRect().top <= window.innerHeight * INTRO_ENTER) intro.play();
  });

  return {
    render(progress, position) {
      lastPosition = position;
      draw();
      // Scrolled into the pin before the intro finished: let it catch up.
      if (armed && !hurried && progress > 0 && intro.progress() < 1) {
        hurried = true;
        intro.timeScale(INTRO_HURRY).play();
      }
    },
    measure() {
      chart.measure();
      panels.measure();
    },
    dispose() {
      alive = false;
      live = false;
      shown = -1;
      jumps();
      // Before the revert: the panels kill and forget their tweens, so the revert cannot render their
      // counts and decodes at the start over the texts the panels write back.
      panels.dispose();
      ctx.revert();
      intro.kill();
      // After the revert, which fires the decodes at their start: the chart writes its texts back last.
      chart.dispose();
      // The revert skipped the start states and tweens pruned from the context: no inline style may outlive the mode.
      // Transforms only where one is still inline (a draw cut short, a start state pruned): the finished
      // draws cleared theirs, and clearing one re-parents the element under a display:none chart.
      const transformed = drawn.filter((el) => el.style.transform !== '');
      if (transformed.length) gsap.set(transformed, { clearProps: 'transform,transformOrigin' });
      gsap.set(wiped, { clearProps: 'clipPath' });
      restoreStyles();
      recorded.forEach((text, el) => {
        settleDecode(el);
        el.textContent = text;
      });
    },
  };
}
