// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { keepStyleAttributes, removeInline } from './inline-style';

describe('removeInline', () => {
  it('removes the named properties and keeps the others', () => {
    const el = document.createElement('i');
    el.setAttribute('style', 'left: 10%; transform: scaleX(0.5); opacity: 0;');
    removeInline(el, 'transform', 'opacity');
    expect(el.getAttribute('style')).toBe('left: 10%;');
  });

  it('drops the empty style attribute once the last property is gone', () => {
    const el = document.createElement('i');
    el.style.transform = 'scaleX(0)';
    removeInline(el, 'transform');
    expect(el.hasAttribute('style')).toBe(false);
    el.setAttribute('style', '');
    removeInline(el);
    expect(el.hasAttribute('style')).toBe(false);
  });
});

describe('keepStyleAttributes', () => {
  it('writes the recorded style attributes back verbatim, and removes the ones that were absent', () => {
    const placed = document.createElement('i');
    placed.setAttribute('style', 'left: 0.000%; width: 20.000%;');
    const bare = document.createElement('i');
    const restore = keepStyleAttributes([placed, bare]);
    placed.style.clipPath = 'inset(0% 100% 0% 0%)';
    bare.style.opacity = '0';
    restore();
    expect(placed.getAttribute('style')).toBe('left: 0.000%; width: 20.000%;');
    expect(bare.hasAttribute('style')).toBe(false);
  });
});
