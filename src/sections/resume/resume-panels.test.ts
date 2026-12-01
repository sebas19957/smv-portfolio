// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap from '../../shared/motion/gsap';
import { chartMarkup, collapsed, DURATION_COPY, finishAll, playOut } from './resume-chart.fixture';
import { formatDuration } from './resume-dates';
import { JOBS, markupSnapshot, panelsMarkup, stubPanelLayout } from './resume-panels.fixture';
import { createResumePanels, type ResumePanels } from './resume-panels';
import type { PlayheadFrame } from './resume-steps';

/** Two job panels, then the education panel (step 2). */
const EDUCATION_STEP = 2;
const frame = (patch: Partial<PlayheadFrame>): PlayheadFrame => ({ date: 0, lane: 0, job: -1, read: 0, education: -1, ...patch });

describe('createResumePanels', () => {
  let root: HTMLElement;
  let ctx: gsap.Context;
  let panels: ResumePanels;
  let outer: gsap.Context | null = null;
  let disposed = false;

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const panel = (k: number) => el(`[data-resume-panel="${k}"]`);
  const opacity = (node: Element) => Number(gsap.getProperty(node, 'opacity'));
  const cardStates = () => all('[data-edu-card]').map((card) => card.dataset.state ?? '');

  function mount(): void {
    ctx = detachedContext(root);
    panels = createResumePanels(root, ctx, DURATION_COPY);
    panels.measure();
  }

  beforeEach(() => {
    document.body.innerHTML = chartMarkup(panelsMarkup(JOBS.slice(0, 2)));
    root = document.querySelector<HTMLElement>('[data-resume]')!;
    stubPanelLayout(root, [180, 200]);
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) {
      panels.dispose();
      ctx.revert();
    }
    outer?.kill();
    outer = null;
    finishAll();
    document.body.innerHTML = '';
  });

  it('fixes every job head to the tallest one', () => {
    mount();
    expect(el('[data-swipe-track]').style.getPropertyValue('--resume-head-h')).toBe('200px');
    // Measured without the last value: a head shrinks as well as grows.
    stubPanelLayout(root, [150, 170]);
    panels.measure();
    expect(el('[data-swipe-track]').style.getPropertyValue('--resume-head-h')).toBe('170px');
  });

  it('shows one panel at a time', () => {
    mount();
    panels.show(0);
    playOut();
    expect(panel(0).hasAttribute('data-active')).toBe(true);
    expect(opacity(panel(0))).toBe(1);
    panels.show(1);
    playOut();
    expect(panel(1).hasAttribute('data-active')).toBe(true);
    expect(opacity(panel(1))).toBe(1);
    expect(panel(0).hasAttribute('data-active')).toBe(false);
    expect(panel(0).style.opacity).toBe('');
    expect(all('[data-resume-panel][data-active]')).toEqual([panel(1)]);
    // Inactive panels stay in the accessibility tree: hidden by opacity only.
    for (const node of all('[data-resume-panel]')) {
      expect(node.style.visibility).toBe('');
      expect(node.style.display).toBe('');
    }
  });

  it('plays the incoming panel in and writes its server texts back', () => {
    mount();
    const server = collapsed(panel(0));
    panels.show(0);
    expect(all('[data-resume-panel="0"] [data-panel-decode]').map((node) => node.textContent)).toEqual(all('[data-resume-panel="0"] [data-panel-decode]').map(() => ''));
    expect(all('[data-resume-panel="0"] [data-list-text]').every((text) => opacity(text) === 0)).toBe(true);
    playOut();
    expect(collapsed(panel(0))).toBe(server);
    expect(all('[data-resume-panel="0"] [data-list-text]').every((text) => opacity(text) === 1)).toBe(true);
    expect(all('[data-resume-panel="0"] [data-chip-track] > *').every((chip) => opacity(chip) === 1 && Number(gsap.getProperty(chip, 'scale')) === 1)).toBe(true);
    expect(el('[data-resume-panel="0"] [data-panel-badge]').style.clipPath).toBe('inset(0% 0% 0% 0%)');
  });

  it('swaps in the scroll direction: the outgoing role rises out, the incoming one rises in', () => {
    mount();
    panels.show(0);
    playOut();
    panels.show(1);
    const lines = (k: number) => all(`[data-resume-panel="${k}"] [data-panel-role] .tm-line`);
    expect(lines(1).length).toBeGreaterThan(0);
    expect(lines(1).every((line) => Number(gsap.getProperty(line, 'yPercent')) === 115)).toBe(true);
    playOut();
    expect(lines(0).every((line) => Number(gsap.getProperty(line, 'yPercent')) === -115)).toBe(true);
    expect(lines(1).every((line) => Number(gsap.getProperty(line, 'yPercent')) === 0)).toBe(true);
    // Back up: the lines come down.
    panels.show(0);
    expect(lines(0).every((line) => Number(gsap.getProperty(line, 'yPercent')) === -115)).toBe(true);
    playOut();
    expect(lines(0).every((line) => Number(gsap.getProperty(line, 'yPercent')) === 0)).toBe(true);
    expect(lines(1).every((line) => Number(gsap.getProperty(line, 'yPercent')) === 115)).toBe(true);
  });

  it('counts the span up as a locale duration', () => {
    mount();
    panels.show(1);
    const months = el('[data-resume-panel="1"] [data-panel-months]');
    expect(months.textContent).toBe(formatDuration(0, DURATION_COPY));
    playOut();
    expect(months.textContent).toBe(formatDuration(48, DURATION_COPY));
  });

  it('fades the panel on a chapter change, to and from education', () => {
    mount();
    panels.show(1);
    playOut();
    panels.show(EDUCATION_STEP);
    expect(opacity(panel(EDUCATION_STEP))).toBe(0);
    playOut();
    expect(panel(1).hasAttribute('data-active')).toBe(false);
    expect(panel(1).style.opacity).toBe('');
    expect(opacity(panel(EDUCATION_STEP))).toBe(1);
    expect(all('[data-edu-card]').map((card) => card.style.clipPath)).toEqual(['inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)']);
  });

  it('reads the shown job through its reader', () => {
    mount();
    panels.show(1);
    panels.read(frame({ job: 1, read: 0 }));
    expect(el('[data-resume-panel="1"] [data-list="duties"] [data-list-item]').dataset.state).toBe('current');
    expect(el('[data-resume-panel="1"] [data-list="duties"] [data-list-current]').textContent).toBe('01');
    expect(all('[data-resume-panel="0"] [data-list-item][data-state]')).toEqual([]);
  });

  it('lights the education cards in turn', () => {
    mount();
    panels.show(EDUCATION_STEP);
    panels.read(frame({ lane: 1, read: 1, education: 1 }));
    expect(cardStates()).toEqual(['past', 'current', '']);
    panels.read(frame({ lane: 1, read: 1, education: 2 }));
    expect(cardStates()).toEqual(['past', 'past', 'current']);
    panels.read(frame({ job: 1, read: 1 }));
    expect(cardStates()).toEqual(['', '', '']);
  });

  it('hides every panel on -1', () => {
    mount();
    panels.show(0);
    playOut();
    panels.show(-1);
    playOut();
    expect(all('[data-resume-panel][data-active]')).toEqual([]);
    expect(panel(0).style.opacity).toBe('');
  });

  it.each([
    ['before the context reverts (the scene’s order)', () => [() => panels.dispose(), () => ctx.revert()]],
    ['after the context reverted', () => [() => ctx.revert(), () => panels.dispose()]],
    [
      'after a mode switch (the matchMedia context reverts first)',
      () => [() => outer?.revert(), () => panels.dispose(), () => ctx.revert()],
    ],
  ])('restores the markup on dispose %s', (_, steps) => {
    const roles = all('[data-panel-role], [data-panel-desc]').map((node) => node.innerHTML);
    const server = markupSnapshot(root);
    // Built and driven with a matchMedia context current, as the pinned scene is.
    outer = gsap.context(() => mount());
    const inMode = (run: () => void) => outer!.add(() => run());
    inMode(() => panels.show(0));
    inMode(() => panels.read(frame({ job: 0, read: 0 })));
    playOut();
    inMode(() => panels.read(frame({ job: 0, read: 1 }))); // a figure counts
    inMode(() => panels.show(1));
    inMode(() => panels.measure());
    playOut();
    inMode(() => panels.show(EDUCATION_STEP));
    inMode(() => panels.read(frame({ lane: 1, read: 1, education: 1 })));
    gsap.globalTimeline.getChildren(true, true, true).forEach((child) => child.progress(0.4)); // mid-swap
    // Nothing nests in the mode's context: its revert must not undo what dispose restores.
    expect(outer.data).toEqual([]);
    steps().forEach((step) => step());
    disposed = true;

    // Time passes: a tween that survived would now write its values.
    finishAll();
    expect(all('[data-active], [data-state]')).toEqual([]);
    expect(el('[data-swipe-track]').hasAttribute('style')).toBe(false);
    expect(all('.tm-line, .tm-line-mask')).toEqual([]);
    expect(all('[data-panel-role], [data-panel-desc]').map((node) => node.innerHTML)).toEqual(roles);
    expect(markupSnapshot(root)).toEqual(server);
  });
});
