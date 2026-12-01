import { describe, expect, it } from 'vitest';
import { ASSEMBLE_MAX, assembleSchedule } from './assemble';

const close = (got: readonly number[], want: readonly number[]) => got.forEach((v, i) => expect(v, `#${i}`).toBeCloseTo(want[i], 9));

describe('assembleSchedule', () => {
  it('drops the bottom plate first when scrolling down, the top one first when scrolling up', () => {
    close(assembleSchedule(3, 1, false).drops, [0.08, 0.04, 0]);
    close(assembleSchedule(3, -1, true).drops, [0.12, 0.16, 0.2]);
  });
  it('explodes after the last drop starts, then decodes the callouts top to bottom', () => {
    const s = assembleSchedule(4, 1, true);
    expect(s.explodeAt).toBeCloseTo(0.54, 9);
    close(s.calloutAt, [0.74, 0.77, 0.8, 0.83]);
    expect(s.end).toBeCloseTo(1.18, 9);
  });
  it('is bound by the info column for small stacks', () => {
    expect(assembleSchedule(3, 1, false).end).toBeCloseTo(1.02, 9);
    expect(assembleSchedule(3, -1, true).end).toBeCloseTo(1.14, 9);
  });
  it.each([1, 2, 3, 4])('never takes longer than 1.2s with %i plates, handoff included', (plates) => {
    for (const direction of [1, -1] as const) for (const handoff of [false, true]) {
      expect(assembleSchedule(plates, direction, handoff).end).toBeLessThanOrEqual(ASSEMBLE_MAX + 1e-9);
    }
  });
  it('rejects an empty stack', () => expect(() => assembleSchedule(0, 1, false)).toThrow(RangeError));
  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects a plate count of %d', (plates) => {
    expect(() => assembleSchedule(plates, 1, false)).toThrow(RangeError);
  });
});
