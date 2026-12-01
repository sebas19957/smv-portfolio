import { describe, expect, it } from 'vitest';
import { listFrame, panOffset, splitFigures, splitReading } from './reading-list';

describe('splitReading', () => {
  // 6 + 2 lines: every read below is exact in binary, so no case straddles the duties→achievements edge by rounding.
  it.each([
    [0, { duties: 0, achievements: -1 }], [0.5, { duties: 4 / 6, achievements: -1 }],
    [0.75, { duties: 2, achievements: 0 }], [0.875, { duties: 2, achievements: 0.5 }], [1, { duties: 2, achievements: 1 }],
    [-0.1, { duties: -1, achievements: -1 }], [1.2, { duties: 2, achievements: 2 }],
  ])('read %d of 6 duties + 2 achievements', (read, expected) => {
    const got = splitReading(read, 6, 2);
    expect(got.duties).toBeCloseTo(expected.duties, 9); expect(got.achievements).toBeCloseTo(expected.achievements, 9);
  });
  it('copes with an empty list on either side', () => {
    expect(splitReading(0.5, 0, 3)).toEqual({ duties: 2, achievements: 0.5 });
    expect(splitReading(1, 8, 0)).toEqual({ duties: 2, achievements: 2 });
  });
});

describe('listFrame', () => {
  const m = { tops: [0, 60, 120, 180], track: 300, window: 200 };
  it('moves the current line to the reading lead, clamped to the track', () => {
    expect(listFrame(-1, m)).toEqual({ current: -1, offset: 0 });
    expect(listFrame(0, m)).toEqual({ current: 0, offset: 0 });
    expect(listFrame(0.5, m)).toEqual({ current: 2, offset: 62 });
    expect(listFrame(1, m)).toEqual({ current: 3, offset: 100 });
    expect(listFrame(2, m)).toEqual({ current: 4, offset: 100 });
  });
  it('never moves a list that fits its window, nor an empty one', () => {
    expect(listFrame(1, { tops: [0, 40], track: 90, window: 200 })).toEqual({ current: 1, offset: 0 });
    expect(listFrame(0.5, { tops: [], track: 0, window: 200 })).toEqual({ current: -1, offset: 0 });
  });
});

describe('panOffset', () => {
  it('pans overflow with progress, never past the end', () => {
    expect([panOffset(0.5, 500, 300), panOffset(1.4, 500, 300), panOffset(-1, 500, 300), panOffset(0.5, 200, 300)]).toEqual([100, 200, 0, 0]);
  });
});

describe('splitFigures', () => {
  it('isolates percentages', () => {
    expect(splitFigures('improving backend efficiency by 30%.')).toEqual([
      { text: 'improving backend efficiency by ', figure: null }, { text: '30%', figure: 30 }, { text: '.', figure: null },
    ]);
    expect(splitFigures('40% faster and 30% leaner')).toEqual([
      { text: '40%', figure: 40 }, { text: ' faster and ', figure: null }, { text: '30%', figure: 30 }, { text: ' leaner', figure: null },
    ]);
    expect(splitFigures('Developed internal tools.')).toEqual([{ text: 'Developed internal tools.', figure: null }]);
  });
});
