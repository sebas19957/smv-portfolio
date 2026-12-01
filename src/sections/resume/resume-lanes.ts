import { noop, type Dispose } from '../../shared/lib/dispose';
import type { SpanLane } from './resume-steps';
import { buildTimeline, type ResumeTimeline } from './resume-timeline';

/** The timeline the server laid the chart out with: `data-now` and the span buttons' ranges. */
export function readTimeline(root: HTMLElement): ResumeTimeline {
  const ranges = (lane: SpanLane) =>
    [...root.querySelectorAll<HTMLElement>(`[data-resume-lanes] [data-span][data-lane="${lane}"]`)]
      .sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index))
      .map((span) => ({ start: Number(span.dataset.start), end: Number(span.dataset.end) }));
  return buildTimeline({ now: Number(root.dataset.now), work: ranges('work'), education: ranges('education') });
}

/** Live bindings per section root: the span buttons stay enabled while any is bound. */
const bindings = new WeakMap<HTMLElement, number>();

/**
 * Enables the chart's span buttons (`[data-resume-lanes] [data-span]`, disabled in the server
 * HTML so no-JS pages have no dead controls); a click calls `onJump` with the button's step.
 *
 * Two layouts bind them: the static mode (its matchMedia) and the pinned scene (the pinned
 * section's matchMedia). On a pinned-to-static switch the static binding can be made before the
 * pinned one is disposed, so bindings are counted per root: a dispose removes its own listeners
 * and disables the buttons only when it is the last binding left. Each dispose releases its
 * binding once, however many times it runs (an enclosing matchMedia can revert twice).
 */
export function bindSpanJumps(root: HTMLElement, onJump: (step: number) => void): Dispose {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-resume-lanes] [data-span]')];
  if (!buttons.length) return noop;
  const onClick = (event: Event) => {
    const step = Number((event.currentTarget as HTMLElement).dataset.step);
    if (Number.isInteger(step)) onJump(step);
  };

  bindings.set(root, (bindings.get(root) ?? 0) + 1);
  buttons.forEach((button) => {
    button.disabled = false;
    button.addEventListener('click', onClick);
  });

  let bound = true;
  return () => {
    if (!bound) return;
    bound = false;
    buttons.forEach((button) => button.removeEventListener('click', onClick));
    const left = (bindings.get(root) ?? 1) - 1;
    if (left > 0) {
      bindings.set(root, left);
      return;
    }
    bindings.delete(root);
    buttons.forEach((button) => {
      button.disabled = true;
    });
  };
}
