// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import gsap from '../../shared/motion/gsap';
import { decodeTexts, recordText, restoreTexts } from './recorded-text';

describe('recorded texts', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const span = (text: string) => {
    const el = document.createElement('span');
    el.textContent = text;
    document.body.append(el);
    return el;
  };

  it('records an element text as it is now, and nothing for no element', () => {
    const el = span('PL.01 · Frontend');
    expect(recordText(el)).toEqual([{ el, text: 'PL.01 · Frontend' }]);
    expect(recordText(null)).toEqual([]);
  });

  it('decodes each text in from blank, to its recorded text', () => {
    const el = span('Exploded view');
    const texts = recordText(el);
    el.textContent = '';
    decodeTexts(texts, { duration: 0.3, delay: 0.1 });
    const [tween] = gsap.getTweensOf(el);
    expect(tween.duration()).toBeCloseTo(0.3);
    expect(tween.delay()).toBeCloseTo(0.1);
    tween.progress(1);
    expect(el.textContent).toBe('Exploded view');
  });

  it('writes each text back, a decode still running stopped first', () => {
    const el = span('Projects');
    const texts = recordText(el);
    decodeTexts(texts, { duration: 1 });
    gsap.getTweensOf(el)[0].progress(0.5);
    restoreTexts(texts);
    expect(gsap.getTweensOf(el)).toEqual([]);
    expect(el.textContent).toBe('Projects');
  });
});
