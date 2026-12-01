import { describe, expect, it } from 'vitest';
import { miniRanges, percent } from './resume-markup';
import { fixtureTimeline } from './timeline.fixture';

const T = fixtureTimeline();
/** A range in months of the fixture's 95-month axis. */
const months = (r: { left: number; width: number }) => [r.left * 95, r.width * 95].map((v) => +v.toFixed(6));

describe('percent', () => {
  it('writes a 0–1 axis position as a CSS percentage with three decimals', () => {
    expect(percent(0)).toBe('0.000%');
    expect(percent(19 / 95)).toBe('20.000%');
    expect(percent(1)).toBe('100.000%');
  });
});

describe('miniRanges', () => {
  it('gives one range per job, then one education range from the first span to the widest right edge', () => {
    expect(miniRanges(T).map(months)).toEqual([
      [0, 19],
      [21, 48],
      [72, 11],
      [11, 84],
    ]);
  });

  it('spans every education entry even when an older one reaches further right', () => {
    const timeline = { ...T, education: [{ ...T.education[0], left: 0.1, width: 0.2 }, { ...T.education[1], left: 0.25, width: 0.5 }] };
    expect(miniRanges(timeline).at(-1)).toEqual({ left: 0.1, width: 0.65 });
  });

  it('has no education range without education', () => {
    expect(miniRanges({ ...T, education: [] })).toHaveLength(3);
  });
});
