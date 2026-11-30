import { describe, expect, it } from 'vitest';
import { profile } from '../../i18n/content/profile';
import { SKILL_SERIES } from './skills-model';
import { AI_STRIP_X, PLACEMENT, SHEET, blockBounds, cellPosition, columnX, rowY, rulerMarks, seriesRange } from './sheet-layout';

describe('grid', () => {
  it('places columns with the block gutters and the AI row below', () => {
    expect([1, 2, 3, 7, 8, 12, 13, 15].map(columnX)).toEqual([0, 112, 246, 694, 818, 1266, 1400, 1624]);
    expect([1, 5, 6].map(rowY)).toEqual([0, 512, 702]);
    expect(SHEET).toEqual({ width: columnX(15) + 112, height: rowY(6) + 128 });
    expect(AI_STRIP_X).toBe(302);
  });
});

describe('PLACEMENT', () => {
  it('has exactly one slot per profile skill in every series', () => {
    for (const { category } of SKILL_SERIES) expect(PLACEMENT[category].length, category).toBe(profile.skills.filter((s) => s.category === category).length);
  });
  it('never puts two cells on the same spot', () => {
    const spots = SKILL_SERIES.flatMap(({ category }) => PLACEMENT[category].map((_, i) => { const p = cellPosition(category, i); return `${p.x},${p.y}`; }));
    expect(new Set(spots).size).toBe(57);
  });
  it('fills series blocks row by row', () => {
    expect(cellPosition('frontend', 5)).toEqual({ x: 246, y: 384 });
    expect(cellPosition('devops', 0)).toEqual({ x: 1624, y: 0 });
    expect(cellPosition('ai', 0)).toEqual({ x: 302, y: 702 });
  });
});

describe('blockBounds', () => {
  it.each([
    ['frontend', { x0: 246, y0: 256, x1: 806, y1: 640 }], ['backend', { x0: 818, y0: 256, x1: 1378, y1: 640 }],
    ['mobile', { x0: 0, y0: 0, x1: 224, y1: 384 }], ['tools', { x0: 0, y0: 384, x1: 224, y1: 640 }],
    ['devops', { x0: 1400, y0: 0, x1: 1736, y1: 384 }], ['cloud', { x0: 1400, y0: 384, x1: 1736, y1: 640 }],
    ['ai', { x0: 302, y0: 702, x1: 974, y1: 830 }],
  ] as const)('%s', (category, rect) => expect(blockBounds(category)).toEqual(rect));
});

describe('seriesRange', () => {
  it('reads columns and rows from the placement', () => {
    expect(seriesRange('frontend')).toEqual({ c0: 3, c1: 7, r0: 3, r1: 5 });
    expect(seriesRange('devops')).toEqual({ c0: 13, c1: 15, r0: 1, r1: 3 });
    expect(seriesRange('ai')).toBeNull();
  });
});

describe('rulerMarks', () => {
  it('labels 15 columns and 6 rows at their centres, with edge ticks', () => {
    const marks = rulerMarks();
    expect(marks.columns.map((m) => m.label)).toEqual(Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0')));
    expect([marks.columns[0].at, marks.columns[14].at]).toEqual([56, 1680]);
    expect(marks.columnEdges).toHaveLength(19);
    expect(marks.columnEdges).toEqual(expect.arrayContaining([224, 806, 1378, 1736]));
    expect(marks.rows.map((m) => [m.label, m.at])).toEqual([['1', 64], ['2', 192], ['3', 320], ['4', 448], ['5', 576], ['*', 766]]);
    expect(marks.rowEdges).toEqual([0, 128, 256, 384, 512, 640, 702, 830]);
  });
});
