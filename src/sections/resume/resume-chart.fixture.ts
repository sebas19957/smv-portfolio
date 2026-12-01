import type { DurationCopy } from '../../i18n/types';
import gsap from '../../shared/motion/gsap';
import { percent } from './resume-markup';
import type { SpanLane } from './resume-steps';
import { rulerTicks, yearLabels, type TimelineSpan } from './resume-timeline';
import { fixtureTimeline } from './timeline.fixture';

/** Test support for the pinned chart and scene: the Task 8 chart contract, laid out as at 1440x900. */

export const NOW_TEXT = 'Now';
/** The English duration labels (`timeline.duration`), as the server puts them on `[data-resume]`. */
export const DURATION_COPY: DurationCopy = { year: '{n} yr', years: '{n} yrs', month: '{n} mo', months: '{n} mo' };
/** `[data-chart-axis]` width at 1440x900. */
export const AXIS_WIDTH = 1106;
/** Every span label's width. */
export const LABEL_WIDTH = 80;
/** Span label heights: their line heights in `ResumeChart.astro`. */
export const LABEL_HEIGHT = { work: 15, education: 12 } as const;
export const SHORT: Record<SpanLane, readonly string[]> = {
  work: ['Home Power', 'Mercadeo Virtual', 'Atlas Global'],
  education: ['Systems Engineering', 'NestJS', 'React · Next'],
};
export const DURATION: Record<SpanLane, readonly string[]> = {
  work: ['1 yr 7 mo', '4 yrs', '11 mo'],
  education: ['9 yrs', '1 yr', '1 yr'],
};

const place = (span: Pick<TimelineSpan, 'left' | 'width'>) => `left: ${percent(span.left)}; width: ${percent(span.width)};`;

const dimension = (lane: SpanLane, span: TimelineSpan, index: number) => `
  <div style="${place(span)}" aria-hidden="true" data-dim data-lane="${lane}" data-index="${index}">
    <i data-dim-ext></i><i data-dim-ext></i><i data-dim-line></i>
    <svg viewBox="0 0 9 7" data-dim-arrow><path d="M0 3.5 9 .6 9 6.4Z"></path></svg>
    <svg viewBox="0 0 9 7" data-dim-arrow><path d="M9 3.5 0 .6 0 6.4Z"></path></svg>
    <span data-dim-label>${DURATION[lane][index]}</span>
  </div>`;

const spanButton = (lane: SpanLane, span: TimelineSpan, index: number, step: number) => `
  <button type="button" style="${place(span)}" aria-label="Go to ${SHORT[lane][index]}" disabled data-span data-lane="${lane}" data-index="${index}" data-step="${step}" data-start="${span.start}" data-end="${span.end}" data-row="${span.row}"><i data-span-hatch></i><i data-span-fill></i><span aria-hidden="true" data-span-label>${SHORT[lane][index]}</span></button>`;

/**
 * The chart, HUD and stage of `ResumeSection.astro`, trimmed to what the pinned scene reads and writes.
 * `panels` (the panels list, `resume-panels.fixture.ts`) goes in the stage after the chart.
 */
export function chartMarkup(panels = ''): string {
  const timeline = fixtureTimeline();
  const educationStep = timeline.work.length;
  return `
  <div data-resume data-pin-track data-now="${timeline.now}" data-now-text="${NOW_TEXT}" data-duration='${JSON.stringify(DURATION_COPY)}'>
    <div data-pin-stage>
      <div aria-hidden="true" data-resume-hud>
        <p><b data-hud-decode>03</b> <span data-hud-decode>Experience · Education</span></p>
        <p><span data-hud-decode>Scale · 1 tick = 1 month</span></p>
        <p data-resume-hint><i></i><span data-hud-decode>Scroll</span></p>
      </div>
      <div data-resume-chart>
        <div aria-hidden="true" data-gutter>
          <span data-gutter-label>Time</span>
          <span data-gutter-label>Work · 03</span>
          <span data-gutter-label>Edu · 03</span>
        </div>
        <div data-chart-axis>
          <div aria-hidden="true" data-ruler>
            <span data-now-label>${NOW_TEXT}</span>
            <i data-ruler-base></i>
            ${rulerTicks(timeline).map((tick) => `<i style="left: ${percent(tick.x)};" data-ruler-tick data-kind="${tick.kind}"></i>`).join('')}
            ${yearLabels(timeline).map((year) => `<span style="left: ${percent(year.x)};" data-year-label data-year="${year.year}">${year.year}</span>`).join('')}
          </div>
          <div aria-hidden="true" data-dims>
            ${timeline.work.map((span, i) => dimension('work', span, i)).join('')}
            ${timeline.education.map((span, k) => dimension('education', span, k)).join('')}
          </div>
          <nav aria-label="Timeline" data-resume-lanes>
            <div role="group" aria-label="Experience">${timeline.work.map((span, i) => spanButton('work', span, i, i)).join('')}</div>
            <div role="group" aria-label="Education">${timeline.education.map((span, k) => spanButton('education', span, k, educationStep)).join('')}</div>
          </nav>
          <div aria-hidden="true" data-playhead>
            <i data-playhead-line></i>
            <span data-playhead-tag>${NOW_TEXT}</span>
            <svg viewBox="0 0 25 25" data-playhead-cross><circle cx="12.5" cy="12.5" r="6"></circle></svg>
          </div>
        </div>
      </div>
      ${panels}
    </div>
  </div>`;
}

/**
 * happy-dom has no layout: the sizes the chart measures at 1440x900. The work lane's spans sit at
 * 92px (26px tall), the education rows at 130px and 150px (14px tall); each label is `LABEL_WIDTH`
 * wide and `LABEL_HEIGHT` tall.
 */
export function stubChartLayout(root: HTMLElement, axisWidth = AXIS_WIDTH): void {
  const define = (el: Element, props: Record<string, number>) => {
    for (const [key, value] of Object.entries(props)) Object.defineProperty(el, key, { configurable: true, value });
  };
  define(root.querySelector('[data-chart-axis]')!, { clientWidth: axisWidth });
  for (const span of root.querySelectorAll<HTMLElement>('[data-resume-lanes] [data-span]')) {
    const work = span.dataset.lane === 'work';
    define(span, { offsetTop: work ? 92 : span.dataset.row === '1' ? 150 : 130, offsetHeight: work ? 26 : 14 });
    const label = span.querySelector('[data-span-label]');
    if (label) define(label, { offsetWidth: LABEL_WIDTH, offsetHeight: LABEL_HEIGHT[work ? 'work' : 'education'] });
  }
}

/** Inline properties of `node`, custom properties and the server's `left`/`width` placement excepted. */
export function inlineProps(node: HTMLElement): string[] {
  const server = node.matches('[data-span], [data-dim], [data-ruler-tick], [data-year-label]') ? ['left', 'width'] : [];
  return Array.from({ length: node.style.length }, (_, i) => node.style.item(i)).filter((prop) => !prop.startsWith('--') && !server.includes(prop));
}

/** Text with whitespace collapsed (GSAP's transform parsing moves whitespace nodes in happy-dom). */
export function collapsed(node: Element): string {
  return (node.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The animation of `animation`'s branch that hangs from the global timeline. */
function topOf(animation: gsap.core.Animation): gsap.core.Animation {
  let node = animation;
  while (node.parent && node.parent !== gsap.globalTimeline) node = node.parent;
  return node;
}

/** When `animation` ends on the global timeline (GSAP's `globalTime`, which its types omit). */
function globalEnd(animation: gsap.core.Animation): number {
  let time = animation.totalDuration();
  for (let node: gsap.core.Animation | undefined = animation; node; node = node.parent ?? undefined) {
    time = node.startTime() + time / (Math.abs(node.timeScale()) || 1);
  }
  return time;
}

/**
 * Plays every running tween to its end in the order the ends fall, as time would (so a fade that ends
 * later wins over a set that came first), then ends their timelines. Paused branches (an intro not
 * started, an idle `quickTo`) are left alone, finished tweens are not replayed (that would fire their
 * callbacks again), and what the callbacks start is played out too.
 */
export function playOut(): void {
  for (let pass = 0; pass < 10; pass++) {
    const running = (animation: gsap.core.Animation) => animation.progress() < 1 && !topOf(animation).paused();
    const tweens = gsap.globalTimeline.getChildren(true, true, false).filter(running);
    const timelines = gsap.globalTimeline.getChildren(false, false, true).filter(running);
    if (!tweens.length && !timelines.length) return;
    tweens
      .map((tween) => ({ tween, end: globalEnd(tween) }))
      .sort((a, b) => a.end - b.end)
      .forEach(({ tween }) => {
        if (tween.progress() < 1) tween.progress(1);
      });
    timelines.forEach((timeline) => timeline.progress(1));
  }
}

/** Runs every animation still on the global timeline to its end, paused ones included: after a dispose, nothing may be left to write. */
export function finishAll(): void {
  gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(1));
}
