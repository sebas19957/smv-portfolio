import { describe, expect, it } from 'vitest';
import { createStepModel, pinLength, stepScrollY } from './step-model';

describe('createStepModel', () => {
  it('splits equal weights evenly', () => {
    const m = createStepModel([1, 1, 1, 1]);
    expect(m.starts).toEqual([0, 0.25, 0.5, 0.75]);
    expect(m.locate(0)).toEqual({ step: 0, localProgress: 0 });
    expect(m.locate(0.3).step).toBe(1);
    expect(m.locate(0.3).localProgress).toBeCloseTo(0.2, 9);
    expect(m.locate(0.5)).toEqual({ step: 2, localProgress: 0 }); // a boundary belongs to the later step
    expect(m.locate(1)).toEqual({ step: 3, localProgress: 1 });
  });
  it('weights the distance per step', () => {
    const m = createStepModel([1, 3]);
    expect(m.total).toBe(4);
    expect(m.locate(0.25)).toEqual({ step: 1, localProgress: 0 });
    expect(m.locate(0.625)).toEqual({ step: 1, localProgress: 0.5 });
  });
  it('clamps out-of-range and non-finite progress', () => {
    const m = createStepModel([1, 1]);
    expect(m.locate(-0.2)).toEqual({ step: 0, localProgress: 0 });
    expect(m.locate(1.7)).toEqual({ step: 1, localProgress: 1 });
    expect(m.locate(Number.NaN)).toEqual({ step: 0, localProgress: 0 });
  });
  it.each([[[]], [[1, 0]], [[1, -2]], [[1, Infinity]]])('rejects weights %j', (weights) => {
    expect(() => createStepModel(weights)).toThrow(RangeError);
  });
});

describe('stepScrollY', () => {
  it('maps a step start to a document y inside the pin', () => {
    const m = createStepModel([1, 1, 1, 1]);
    expect(stepScrollY(m, 0, 1000, 3000)).toBe(1000);
    expect(stepScrollY(m, 2, 1000, 3000)).toBe(2000);
    expect(stepScrollY(m, -1, 1000, 3000)).toBe(1000);
    expect(stepScrollY(m, 99, 1000, 3000)).toBe(2500);
  });
  it('always lands inside the requested step, whatever the rounding', () => {
    const m = createStepModel([0.6, 1.1, 1.1, 0.9, 0.94, 0.9, 0.88, 0.92, 0.6]);
    const [start, end] = [1234.5, 5678.9];
    for (let k = 0; k < m.count; k++) expect(m.locate((stepScrollY(m, k, start, end) - start) / (end - start)).step).toBe(k);
  });
  it.each([
    [[1]],
    [[1, 1, 1, 1]],
    [[0.6, 1.1, 0.9, 3]],
    [[1, 0.02, 1]],
    [[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]],
  ])('lands inside every step of %j over any scroll range', (weights) => {
    const m = createStepModel(weights);
    const ranges = [[0, 500], [621.35, 1618.65], [731, 1231], [1234.5, 5678.9], [1279.25, 5600.25], [1462, 11462]] as const;
    for (const [start, end] of ranges) {
      for (let k = 0; k < m.count; k++) {
        const y = stepScrollY(m, k, start, end);
        expect(Number.isInteger(y)).toBe(true);
        expect(m.locate((y - start) / (end - start)).step, `step ${k} of [${start}, ${end}] -> y ${y}`).toBe(k);
      }
    }
  });
  it.each([Number.NaN, Infinity, -Infinity])('falls back to step 0 for a %s step', (step) => {
    expect(stepScrollY(createStepModel([1, 1, 1, 1]), step, 1000, 3000)).toBe(1000);
  });
});

describe('pinLength', () => {
  it('turns the weight total into a vh length', () => {
    expect(pinLength(createStepModel([0.6, 1.1]), 80)).toBe('136.00vh');
  });
});
