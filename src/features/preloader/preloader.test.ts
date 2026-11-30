// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { deepLinkSection, meterScale } from './preloader';

describe('deepLinkSection', () => {
  it('names the section a hash links to, and nothing without one', () => {
    expect(deepLinkSection('#skills')).toBe('skills');
    expect(deepLinkSection('')).toBeNull();
    expect(deepLinkSection('#')).toBeNull();
  });

  it('keeps the page at Projects under a project sheet opened by its link', () => {
    expect(deepLinkSection('#project-worktracesearch')).toBe('projects');
  });
});

describe('meterScale', () => {
  it('maps the displayed counter value (0–100) to the progress hairline scale (0–1)', () => {
    expect(meterScale(0)).toBe(0);
    expect(meterScale(43.5)).toBeCloseTo(0.435);
    expect(meterScale(100)).toBe(1);
  });

  it('clamps values outside 0–100', () => {
    expect(meterScale(-4)).toBe(0);
    expect(meterScale(104)).toBe(1);
  });
});
