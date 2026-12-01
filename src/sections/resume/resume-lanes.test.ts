// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chartMarkup } from './resume-chart.fixture';
import { bindSpanJumps, readTimeline } from './resume-lanes';
import { fixtureTimeline } from './timeline.fixture';

describe('readTimeline', () => {
  it('rebuilds the timeline from data-now and the span ranges', () => {
    document.body.innerHTML = chartMarkup();
    expect(readTimeline(document.querySelector<HTMLElement>('[data-resume]')!)).toEqual(fixtureTimeline());
    document.body.innerHTML = '';
  });
});

describe('bindSpanJumps', () => {
  let root: HTMLElement;
  const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('[data-span]')];
  const disabled = () => buttons().map((button) => button.disabled);

  beforeEach(() => {
    document.body.innerHTML = `<div data-resume><nav data-resume-lanes>
      <button data-span data-step="1" disabled></button><button data-span data-step="3" disabled></button></nav></div>`;
    root = document.querySelector<HTMLElement>('[data-resume]')!;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('enables the span buttons and jumps to their step; dispose disables them again', () => {
    const onJump = vi.fn();
    const dispose = bindSpanJumps(root, onJump);
    const [first, last] = buttons();
    expect([first.disabled, last.disabled]).toEqual([false, false]);
    last.click();
    expect(onJump).toHaveBeenCalledWith(3);
    dispose();
    expect([first.disabled, last.disabled]).toEqual([true, true]);
    first.click();
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it('leaves span buttons outside the lanes alone', () => {
    root.insertAdjacentHTML('beforeend', '<button data-span data-step="0" disabled></button>');
    const dispose = bindSpanJumps(root, () => {});
    expect(disabled()).toEqual([false, false, true]);
    dispose();
  });

  // Pinned to static: the static binding is made before the pinned scene's is disposed.
  it('keeps the buttons enabled until the last of two bindings is disposed', () => {
    const pinned = vi.fn();
    const statics = vi.fn();
    const disposePinned = bindSpanJumps(root, pinned);
    const disposeStatic = bindSpanJumps(root, statics);
    disposePinned();
    expect(disabled()).toEqual([false, false]);
    buttons()[0].click();
    expect(pinned).not.toHaveBeenCalled();
    expect(statics).toHaveBeenCalledWith(1);
    disposeStatic();
    expect(disabled()).toEqual([true, true]);
  });

  // An enclosing matchMedia can revert a nested context (and call its disposers) more than once.
  it('releases a binding only once, however many times it is disposed', () => {
    const disposeFirst = bindSpanJumps(root, () => {});
    const disposeSecond = bindSpanJumps(root, () => {});
    disposeFirst();
    disposeFirst();
    expect(disabled()).toEqual([false, false]);
    disposeSecond();
    expect(disabled()).toEqual([true, true]);
  });
});
