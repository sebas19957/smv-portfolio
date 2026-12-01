// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createWriteMemo } from './write-memo';

describe('createWriteMemo', () => {
  it('reports a value as changed only when it differs from the last one recorded', () => {
    const memo = createWriteMemo();
    const el = document.createElement('div');
    expect(memo.changed(el, 'transform', 'scaleX(0.5)')).toBe(true);
    expect(memo.changed(el, 'transform', 'scaleX(0.5)')).toBe(false);
    expect(memo.changed(el, 'transform', 'scaleX(1)')).toBe(true);
  });

  it('keeps each element and key apart', () => {
    const memo = createWriteMemo();
    const [a, b] = [document.createElement('div'), document.createElement('div')];
    memo.changed(a, 'x', '1');
    expect(memo.changed(b, 'x', '1')).toBe(true);
    expect(memo.changed(a, 'y', '1')).toBe(true);
    expect(memo.changed(a, 'x', '1')).toBe(false);
  });

  it('forgets every value on reset', () => {
    const memo = createWriteMemo();
    const el = document.createElement('div');
    memo.changed(el, 'opacity', '1');
    memo.reset();
    expect(memo.changed(el, 'opacity', '1')).toBe(true);
  });
});
