import { describe, expect, it } from 'vitest';
import { axisX, buildTimeline, layoutRows, rulerTicks, yearLabels } from './resume-timeline';
import { FIXTURE_RANGES, fixtureTimeline } from './timeline.fixture';

const T = fixtureTimeline();
const box = (s: { left: number; width: number }) => [s.left * 95, s.width * 95].map((v) => +v.toFixed(6));

describe('layoutRows', () => {
  it('stacks overlapping ranges and reuses a free row', () => {
    expect(layoutRows(FIXTURE_RANGES.education)).toEqual([0, 1, 1]);
    expect(layoutRows(FIXTURE_RANGES.work)).toEqual([0, 0, 0]);
    expect(layoutRows([{ start: 0, end: 10 }, { start: 5, end: 15 }, { start: 12, end: 20 }])).toEqual([0, 1, 0]);
  });
});

describe('buildTimeline', () => {
  it('runs the axis from NOW back to January 2019', () => {
    expect([T.now, T.axisStart]).toEqual([24322, 24228]);
  });
  it('places the jobs newest-left, in months of a 95-month axis', () => {
    expect(T.work.map(box)).toEqual([[0, 19], [21, 48], [72, 11]]);
    expect(T.work.map((s) => s.months)).toEqual([19, 48, 11]);
  });
  it('places education by period, breaking the span that starts before the axis', () => {
    expect(T.education.map(box)).toEqual([[11, 84], [59, 12], [71, 12]]);
    expect(T.education.map((s) => [s.row, s.broken, s.months])).toEqual([[0, true, 108], [1, false, 12], [1, false, 12]]);
  });
  it('extends the axis to the year of an older job', () => {
    expect(buildTimeline({ now: 24322, work: [{ start: 24220, end: 24230 }], education: [] }).axisStart).toBe(2018 * 12);
  });
});

describe('axisX', () => {
  it('maps boundaries to 0–1 and clamps', () => {
    expect(axisX(T, 24323)).toBe(0);
    expect(axisX(T, 24228)).toBe(1);
    expect(axisX(T, 24000)).toBe(1);
    expect(axisX(T, 24312)).toBeCloseTo(11 / 95, 9);
  });
});

describe('rulerTicks', () => {
  const ticks = rulerTicks(T);
  it('marks every month, with quarters and years', () => {
    expect(ticks).toHaveLength(96);
    expect(ticks[0]).toEqual({ x: 0, kind: 'now' });
    expect(ticks.at(-1)).toEqual({ x: 1, kind: 'year' });
    const count = (kind: string) => ticks.filter((t) => t.kind === kind).length;
    expect([count('year'), count('quarter'), count('month')]).toEqual([8, 24, 63]);
    expect(ticks.find((t) => t.kind === 'year')!.x).toBeCloseTo(11 / 95, 9);
  });
});

describe('yearLabels', () => {
  it('centres each year on its visible months', () => {
    const labels = yearLabels(T);
    expect(labels.map((l) => l.year)).toEqual([2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019]);
    expect(labels[0].x).toBeCloseTo(5.5 / 95, 9);
    expect(labels.at(-1)!.x).toBeCloseTo(89 / 95, 9);
  });
  it('drops a year with fewer than six months on the axis', () => {
    const at = (now: number) => yearLabels(buildTimeline({ now, ...FIXTURE_RANGES })).map((l) => l.year)[0];
    expect(at(24312)).toBe(2025);
    expect(at(24317)).toBe(2026);
  });
});
