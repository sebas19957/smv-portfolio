// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { round2 } from '../../shared/lib/math';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap from '../../shared/motion/gsap';
import { createResumeChart, type ResumeChart } from './resume-chart';
import { AXIS_WIDTH, chartMarkup, collapsed, DURATION, finishAll, inlineProps, LABEL_WIDTH, NOW_TEXT, playOut, stubChartLayout } from './resume-chart.fixture';
import { dodgeLabel, LABEL_GAP, type PlayheadFrame } from './resume-steps';
import { axisX } from './resume-timeline';
import { fixtureTimeline } from './timeline.fixture';

const T = fixtureTimeline();
/** A work-lane frame (job 0 at the NOW edge unless overridden). */
const work = (over: Partial<PlayheadFrame>): PlayheadFrame => ({ date: T.now + 1, lane: 0, job: 0, read: 0, education: -1, ...over });
/** An education-lane frame. */
const education = (k: number, date: number): PlayheadFrame => ({ date, lane: 1, job: -1, read: 1, education: k });
/** The date under the playhead when it stands `hx` px from the NOW edge. */
const dateAt = (hx: number) => T.now + 1 - (hx / AXIS_WIDTH) * (T.now + 1 - T.axisStart);
/** Where the chart draws the playhead for `date` (the same arithmetic, so dodge zones compare exactly). */
const headAt = (date: number) => axisX(T, date) * AXIS_WIDTH;

describe('createResumeChart', () => {
  let root: HTMLElement;
  let ctx: gsap.Context;
  let chart: ResumeChart;
  let disposed = false;

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const span = (lane: string, index: number) => el(`[data-resume-lanes] [data-span][data-lane="${lane}"][data-index="${index}"]`);
  const label = (lane: string, index: number) => span(lane, index).querySelector<HTMLElement>('[data-span-label]')!;
  const fill = (lane: string, index: number) => span(lane, index).querySelector<HTMLElement>('[data-span-fill]')!;
  const dim = (lane: string, index: number) => el(`[data-dims] > [data-dim][data-lane="${lane}"][data-index="${index}"]`);
  const opacity = (node: Element) => Number(gsap.getProperty(node, 'opacity'));
  const x0 = (lane: 'work' | 'education', index: number) => T[lane][index]!.left * AXIS_WIDTH;

  beforeEach(() => {
    document.body.innerHTML = chartMarkup();
    root = document.querySelector<HTMLElement>('[data-resume]')!;
    stubChartLayout(root);
    ctx = detachedContext(root);
    chart = createResumeChart(root, ctx, T);
    chart.measure();
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) {
      ctx.revert();
      chart.dispose();
    }
    document.body.innerHTML = '';
  });

  it('moves the playhead and names the month it is entering', () => {
    const tag = el('[data-playhead-tag]');
    chart.render(work({ date: 24288.5, job: 1 }));
    expect(el('[data-playhead]').style.transform).toContain(`${(axisX(T, 24288.5) * AXIS_WIDTH).toFixed(2)}px`);
    expect(tag.textContent).toBe('2024·01');
    chart.render(work({ date: 24323, job: 0 }));
    expect(tag.textContent).toBe(NOW_TEXT);
    // On a span's start the tag names that span's first month (F21), not the month before it.
    chart.render(work({ date: 24304, job: 0 }));
    expect(tag.textContent).toBe('2025·05');
  });

  it('fades the NOW label out under the playhead and lights the year it is in', () => {
    const lit = () => all('[data-year-label].is-on').map((year) => year.dataset.year);
    chart.render(work({ date: T.now + 1 }));
    expect(el('[data-now-label]').style.opacity).toBe('0');
    expect(lit()).toEqual(['2026']);
    chart.render(work({ date: dateAt(59), job: 0 }));
    expect(el('[data-now-label]').style.opacity).toBe('0.5');
    chart.render(work({ date: 24288.5, job: 1 }));
    expect(el('[data-now-label]').style.opacity).toBe('1');
    expect(lit()).toEqual(['2024']);
  });

  it('fills the active span and hatches the read ones', () => {
    chart.render(work({ job: 1, date: 24278 }));
    expect(span('work', 1).dataset.state).toBe('active');
    expect(fill('work', 1).style.transform).toBe('scaleX(0.5000)');
    expect(span('work', 0).dataset.state).toBe('done');
    expect(span('work', 2).hasAttribute('data-state')).toBe(false);
  });

  it('moves only the labels on the crosshair row out of its way', () => {
    const box = { x0: x0('work', 1) };
    const date = dateAt(box.x0 + 20);
    const hx = headAt(date);
    chart.render(work({ job: 1, date }));
    expect(label('work', 1).style.transform).toBe(`translateX(${round2(dodgeLabel(box, LABEL_WIDTH, hx).x - LABEL_GAP.pad)}px)`);
    expect(label('work', 1).hasAttribute('data-on-fill')).toBe(false);
    expect(all('[data-span][data-lane="education"] [data-span-label]').map((node) => node.style.transform)).toEqual(['', '', '']);

    // On the education lane, once the crosshair has glided there, only the row under it dodges.
    const edu = { x0: x0('education', 1) };
    const eduDate = dateAt(edu.x0 + 20);
    chart.render(education(1, eduDate));
    playOut();
    expect(label('education', 1).style.transform).toBe(`translateX(${round2(dodgeLabel(edu, LABEL_WIDTH, headAt(eduDate)).x - LABEL_GAP.pad)}px)`);
    expect([label('education', 0), label('education', 2), ...all('[data-span][data-lane="work"] [data-span-label]')].map((node) => node.style.transform)).toEqual(['', '', '', '', '']);
  });

  it('keeps the labels out of the crosshair’s way where it is while it glides to another row', () => {
    const box = { x0: x0('work', 1) };
    const date = dateAt(box.x0 + 20);
    const riding = `translateX(${round2(dodgeLabel(box, LABEL_WIDTH, headAt(date)).x - LABEL_GAP.pad)}px)`;
    chart.render(work({ job: 1, date }));
    // The frame turns to the education lane over the same spot (the education transit sweeps back
    // over the work spans): the crosshair is still on the work row, so its label keeps dodging.
    chart.render({ date, lane: 0.7, job: -1, read: 1, education: 0 });
    expect(label('work', 1).style.transform).toBe(riding);
    // Once it has landed on education row 0, the work label rests behind the playhead again.
    playOut();
    expect(Number(gsap.getProperty(el('[data-playhead-cross]'), 'y'))).toBeCloseTo(0.7 * 32);
    expect(label('work', 1).style.transform).toBe('');
  });

  it('keeps a label dodging while the crosshair still overlaps half its height', () => {
    const box = { x0: x0('work', 1) };
    const date = dateAt(box.x0 + 20);
    const riding = `translateX(${round2(dodgeLabel(box, LABEL_WIDTH, headAt(date)).x - LABEL_GAP.pad)}px)`;
    chart.render(work({ job: 1, date }));
    // Halfway down to education row 0, 16px off the work row: clear of the crosshair's half (12.5px),
    // not of the 15px work label's half on top of it.
    chart.render({ date, lane: 0.5, job: -1, read: 1, education: 0 });
    playOut();
    expect(Number(gsap.getProperty(el('[data-playhead-cross]'), 'y'))).toBe(16);
    expect(label('work', 1).style.transform).toBe(riding);
  });

  it('marks a label left behind on the fill, and fades it in where it lands when it stops riding', () => {
    const box = { x0: x0('work', 1) };
    const at = (offset: number) => chart.render(work({ job: 1, date: dateAt(box.x0 + offset) }));
    // Entering the zone, the label starts riding from where it rests: no fade.
    at(-12);
    at(-6);
    expect(label('work', 1).style.transform).not.toBe('');
    expect(gsap.getTweensOf(label('work', 1))).toEqual([]);
    // Leaving it, the label jumps back behind the playhead: it fades in there over 0.15s.
    at(105);
    at(108);
    expect(label('work', 1).style.transform).toBe('');
    expect(label('work', 1).hasAttribute('data-on-fill')).toBe(true);
    expect(gsap.getTweensOf(label('work', 1)).map((tween) => tween.duration())).toEqual([0.15]);
    expect(opacity(label('work', 1))).toBe(0);
    playOut();
    expect(opacity(label('work', 1))).toBe(1);
  });

  it('forgets finished label fades over a long scrub inside one job', () => {
    const box = { x0: x0('work', 1) };
    const at = (offset: number) => chart.render(work({ job: 1, date: dateAt(box.x0 + offset) }));
    const recorded: number[] = [];
    for (let lap = 0; lap < 30; lap++) {
      // The label rides ahead of the playhead, then lands behind it with a fade: no dimension change.
      [-12, -6, 105, 108].forEach(at);
      expect(gsap.getTweensOf(label('work', 1))).toHaveLength(1);
      playOut();
      recorded.push((ctx.data as unknown[]).length);
    }
    // Steady state: a lap records no more than the one before it.
    expect(recorded.slice(20)).toEqual(recorded.slice(10, 20));
  });

  it('lets a riding label run over free lane but hides it before it would run onto the next span', () => {
    // At 830px (1024 wide) Home Power is 166px and Mercadeo starts about 183.5px in: the label (80px)
    // may ride to x = 183.5 − 8 − 80 ≈ 95.5, which the playhead pushes it past at about 77.5px.
    stubChartLayout(root, 830);
    chart.measure();
    const room = T.work[1]!.left * 830 - LABEL_GAP.pad - LABEL_WIDTH;
    const homePower = label('work', 0);
    const at = (hx: number) => chart.render(work({ job: 0, date: T.now + 1 - (hx / 830) * (T.now + 1 - T.axisStart) }));
    at(70);
    expect(homePower.style.transform).toBe('translateX(80px)');
    expect(homePower.style.opacity).toBe('');
    at(90);
    expect(homePower.style.transform).toBe(`translateX(${round2(room - LABEL_GAP.pad)}px)`);
    expect(homePower.style.opacity).toBe('0');
    at(110); // past the dodge zone: it rests behind the playhead and fades in there
    expect(homePower.style.transform).toBe('');
    expect(homePower.style.opacity).toBe('0');
    playOut();
    expect(homePower.style.opacity).toBe('1');
    // At 1106px the oldest span's label rides on over the free lane before the axis start.
    stubChartLayout(root);
    chart.measure();
    const atlas = { x0: x0('work', 2) };
    chart.render(work({ job: 2, date: dateAt(atlas.x0 + 100) }));
    expect(label('work', 2).style.transform).toBe(`translateX(${round2(dodgeLabel(atlas, LABEL_WIDTH, headAt(dateAt(atlas.x0 + 100))).x - LABEL_GAP.pad)}px)`);
    expect(label('work', 2).style.opacity).toBe('');
  });

  it('follows the lane with the crosshair', () => {
    const cross = el('[data-playhead-cross]');
    chart.render(education(1, 24258));
    playOut();
    // Education row 1 is centred at 150 + 7, the work lane at 92 + 13.
    expect(Number(gsap.getProperty(cross, 'y'))).toBe(52);
    chart.render(work({ job: 0, date: 24320 }));
    playOut();
    expect(Number(gsap.getProperty(cross, 'y'))).toBe(0);
  });

  it('re-renders the last frame when it measures again', () => {
    chart.render(work({ date: 24288.5, job: 1 }));
    stubChartLayout(root, AXIS_WIDTH / 2);
    chart.measure();
    expect(el('[data-playhead]').style.transform).toContain(`${(axisX(T, 24288.5) * (AXIS_WIDTH / 2)).toFixed(2)}px`);
  });

  it('shows one dimension at a time', () => {
    chart.showDimension({ lane: 'work', index: 1 });
    playOut();
    expect(opacity(dim('work', 1))).toBe(1);
    expect(collapsed(dim('work', 1).querySelector('[data-dim-label]')!)).toBe(DURATION.work[1]);
    chart.showDimension({ lane: 'education', index: 0 });
    playOut();
    expect(opacity(dim('work', 1))).toBe(0);
    expect(opacity(dim('education', 0))).toBe(1);
  });

  it('lets the last dimension shown win when they change faster than their fades (F9)', () => {
    chart.showDimension({ lane: 'work', index: 0 });
    chart.showDimension({ lane: 'work', index: 1 });
    chart.showDimension({ lane: 'work', index: 0 });
    playOut();
    expect(opacity(dim('work', 0))).toBe(1);
    expect(opacity(dim('work', 1))).toBe(0);
  });

  it('draws the dimension in: extension lines, then the line, then the arrows', () => {
    chart.showDimension({ lane: 'work', index: 2 });
    const parts = (selector: string) => [...dim('work', 2).querySelectorAll<HTMLElement>(selector)];
    expect(parts('[data-dim-ext]').map((node) => Number(gsap.getProperty(node, 'scaleY')))).toEqual([0, 0]);
    expect(Number(gsap.getProperty(parts('[data-dim-line]')[0]!, 'scaleX'))).toBe(0);
    expect(parts('[data-dim-arrow]').map((node) => opacity(node))).toEqual([0, 0]);
    playOut();
    expect(parts('[data-dim-ext]').map((node) => Number(gsap.getProperty(node, 'scaleY')))).toEqual([1, 1]);
    expect(Number(gsap.getProperty(parts('[data-dim-line]')[0]!, 'scaleX'))).toBe(1);
    expect(parts('[data-dim-arrow]').map((node) => opacity(node))).toEqual([1, 1]);
  });

  it('clears on dispose only the transforms still inline (no re-parenting under a display:none chart)', () => {
    chart.showDimension({ lane: 'work', index: 1 });
    playOut();
    ctx.revert();
    const untouched = all('[data-dims] > [data-dim], [data-dim] *').filter((node) => node.style.transform === '');
    expect(untouched.length).toBeGreaterThan(0);
    const reparent = vi.spyOn(document.documentElement, 'appendChild');
    chart.dispose();
    disposed = true;
    expect(reparent.mock.calls.filter(([node]) => untouched.includes(node as HTMLElement))).toEqual([]);
    reparent.mockRestore();
  });

  it('leaves no inline style, state or changed text after ctx.revert and dispose', () => {
    const dimStyles = all('[data-dim]').map((node) => node.getAttribute('style'));
    const dimTexts = all('[data-dim-label]').map(collapsed);
    const box = { x0: x0('work', 1) };
    chart.render(work({ job: 1, date: dateAt(box.x0 + 20) }));
    chart.showDimension({ lane: 'work', index: 1 });
    playOut();
    chart.render(work({ job: 1, date: dateAt(box.x0 + 105) }));
    chart.render(work({ job: 1, date: dateAt(box.x0 + 108) })); // the label fades in behind the playhead
    chart.render(education(0, 24300));
    playOut();
    chart.showDimension({ lane: 'education', index: 0 }); // left mid-flight; forgets the finished crosshair tween
    chart.render(work({ job: 2, date: 24245 })); // the crosshair climbs back, its tween restarted outside ctx
    ctx.revert();
    chart.dispose();
    disposed = true;

    // Time passes: a tween the chart started and did not stop would now write its values.
    finishAll();
    const touched = all('[data-span-fill], [data-span-label], [data-playhead], [data-playhead-cross], [data-now-label], [data-dim] *');
    expect(touched.filter((node) => node.hasAttribute('style')).map((node) => node.tagName)).toEqual([]);
    expect(all('[data-dim]').map((node) => node.getAttribute('style'))).toEqual(dimStyles);
    expect(all('[data-dim]').filter((node) => inlineProps(node).length > 0)).toEqual([]);
    expect(all('[data-state], [data-on-fill], [data-year-label].is-on')).toEqual([]);
    expect(el('[data-playhead-tag]').textContent).toBe(NOW_TEXT);
    expect(all('[data-dim-label]').map(collapsed)).toEqual(dimTexts);
  });
});
