import { describe, expect, it } from 'vitest';
import { decodeDuration, WIPE } from './resume-motion-values';

describe('decodeDuration', () => {
  it('decodes in 0.45s plus 14ms a character, at most 0.95s', () => {
    expect(decodeDuration('')).toBe(0.45);
    expect(decodeDuration('Scroll')).toBeCloseTo(0.45 + 6 * 0.014, 9);
    expect(decodeDuration('x'.repeat(35))).toBeCloseTo(0.94, 9);
    expect(decodeDuration('x'.repeat(36))).toBeCloseTo(0.95, 9);
    expect(decodeDuration('x'.repeat(200))).toBeCloseTo(0.95, 9);
  });
});

describe('WIPE', () => {
  it('wipes in from the left edge, to fully shown', () => {
    expect(WIPE).toEqual({ hidden: 'inset(0% 100% 0% 0%)', shown: 'inset(0% 0% 0% 0%)' });
  });
});
