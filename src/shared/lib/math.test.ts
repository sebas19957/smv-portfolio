import { describe, expect, it } from 'vitest';
import { clamp, lerp, round2 } from './math';

describe('math', () => {
  it('rounds to two decimals', () => {
    expect(round2(30.000000000000227)).toBe(30);
    expect(round2(0.4567)).toBe(0.46);
    expect(round2(-1.234)).toBe(-1.23);
  });
  it('lerps between two values', () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(lerp(20, 10, 1)).toBe(10);
  });
  it('clamps into a range', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});
