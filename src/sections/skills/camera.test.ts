import { describe, expect, it } from 'vitest';
import { blockBounds } from './sheet-layout';
import { SKILL_SERIES } from './skills-model';
import { cameraLeg, displayedStop, fitPose, flyPath, skillsStepWeights, stopPoses, toScreen } from './camera';

const LENSES = { full: { x0: 48, y0: 82, x1: 1422, y1: 743 }, series: { x0: 56, y0: 88, x1: 985, y1: 735 } };
const STAGE = { width: 1440, height: 809 };
const inside = (r: { x0: number; y0: number; x1: number; y1: number }, l: typeof r) =>
  r.x0 >= l.x0 - 0.5 && r.y0 >= l.y0 - 0.5 && r.x1 <= l.x1 + 0.5 && r.y1 <= l.y1 + 0.5;

describe('skillsStepWeights', () => {
  it('weights series stops by item count between the overview and the final zoom-out', () => {
    const w = skillsStepWeights([15, 15, 5, 7, 5, 4, 6]);
    expect(w.map((x) => +x.toFixed(2))).toEqual([0.6, 1.1, 1.1, 0.9, 0.94, 0.9, 0.88, 0.92, 0.6]);
  });
});

describe('fitPose', () => {
  it('centres the rect in the lens, capped by maxScale', () => {
    expect(fitPose({ x0: 0, y0: 0, x1: 100, y1: 50 }, { x0: 0, y0: 0, x1: 400, y1: 400 }, 1, 9)).toEqual({ s: 4, tx: 0, ty: 100 });
    expect(fitPose({ x0: 0, y0: 0, x1: 100, y1: 50 }, { x0: 0, y0: 0, x1: 400, y1: 400 }, 1, 2)).toEqual({ s: 2, tx: 100, ty: 150 });
  });
});

describe('stopPoses', () => {
  const poses = stopPoses(LENSES);
  it('frames the whole table at both ends', () => {
    expect(poses).toHaveLength(9);
    expect(poses[8]).toEqual(poses[0]);
    expect(poses[0].s).toBeCloseTo(0.7615, 3);
  });
  it('frames each series block inside the series lens, never above 1.85×', () => {
    expect(poses[1].s).toBeCloseTo(1.3698, 3);
    SKILL_SERIES.forEach(({ category }, i) => {
      expect(poses[i + 1].s).toBeLessThanOrEqual(1.85);
      expect(inside(toScreen(blockBounds(category), poses[i + 1]), LENSES.series), category).toBe(true);
    });
  });
});

describe('flyPath', () => {
  const poses = stopPoses(LENSES);
  it('starts and ends exactly on the stops', () => {
    const fly = flyPath(poses[1], poses[4], STAGE);
    for (const key of ['s', 'tx', 'ty'] as const) {
      expect(fly(0)[key]).toBeCloseTo(poses[1][key], 6);
      expect(fly(1)[key]).toBeCloseTo(poses[4][key], 6);
    }
  });
  it('pulls back mid-flight on a long move', () => {
    expect(flyPath(poses[1], poses[4], STAGE)(0.5).s).toBeLessThan(Math.min(poses[1].s, poses[4].s));
  });
  it('zooms geometrically when the centre does not move', () => {
    const stage = { width: 1440, height: 800 };
    expect(flyPath({ s: 1, tx: 0, ty: 0 }, { s: 2, tx: -720, ty: -400 }, stage)(0.5).s).toBeCloseTo(Math.SQRT2, 6);
  });
});

describe('cameraLeg', () => {
  it.each([
    [{ step: 0, localProgress: 0.2 }, { from: 0, to: 0, t: 0 }],
    [{ step: 3, localProgress: 0.4 }, { from: 3, to: 3, t: 0 }],
    [{ step: 1, localProgress: 0.7 }, { from: 1, to: 2, t: 0.5 }],
    [{ step: 3, localProgress: 1 }, { from: 3, to: 4, t: 1 }],
    [{ step: 8, localProgress: 0.9 }, { from: 8, to: 8, t: 0 }],
  ])('%j → %j', (position, leg) => {
    const got = cameraLeg(position, 9);
    expect(got.from).toBe(leg.from); expect(got.to).toBe(leg.to); expect(got.t).toBeCloseTo(leg.t, 9);
  });
  it('switches the displayed stop at mid-flight', () => {
    expect(displayedStop({ from: 1, to: 2, t: 0.49 })).toBe(1);
    expect(displayedStop({ from: 1, to: 2, t: 0.5 })).toBe(2);
  });
});

describe('toScreen', () => {
  it('applies scale then translation', () => {
    expect(toScreen({ x0: 10, y0: 20, x1: 30, y1: 40 }, { s: 2, tx: 5, ty: -5 })).toEqual({ x0: 25, y0: 35, x1: 65, y1: 75 });
  });
});
