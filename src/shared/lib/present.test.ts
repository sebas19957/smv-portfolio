import { describe, expect, it } from 'vitest';
import { present } from './present';

describe('present', () => {
  it('keeps every value but null and undefined, narrowing the type', () => {
    const values: (number | string | null | undefined)[] = [0, '', null, 'a', undefined, 1];
    const kept: (number | string)[] = values.filter(present);
    expect(kept).toEqual([0, '', 'a', 1]);
  });
});
