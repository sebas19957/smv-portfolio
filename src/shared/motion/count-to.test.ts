// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { countTo, formatPadded } from './count-to';

describe('countTo', () => {
  it('pads values', () => expect(formatPadded(3)(87.4)).toBe('087'));

  it('writes the start value at once and the target at the end', () => {
    const el = document.createElement('b');
    const tween = countTo(el, 95, { format: formatPadded(3) });
    expect(el.textContent).toBe('000');
    tween.progress(1);
    expect(el.textContent).toBe('095');
  });

  it('kills the previous count on the same element', () => {
    const el = document.createElement('b');
    const first = countTo(el, 50);
    countTo(el, 10).progress(1);
    expect(first.isActive()).toBe(false);
    expect(el.textContent).toBe('10');
  });
});
