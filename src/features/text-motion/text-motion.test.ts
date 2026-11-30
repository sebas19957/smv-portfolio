// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { replayDecode, settleDecode } from './text-motion';

describe('replayDecode', () => {
  it('settles a replay on the original text', () => {
    const el = document.createElement('h3');
    el.textContent = 'Frontend';
    replayDecode(el);
    settleDecode(el);
    expect(el.textContent).toBe('Frontend');
  });

  it('restarts from the original text even mid-scramble', () => {
    const el = document.createElement('h3');
    el.textContent = 'Backend';
    replayDecode(el).progress(0.3);
    replayDecode(el);
    settleDecode(el);
    expect(el.textContent).toBe('Backend');
  });

  it('decodes to an explicit new text', () => {
    const el = document.createElement('span');
    el.textContent = 'Plate';
    replayDecode(el, 'Tgt · Cloud');
    settleDecode(el);
    expect(el.textContent).toBe('Tgt · Cloud');
  });
});
