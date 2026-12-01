import { describe, expect, it } from 'vitest';
import {
  REST, angleReadout, approach, callouts, collapsedZ, explodedZ, leaderLines, plateOutline, plateSize, sceneOrigin, tiltTarget,
} from './exploded-geometry';

const STAGE = { width: 760, height: 620 };
const PLATE = plateSize(STAGE);
const DEG = Math.PI / 180;
const close = (got: readonly number[], want: readonly number[]) => {
  expect(got).toHaveLength(want.length);
  got.forEach((v, i) => expect(v, `#${i}`).toBeCloseTo(want[i], 1));
};

describe('plateSize', () => {
  it('fits a 0.625 plate to the stage, clamped to 260–470px', () => {
    expect([PLATE.width, PLATE.height]).toEqual([303, 189]);
    expect(PLATE.rise).toBeCloseTo(185.26, 1);
    expect([plateSize({ width: 1600, height: 1200 }).width, plateSize({ width: 1600, height: 1200 }).height]).toEqual([470, 294]);
    expect([plateSize({ width: 500, height: 400 }).width, plateSize({ width: 500, height: 400 }).height]).toEqual([260, 163]);
  });
  it('is limited by the stage width on a tall, narrow stage', () => {
    const plate = plateSize({ width: 560, height: 900 });
    expect([plate.width, plate.height]).toEqual([281, 176]);
  });
});

describe('collapsedZ / explodedZ', () => {
  it('stacks the plates 11px apart, top plate first', () => {
    expect(collapsedZ(3)).toEqual([22, 11, 0]);
    expect(collapsedZ(1)).toEqual([0]);
  });
  it('spreads evenly, capped at 165px, when the top plate is selected', () => {
    close(explodedZ(3, 0, 620, PLATE.rise), [330, 165, 0]);
    close(explodedZ(4, 0, 620, PLATE.rise), [400.59, 267.06, 133.53, 0]);
    close(explodedZ(2, 0, 620, PLATE.rise), [165, 0]);
    close(explodedZ(1, 0, 620, PLATE.rise), [0]);
  });
  it('opens the gap above a selected plate so all of it shows', () => {
    close(explodedZ(3, 1, 620, PLATE.rise), [392.66, 125, 0]);
    close(explodedZ(3, 2, 620, PLATE.rise), [392.66, 267.66, 0]);
    close(explodedZ(4, 2, 620, PLATE.rise), [400.59, 334.12, 66.47, 0]);
    close(explodedZ(2, 1, 620, PLATE.rise), [267.66, 0]);
  });
  it('keeps the other gaps at the 40px minimum when the free height runs short', () => {
    // 6 plates in 620px: (400.59 − 267.66) / 4 ≈ 33.2 is clamped up to SPREAD.minGap.
    const zs = explodedZ(6, 2, 620, PLATE.rise);
    close(zs.slice(0, -1).map((z, k) => z - zs[k + 1]), [40, 267.66, 40, 40, 40]);
  });
});

describe('sceneOrigin', () => {
  it('centres the stack vertically, shifted left for the callouts', () => {
    const o = sceneOrigin([330, 165, 0], STAGE);
    expect(o.x).toBeCloseTo(288, 6);
    expect(o.y).toBeCloseTo(443.48, 1);
  });
});

describe('plateOutline / leaderLines / callouts', () => {
  const outline = plateOutline(PLATE, REST);
  const origin = sceneOrigin([330, 165, 0], STAGE);
  it('projects the footprint corners', () => {
    close([outline.left.x, outline.left.y, outline.front.x, outline.front.y, outline.right.x, outline.right.y], [-178.11, 7.04, -67.02, 92.55, 178.11, -7.04]);
  });
  it('draws three vertical leaders per gap, from the lower plate to the underside of the upper one', () => {
    const lines = leaderLines([330, 165, 0], outline, origin, REST.tilt);
    expect(lines).toHaveLength(6);
    for (const l of lines) expect(l.x1).toBeCloseTo(l.x2, 9);
    close([lines[0].x1, lines[0].y1, lines[0].y2], [109.89, 313.73, 183.57]);
  });
  it('anchors each callout at the right corner of its plate', () => {
    const [top] = callouts([330, 165, 0], outline, origin, REST.tilt);
    close([top.dot.x, top.dot.y, top.line.x1, top.line.x2, top.box.x, top.box.y], [466.11, 162.85, 469.11, 496.11, 496.11, 147.85]);
  });
  it('follows the view tilt (58°): a flatter footprint, steeper leaders and higher callouts', () => {
    const tilted = { tilt: 58 * DEG, turn: REST.turn };
    const flat = plateOutline(PLATE, tilted);
    close([flat.left.x, flat.left.y, flat.front.x, flat.front.y, flat.right.x, flat.right.y], [-178.11, 6.68, -67.02, 87.7, 178.11, -6.68]);
    const [leader] = leaderLines([330, 165, 0], flat, origin, tilted.tilt);
    close([leader.x1, leader.y1, leader.y2], [109.89, 310.22, 177.08]);
    const [top] = callouts([330, 165, 0], flat, origin, tilted.tilt);
    close([top.dot.x, top.dot.y, top.box.x, top.box.y], [466.11, 156.94, 496.11, 141.94]);
  });
});

describe('tilt', () => {
  const deg = (a: { tilt: number; turn: number }) => [a.tilt / DEG, a.turn / DEG];
  it('turns ±6° with the scroll and follows the pointer', () => {
    close(deg(tiltTarget(0.5, null)), [56, -36]);
    close(deg(tiltTarget(0, null)), [56, -42]);
    close(deg(tiltTarget(1, { x: 1, y: 0 })), [58, -27.5]);
  });
  it('approaches its target exponentially, with frame time capped', () => {
    expect(approach(0, 1, 1 / 60, 3.2)).toBeCloseTo(0.0519, 4);
    expect(approach(0, 1, 1, 3.2)).toBeCloseTo(0.1852, 4);
  });
  it('reads the angles back in whole degrees', () => {
    expect(angleReadout(REST)).toEqual({ ax: 56, az: 36 });
    expect(angleReadout({ tilt: 58.4 * DEG, turn: -27.6 * DEG })).toEqual({ ax: 58, az: 28 });
  });
});
