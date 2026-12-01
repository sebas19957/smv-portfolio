// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { noop } from '../../shared/lib/dispose';
import { chartMarkup } from './resume-chart.fixture';
import { initResumeMotion } from './resume-motion';
import { panelsMarkup } from './resume-panels.fixture';

describe('initResumeMotion', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  // It runs while the client boot builds its list of inits: a throw would stop every init after it.
  it('logs and turns the section’s motion off when its markup cannot be read, without throwing', () => {
    document.body.innerHTML = chartMarkup(panelsMarkup());
    document.querySelectorAll('[data-edu-card]').forEach((card) => card.remove());
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    let dispose: unknown;
    expect(() => {
      dispose = initResumeMotion({ ready: new Promise(() => {}), lenis: null });
    }).not.toThrow();
    expect(dispose).toBe(noop);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toMatch(/^\[resume\]/);
  });
});
