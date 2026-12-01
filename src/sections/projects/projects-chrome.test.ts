// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap from '../../shared/motion/gsap';
import { createProjectsChrome, setAccent, type ProjectsChrome } from './projects-chrome';
import { projectsMarkup, settleAll, snapshot } from './projects.fixture';

/** Parts per product. */
const COUNTS = [2, 1, 3];
const NAMES = ['Product A', 'Product B', 'Product C'];

describe('createProjectsChrome', () => {
  let root: HTMLElement;
  let ctx: gsap.Context;
  let chrome: ProjectsChrome;
  let onNext: Mock<() => void>;
  let server: string[];
  let disposed: boolean;

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const next = () => el('[data-xv-next]') as HTMLButtonElement;
  const columns = () => all('[data-xv-odo-col]').map((col) => Number(gsap.getProperty(col, 'yPercent')));
  const hud = () => all('[data-xv-hud-text]').map((node) => node.textContent);

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup(COUNTS);
    root = document.querySelector<HTMLElement>('[data-xv]')!;
    server = snapshot(root);
    ctx = detachedContext(root);
    onNext = vi.fn<() => void>();
    chrome = createProjectsChrome(root, NAMES, ctx, onNext);
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) {
      ctx.revert();
      chrome.dispose();
    }
    settleAll();
    document.body.innerHTML = '';
  });

  it('mounts with the odometer at 01, the HUD texts empty and Next enabled', () => {
    chrome.mount();
    expect(columns()).toEqual([0, -10]);
    expect(hud().every((text) => text === '')).toBe(true);
    expect(next().disabled).toBe(false);
    next().click();
    expect(onNext).toHaveBeenCalledOnce();
  });

  it('decodes the HUD texts in on start', () => {
    const texts = hud();
    chrome.mount();
    chrome.start();
    settleAll();
    expect(hud()).toEqual(texts);
  });

  it('shows a product: odometer, footer and Next, disabled on the last', () => {
    chrome.mount();
    chrome.show(1, { accent: 'violet', label: 'Mobile app' });
    settleAll();
    expect(columns().map((v) => Math.round(v))).toEqual([0, -20]);
    expect(el('[data-xv-cur-name]').textContent).toBe('Product B');
    expect(el('[data-xv-cur-part]').textContent).toBe('— Mobile app');
    expect([...el('[data-xv-foot]').classList].filter((name) => name.startsWith('accent-'))).toEqual(['accent-violet']);
    expect(next().getAttribute('aria-label')).toBe('Next: Product C');
    expect(el('[data-xv-next-name]').textContent).toBe('Product C');

    chrome.show(2, undefined);
    settleAll();
    expect(next().disabled).toBe(true);
    expect(next().getAttribute('aria-label')).toBe(root.dataset.xvEnd);
    expect(el('[data-xv-next-name]').textContent).toBe(root.dataset.xvEnd);
  });

  it('fills the Next bar, writing only when it changed', () => {
    chrome.progress(0.25);
    const bar = el('[data-xv-next-bar]');
    expect(bar.style.transform).toBe('scaleX(0.2500)');
    const set = vi.spyOn(bar.style, 'setProperty');
    chrome.progress(0.25);
    expect(set).not.toHaveBeenCalled();
  });

  it('writes back the server markup after the context reverts', () => {
    chrome.mount();
    chrome.start();
    chrome.show(1, { accent: 'violet', label: 'Mobile app' });
    chrome.progress(0.5);
    ctx.revert();
    chrome.dispose();
    disposed = true;
    settleAll();
    expect(snapshot(root)).toEqual(server);
    next().disabled = false;
    next().click();
    expect(onNext).not.toHaveBeenCalled();
  });
});

describe('setAccent', () => {
  it('swaps the accent class, keeping the accent word and the other classes', () => {
    const el = document.createElement('span');
    el.className = 'chip accent-blue accent-word';
    setAccent(el, 'violet');
    expect(el.className).toBe('chip accent-word accent-violet');
    setAccent(el, undefined);
    setAccent(null, 'blue');
    expect(el.className).toBe('chip accent-word accent-violet');
  });
});
