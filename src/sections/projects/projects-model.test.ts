import { describe, expect, it } from 'vitest';
import { PROJECTS } from '../../i18n/content/projects';
import { digitsOf, gatedStep, groupByProduct, locateSlug, ODOMETER_ROWS, odometerShift, projectStepWeights, stepsToLoad, tabKeyTarget } from './projects-model';

const GROUPS = groupByProduct(PROJECTS);
const SLUGS = GROUPS.map((group) => group.map((entry) => entry.slug));

describe('groupByProduct', () => {
  it('groups the 22 entries into 11 products, in first-appearance and data order', () => {
    expect(GROUPS.map((group) => group[0].product)).toEqual([
      'worktracesearch', 'vaultypass', 'pay-remember', 'daylo', 'synthkeys', 'mundial',
      'media-center', 'web-remember', 'informporcinos', 'aldental-orders', 'monthly-reports',
    ]);
    expect(GROUPS.map((group) => group.length)).toEqual([3, 2, 4, 2, 1, 2, 2, 2, 1, 2, 1]);
    expect(SLUGS[2]).toEqual(['pay-remember', 'pay-remember-api', 'pay-remember-admin', 'pay-remember-admin-api']);
  });
  it('keeps interleaved entries with their product', () => {
    const rows = [{ product: 'a', id: 1 }, { product: 'b', id: 2 }, { product: 'a', id: 3 }];
    expect(groupByProduct(rows).map((group) => group.map((row) => row.id))).toEqual([[1, 3], [2]]);
    expect(groupByProduct([])).toEqual([]);
  });
});

describe('projectStepWeights', () => {
  it('gives each extra part a little more scroll', () => {
    expect(projectStepWeights([3, 2, 4, 2, 1, 2, 2, 2, 1, 2, 1]).map((w) => +w.toFixed(2))).toEqual([1.3, 1.15, 1.45, 1.15, 1, 1.15, 1.15, 1.15, 1, 1.15, 1]);
  });
  it.each([[[]], [[2, 0]], [[1, -1]]])('rejects %j', (counts) => expect(() => projectStepWeights(counts)).toThrow(RangeError));
});

describe('locateSlug', () => {
  it.each([
    ['worktracesearch', { product: 0, part: 0 }], ['worktracesearch-workers', { product: 0, part: 2 }],
    ['pay-remember-admin-api', { product: 2, part: 3 }], ['monthly-reports-api', { product: 10, part: 0 }],
  ])('%s', (slug, location) => expect(locateSlug(SLUGS, slug)).toEqual(location));
  it.each(['nope', '', 'project-daylo'])('returns null for %j', (slug) => expect(locateSlug(SLUGS, slug)).toBeNull());
});

describe('gatedStep', () => {
  it('follows the scroll without a jump', () => expect(gatedStep(3, 1, null)).toEqual({ step: 3, pending: null }));
  it('holds the shown product until the jump target is reached', () => {
    expect(gatedStep(3, 1, 6)).toEqual({ step: 1, pending: 6 });
    expect(gatedStep(6, 1, 6)).toEqual({ step: 6, pending: null });
    expect(gatedStep(2, -1, 4)).toEqual({ step: -1, pending: 4 });
  });
});

describe('stepsToLoad', () => {
  it.each([[0, 1, [0, 1]], [10, 1, [10]], [5, -1, [5, 4]], [0, -1, [0]]] as const)('step %i dir %i', (step, dir, expected) => {
    expect(stepsToLoad(step, dir, 11)).toEqual(expected);
  });
});

describe('digitsOf', () => {
  it.each([[1, 2, [0, 1]], [11, 2, [1, 1]], [7, 3, [0, 0, 7]], [123, 2, [2, 3]]] as const)('%i in %i columns', (n, cols, digits) => {
    expect(digitsOf(n, cols)).toEqual(digits);
  });
});

describe('odometerShift', () => {
  it('moves a digit column by one row of ten per digit, in yPercent', () => {
    expect(ODOMETER_ROWS).toBe(10);
    expect(odometerShift(0)).toBeCloseTo(0);
    expect(odometerShift(3)).toBeCloseTo(-30);
  });
});

describe('tabKeyTarget', () => {
  it.each([
    ['ArrowRight', 0, 1], ['ArrowRight', 3, 0], ['ArrowLeft', 0, 3], ['ArrowLeft', 2, 1], ['Home', 2, 0], ['End', 0, 3],
    ['ArrowDown', 1, null], ['Enter', 1, null],
  ] as const)('%s from %i', (key, index, expected) => expect(tabKeyTarget(key, index, 4)).toBe(expected));
  it.each(['ArrowRight', 'ArrowLeft', 'Home', 'End'])('returns null for %s without tabs', (key) => {
    expect(tabKeyTarget(key, 0, 0)).toBeNull();
    expect(tabKeyTarget(key, 0, -1)).toBeNull();
  });
});
