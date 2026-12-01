import { describe, expect, it } from 'vitest';
import { fillTemplate } from './template';

describe('fillTemplate', () => {
  it('replaces every occurrence of each placeholder', () => {
    expect(fillTemplate('{n} / {total} · {n}', { n: '01', total: 7 })).toBe('01 / 7 · 01');
  });
  it('leaves unknown placeholders untouched', () => {
    expect(fillTemplate('Series {n} / {total}', { n: '02' })).toBe('Series 02 / {total}');
  });
  it('returns the template unchanged without values', () => {
    expect(fillTemplate('CAM', {})).toBe('CAM');
  });
});
