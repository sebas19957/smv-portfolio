// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import gsap from '../../shared/motion/gsap';
import { restoreMeter, sweepMeter, zeroMeter } from './level-meter';

/** The LevelMeter.astro markup at level 95. */
function meter(): HTMLElement {
  document.body.innerHTML = `
    <span class="meter" style="--p: 0.95" data-meter="95">
      <span class="meter__scale">
        <span class="meter__ticks"></span>
        <span class="meter__ticks meter__ticks--lit" data-meter-lit></span>
        <span class="meter__fill" data-meter-fill></span>
        <span class="meter__track" data-meter-track><span class="meter__needle"></span></span>
      </span>
      <span class="meter__readout" data-meter-readout>095</span>
    </span>`;
  return document.querySelector<HTMLElement>('[data-meter]')!;
}

const part = (root: HTMLElement, hook: string) => root.querySelector<HTMLElement>(`[data-meter-${hook}]`)!;
const prop = (root: HTMLElement, hook: string, name: string) => Number(gsap.getProperty(part(root, hook), name));
const styleOf = (root: HTMLElement, hook: string) => part(root, hook).getAttribute('style') ?? '';

describe('level meter motion', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('zeroes the fill, needle, lit ticks and readout', () => {
    const root = meter();
    zeroMeter(root);
    expect(prop(root, 'fill', 'scaleX')).toBe(0);
    expect(prop(root, 'track', 'xPercent')).toBe(0);
    expect(prop(root, 'track', 'x')).toBe(0);
    expect(part(root, 'lit').style.clipPath).toBe('inset(0% 100% 0% 0%)');
    expect(part(root, 'readout').textContent).toBe('000');
  });

  it('sweeps everything to the level over the same default duration', () => {
    const root = meter();
    zeroMeter(root);
    const sweep = sweepMeter(root);
    expect(sweep.duration()).toBeCloseTo(1.15);
    sweep.progress(0.5);
    expect(prop(root, 'fill', 'scaleX')).toBeGreaterThan(0);
    expect(prop(root, 'fill', 'scaleX')).toBeLessThan(0.95);
    sweep.progress(1);
    expect(prop(root, 'fill', 'scaleX')).toBeCloseTo(0.95);
    expect(prop(root, 'track', 'xPercent')).toBeCloseTo(95);
    expect(prop(root, 'track', 'x')).toBe(0);
    expect(part(root, 'lit').style.clipPath).toBe('inset(0% 5% 0% 0%)');
    expect(part(root, 'readout').textContent).toBe('095');
  });

  it('honours a delay and a duration', () => {
    const root = meter();
    const sweep = sweepMeter(root, { delay: 0.2, duration: 0.6 });
    expect(sweep.delay()).toBeCloseTo(0.2);
    expect(sweep.duration()).toBeCloseTo(0.6);
    sweep.kill();
  });

  it('works while the scale is not rendered (narrow lists hide it)', () => {
    const root = meter();
    part(root, 'fill').parentElement!.style.display = 'none';
    zeroMeter(root);
    sweepMeter(root).progress(1);
    expect(prop(root, 'fill', 'scaleX')).toBeCloseTo(0.95);
    expect(prop(root, 'track', 'xPercent')).toBeCloseTo(95);
    expect(part(root, 'readout').textContent).toBe('095');
    expect(document.documentElement.lastElementChild).toBe(document.body);
  });

  it('restores the CSS level and text even where no revert cleaned up', () => {
    const root = meter();
    zeroMeter(root);
    const sweep = sweepMeter(root).progress(0.5);
    sweep.kill();
    restoreMeter(root);
    for (const hook of ['fill', 'track', 'lit']) expect(styleOf(root, hook)).toBe('');
    expect(part(root, 'readout').textContent).toBe('095');
  });

  it('leaves no inline styles and the level text once reverted and restored', () => {
    const root = meter();
    const ctx = gsap.context(() => {
      zeroMeter(root);
      sweepMeter(root).progress(0.4);
    });
    ctx.revert();
    restoreMeter(root);
    for (const hook of ['fill', 'track', 'lit']) expect(styleOf(root, hook)).toBe('');
    expect(root.getAttribute('style')).toBe('--p: 0.95');
    expect(part(root, 'readout').textContent).toBe('095');
  });
});
