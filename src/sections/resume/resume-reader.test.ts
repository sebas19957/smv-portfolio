// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap from '../../shared/motion/gsap';
import { listFrame, panOffset, splitReading, type ListMetrics } from './reading-list';
import { chartMarkup, finishAll, playOut } from './resume-chart.fixture';
import { CHIP_LAYOUT, LIST_LAYOUT, markupSnapshot, panelsMarkup, stubPanelLayout } from './resume-panels.fixture';
import { createJobReader, type JobReader } from './resume-reader';

/** Job 0 of the fixture: 3 duties, then 2 achievements (the second holds the figure 30). */
const DUTIES: ListMetrics = { tops: [0, 60, 120], track: LIST_LAYOUT.track, window: LIST_LAYOUT.window };

describe('createJobReader', () => {
  let panel: HTMLElement;
  let ctx: gsap.Context;
  let reader: JobReader;
  let disposed = false;

  const all = (selector: string) => [...panel.querySelectorAll<HTMLElement>(selector)];
  const el = (selector: string) => panel.querySelector<HTMLElement>(selector)!;
  const states = (kind: string) => all(`[data-list="${kind}"] [data-list-item]`).map((item) => item.dataset.state ?? '');
  const counter = (kind: string) => el(`[data-list="${kind}"] [data-list-current]`).textContent;

  beforeEach(() => {
    document.body.innerHTML = chartMarkup(panelsMarkup());
    const root = document.querySelector<HTMLElement>('[data-resume]')!;
    stubPanelLayout(root);
    panel = root.querySelector<HTMLElement>('[data-resume-panel="0"]')!;
    ctx = detachedContext(root);
    reader = createJobReader(panel, ctx);
    reader.measure();
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) {
      reader.dispose();
      ctx.revert();
    }
    finishAll();
    document.body.innerHTML = '';
  });

  it('marks the current duty and counts it', () => {
    reader.set(0);
    expect(states('duties')).toEqual(['current', '', '']);
    expect(counter('duties')).toBe('01');
    expect(counter('achievements')).toBe('00');
  });

  it('moves the duties track through its window', () => {
    reader.set(0.5);
    expect(states('duties')).toEqual(['past', 'past', 'current']);
    const offset = listFrame(splitReading(0.5, 3, 2).duties, DUTIES).offset;
    expect(offset).toBe(92);
    expect(el('[data-list="duties"] [data-list-track]').style.transform).toContain(`${-offset}px`);
    // The stack pans with the whole job's reading.
    expect(el('[data-chip-track]').style.transform).toContain(`${-panOffset(0.5, CHIP_LAYOUT.content, CHIP_LAYOUT.window)}px`);
    expect(el('[data-chip-track]').style.transform).toContain('-30px');
  });

  it('reads the achievements after the duties and counts a figure when its line becomes current', () => {
    reader.set(0);
    reader.set(1);
    expect(states('duties')).toEqual(['past', 'past', 'past']);
    expect(counter('duties')).toBe('03');
    expect(states('achievements')).toEqual(['past', 'current']);
    expect(counter('achievements')).toBe('02');
    const figure = el('[data-figure="30"]');
    expect(figure.textContent).toBe('0%');
    playOut();
    expect(figure.textContent).toBe('30%');
  });

  it('does not count on the first set: a reader opened mid-job shows its figures as they are', () => {
    reader.set(1);
    expect(states('achievements')).toEqual(['past', 'current']);
    expect(el('[data-figure="30"]').textContent).toBe('30%');
    expect(gsap.globalTimeline.getChildren(true, true, false).filter((tween) => tween.isActive() || tween.progress() < 1)).toEqual([]);
  });

  it('re-applies the last reading when measured again', () => {
    reader.set(0.5);
    const track = el('[data-list="duties"] [data-list-track]');
    Object.defineProperty(el('[data-list="duties"] [data-list-window]'), 'clientHeight', { configurable: true, value: 100 });
    reader.measure();
    const offset = listFrame(splitReading(0.5, 3, 2).duties, { ...DUTIES, window: 100 }).offset;
    expect(track.style.transform).toContain(`${-offset}px`);
  });

  it('leaves no transform, state, counter or figure change after dispose and ctx.revert', () => {
    const server = markupSnapshot(panel);
    reader.set(0);
    reader.set(0.6);
    reader.set(1); // the figure is mid-count
    gsap.globalTimeline.getChildren(true, true, false).forEach((tween) => tween.progress(0.4));
    reader.dispose();
    ctx.revert();
    disposed = true;
    // Time passes: a count that survived would now write its value.
    finishAll();
    expect(markupSnapshot(panel)).toEqual(server);
  });
});
