// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { decode, replayDecode, revealChars, revealLines, settleDecode } from './text-motion';

/*
 * Keep this the FIRST case that creates a ScrollTrigger: a crash inside a refresh leaves GSAP's
 * module-level `_refreshing` flag stuck, so every later case in this file would pass falsely.
 */
describe('one-shot reveals already above the viewport (deep link)', () => {
  it('lets a later trigger be created without crashing the refresh', async () => {
    const elements = Array.from({ length: 6 }, (_, i) => {
      const el = document.createElement(i % 2 === 0 ? 'h2' : 'p');
      if (i % 2 === 1) el.className = 'lead';
      el.textContent = `Line ${i} of a reveal`;
      el.getBoundingClientRect = () => new DOMRect(0, -6000 + i * 300, 800, 40);
      document.body.append(el);
      return el;
    });
    const label = document.createElement('span');
    label.textContent = 'ABOUT';
    label.getBoundingClientRect = () => new DOMRect(0, 200, 200, 16);
    document.body.append(label);

    let open!: () => void;
    const after = new Promise<void>((resolve) => (open = resolve));
    const reveals = elements.map((el) => (el.tagName === 'H2' ? revealChars(el, { after }) : revealLines(el, { after })));
    const role = decode(label, { after });
    open();

    await Promise.all(reveals.map((reveal) => reveal.ready));
    await expect(role.ready).resolves.toBeUndefined();

    role.dispose();
    reveals.forEach((reveal) => reveal.dispose());
    elements.forEach((el) => el.remove());
    label.remove();
  });
});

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
