/** Pure Projects model. No runtime imports, so the client bundle can use it. */

/** Groups entries by product: products in first-appearance order, entries in data order. */
export function groupByProduct<T extends { readonly product: string }>(entries: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const entry of entries) {
    const group = groups.get(entry.product);
    if (group) group.push(entry);
    else groups.set(entry.product, [entry]);
  }
  return [...groups.values()];
}

export const PART_WEIGHT = { base: 1, perExtraPart: 0.15 } as const;

/** Scroll weight of each product step: every extra part adds a little travel. */
export function projectStepWeights(partCounts: readonly number[]): number[] {
  if (partCounts.length === 0) throw new RangeError('projectStepWeights needs at least one product');
  return partCounts.map((count) => {
    if (!Number.isInteger(count) || count < 1) throw new RangeError(`invalid part count: ${count}`);
    return PART_WEIGHT.base + PART_WEIGHT.perExtraPart * (count - 1);
  });
}

export interface PartLocation {
  readonly product: number;
  readonly part: number;
}

export function locateSlug(slugs: readonly (readonly string[])[], slug: string): PartLocation | null {
  for (let product = 0; product < slugs.length; product += 1) {
    const part = slugs[product].indexOf(slug);
    if (part !== -1) return { product, part };
  }
  return null;
}

export interface GatedStep {
  readonly step: number;
  readonly pending: number | null;
}

/** Holds `shown` until a jump reaches `pending`, so a long jump does not flash the products in between. */
export function gatedStep(located: number, shown: number, pending: number | null): GatedStep {
  if (pending === null || located === pending) return { step: located, pending: null };
  return { step: shown, pending };
}

/** The step and the one beyond it in the travel direction, inside 0…count−1. */
export function stepsToLoad(step: number, direction: 1 | -1, count: number): number[] {
  return [step, step + direction].filter((i) => i >= 0 && i < count);
}

/** Rows of an odometer digit column: the digits 0–9, stacked. */
export const ODOMETER_ROWS = 10;

/** The last `cols` digits of `n`, zero-padded: one per odometer column. */
export function digitsOf(n: number, cols: number): number[] {
  return String(n).padStart(cols, '0').slice(-cols).split('').map(Number);
}

/** How far a digit column moves to show `digit`, in yPercent of the column. */
export function odometerShift(digit: number): number {
  return (-100 / ODOMETER_ROWS) * digit;
}

/** Horizontal tablist keys; `null` for any other key, and for every key without tabs. */
export function tabKeyTarget(key: string, index: number, count: number): number | null {
  if (count < 1) return null;
  switch (key) {
    case 'ArrowRight':
      return (index + 1) % count;
    case 'ArrowLeft':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
