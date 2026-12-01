// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap, { EASE, ScrollTrigger } from '../../shared/motion/gsap';
import type { PinnedControls, PinnedScene } from '../../shared/motion/pinned/pinned-section';
import { createStepModel, type StepPosition } from '../../shared/motion/pinned/step-model';
import { AXIS_WIDTH, chartMarkup, collapsed, finishAll, playOut, stubChartLayout } from './resume-chart.fixture';
import { formatYearMonth } from './resume-dates';
import { bindSpanJumps } from './resume-lanes';
import { createResumePanels } from './resume-panels';
import { markupSnapshot, panelsMarkup, stubPanelLayout } from './resume-panels.fixture';
import { createResumeScene } from './resume-scene';
import { JOB_WEIGHT, playheadFrame, resumeStepWeights, tagMonth } from './resume-steps';
import { fixtureTimeline } from './timeline.fixture';

// Spied, not replaced: lets a test read the scene's own context.
vi.mock('../../shared/motion/detached-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/motion/detached-context')>();
  return { ...actual, detachedContext: vi.fn(actual.detachedContext) };
});
// Spied too: a test makes one of the scene's build steps fail.
vi.mock('./resume-panels', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./resume-panels')>();
  return { ...actual, createResumePanels: vi.fn(actual.createResumePanels) };
});
vi.mock('./resume-lanes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./resume-lanes')>();
  return { ...actual, bindSpanJumps: vi.fn(actual.bindSpanJumps) };
});

const T = fixtureTimeline();
const WEIGHTS = resumeStepWeights([11, 14, 11], 3);
/** Texts the intro empties and decodes back. */
const DECODED = '[data-hud-decode], [data-gutter-label], [data-year-label]';
const WIPE_HIDDEN = 'inset(0% 100% 0% 0%)';
/** Job 1's reading position whose playhead stands `offset` px right of the Mercadeo span's left edge. */
const mercadeoAt = (offset: number): StepPosition => {
  const span = T.work[1]!;
  const a = JOB_WEIGHT.transit / WEIGHTS[1]!;
  const date = T.now + 1 - (span.left + offset / AXIS_WIDTH) * (T.now + 1 - T.axisStart);
  const read = (span.end + 1 - date) / (span.end + 1 - span.start);
  return { step: 1, localProgress: a + read * (1 - a) };
};
/** Mid-reading in each job, then on each education entry. */
const AT = {
  job: (step: number): StepPosition => ({ step, localProgress: 0.5 }),
  education: (k: number): StepPosition => ({ step: 3, localProgress: [0.4, 0.6, 0.8][k]! }),
};

describe('createResumeScene', () => {
  let root: HTMLElement;
  let scene: PinnedScene;
  let controls: PinnedControls & { scrollToStep: Mock<PinnedControls['scrollToStep']> };
  let disposed = false;

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const span = (lane: string, index: number) => el(`[data-resume-lanes] [data-span][data-lane="${lane}"][data-index="${index}"]`);
  const prop = (node: Element, name: string) => Number(gsap.getProperty(node, name));
  /** The intro timeline holds the ruler base's draw. */
  const intro = () => gsap.getTweensOf(el('[data-ruler-base]'))[0]?.parent as gsap.core.Timeline;

  function mount(ready: Promise<void> = new Promise(() => {})): void {
    scene = createResumeScene(root, controls, { ready, timeline: T, weights: WEIGHTS });
    scene.measure?.();
  }

  const snapshot = () => markupSnapshot(root);

  beforeEach(() => {
    document.body.innerHTML = chartMarkup(panelsMarkup());
    root = document.querySelector<HTMLElement>('[data-resume]')!;
    stubChartLayout(root);
    stubPanelLayout(root, [180, 200, 190]);
    controls = { model: createStepModel(WEIGHTS), scrollToStep: vi.fn<PinnedControls['scrollToStep']>() };
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) scene.dispose();
    outer?.kill();
    outer = null;
    document.body.innerHTML = '';
  });

  it('writes the intro start states at mount', () => {
    mount();
    expect(prop(el('[data-ruler-base]'), 'scaleX')).toBe(0);
    expect(all('[data-ruler-tick]').every((tick) => prop(tick, 'scaleY') === 0)).toBe(true);
    expect(all('[data-resume-lanes] [data-span]').map((node) => node.style.clipPath)).toEqual(all('[data-span]').map(() => WIPE_HIDDEN));
    expect(prop(el('[data-playhead-line]'), 'scaleY')).toBe(0);
    expect([prop(el('[data-playhead-cross]'), 'scale'), prop(el('[data-playhead-cross]'), 'rotation')]).toEqual([0, -90]);
    expect(el('[data-playhead-tag]').style.clipPath).toBe(WIPE_HIDDEN);
    expect(all(DECODED).map((node) => node.textContent)).toEqual(all(DECODED).map(() => ''));
  });

  it('assembles the chart and decodes every HUD, gutter and year text back to its server text', () => {
    const server = all(DECODED).map(collapsed);
    mount();
    scene.render(0, { step: 0, localProgress: 0 });
    intro().progress(1);
    playOut();
    expect(all(DECODED).map(collapsed)).toEqual(server);
    expect(prop(el('[data-ruler-base]'), 'scaleX')).toBe(1);
    expect(all('[data-ruler-tick]').every((tick) => prop(tick, 'scaleY') === 1)).toBe(true);
    // The wipe is cleared once done: an inline clip-path would cut the focus ring and a riding label.
    expect(all('[data-span]').map((node) => node.style.clipPath)).toEqual(all('[data-span]').map(() => ''));
    expect(prop(el('[data-playhead-line]'), 'scaleY')).toBe(1);
    expect([prop(el('[data-playhead-cross]'), 'scale'), prop(el('[data-playhead-cross]'), 'rotation')]).toEqual([1, 0]);
    expect(el('[data-playhead-tag]').style.clipPath).toBe('');
  });

  it('runs the intro for about 1.75s', () => {
    mount();
    expect(intro().duration()).toBeCloseTo(0.45 + 5 * 0.08 + 0.9);
  });

  /** Where the section's top stands in the viewport (happy-dom has no layout). */
  const placeSection = (top: number) => vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 1440, 6000));

  it('waits for ready, then plays the intro when the section enters; hurries it once the pin has started', async () => {
    const create = vi.spyOn(ScrollTrigger, 'create').mockReturnValue({} as ScrollTrigger);
    placeSection(innerHeight + 400); // below the fold
    let arm = () => {};
    mount(new Promise<void>((resolve) => (arm = resolve)));
    scene.render(0.05, { step: 0, localProgress: 0.2 });
    expect(intro().paused()).toBe(true);
    expect(create).not.toHaveBeenCalled();

    arm();
    await Promise.resolve();
    expect(intro().paused()).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    const vars = create.mock.calls[0]![0];
    expect(vars).toMatchObject({ trigger: root, start: 'top 85%', once: true });
    vars.onEnter!({} as ScrollTrigger);
    expect(intro().paused()).toBe(false);
    expect(intro().timeScale()).toBe(1);

    scene.render(0.06, { step: 0, localProgress: 0.25 });
    expect(intro().timeScale()).toBeCloseTo(2.2);
    create.mockRestore();
  });

  // A once-trigger made with the section already past its start (a mode switch back to the pin with
  // the section in view) fires only on the next scroll: the chart must not wait unassembled for it.
  it('plays the intro as it arms when the section has already entered', async () => {
    const create = vi.spyOn(ScrollTrigger, 'create').mockReturnValue({} as ScrollTrigger); // a trigger that does not fire
    placeSection(innerHeight * 0.5);
    mount(Promise.resolve());
    expect(intro().paused()).toBe(true);
    await Promise.resolve();
    expect(intro().paused()).toBe(false);
    expect(intro().timeScale()).toBe(1);
    create.mockRestore();
  });

  it('hurries an intro that has not started once the pin has', async () => {
    placeSection(innerHeight + 400); // below the fold: neither the trigger nor the armed fallback plays it
    mount(Promise.resolve());
    await Promise.resolve();
    expect(intro().paused()).toBe(true);
    scene.render(0.2, { step: 1, localProgress: 0.1 });
    expect(intro().paused()).toBe(false);
    expect(intro().timeScale()).toBeCloseTo(2.2);
  });

  it('renders the playhead from the scroll position', () => {
    mount();
    const position = { step: 1, localProgress: 0.6 };
    scene.render(0.4, position);
    const frame = playheadFrame(position, T, WEIGHTS, EASE.inOut);
    expect(el('[data-playhead-tag]').textContent).toBe(formatYearMonth(tagMonth(frame.date, T)));
    expect(all('[data-span][data-state="active"]')).toEqual([span('work', 1)]);
  });

  it('shows no dimension before the intro’s live cue, then the active one', () => {
    mount();
    scene.render(0.3, AT.job(1));
    const dims = all('[data-dims] > [data-dim]');
    // Pinned CSS hides the dimensions (opacity 0); only the scene shows one, inline.
    const shown = () => dims.filter((dim) => dim.style.opacity === '1').map((dim) => `${dim.dataset.lane} ${dim.dataset.index}`);
    expect(gsap.getTweensOf(dims)).toEqual([]);
    intro().progress(0.84 / intro().duration());
    expect(gsap.getTweensOf(dims)).toEqual([]);
    // The cue redraws the last frame: the dimension shows without waiting for the next scroll.
    intro().progress(1);
    playOut();
    expect(shown()).toEqual(['work 1']);
    scene.render(0.9, AT.education(1));
    playOut();
    expect(shown()).toEqual(['education 1']);
  });

  it('shows no panel before the intro’s live cue, then the step’s panel, read from the scroll', () => {
    mount();
    const active = () => all('[data-swipe-track] > [data-resume-panel][data-active]').map((panel) => panel.dataset.resumePanel);
    expect(el('[data-swipe-track]').style.getPropertyValue('--resume-head-h')).toBe('200px');
    scene.render(0.3, AT.job(1));
    playOut();
    expect(active()).toEqual([]);
    intro().progress(1);
    playOut();
    expect(active()).toEqual(['1']);
    const frame = playheadFrame(AT.job(1), T, WEIGHTS, EASE.inOut);
    expect(frame.read).toBeGreaterThan(0);
    expect(all('[data-resume-panel="1"] [data-list-item][data-state="current"]')).toHaveLength(1);
    scene.render(0.9, AT.education(1));
    playOut();
    expect(active()).toEqual(['3']);
    expect(all('[data-edu-card]').map((card) => card.dataset.state ?? '')).toEqual(['past', 'current', '']);
  });

  it('jumps to a span’s step on click', () => {
    mount();
    span('work', 1).click();
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(1);
    span('education', 2).click();
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(3);
  });

  it.each([
    ['dispose', () => scene.dispose()],
    [
      'a mode switch (the matchMedia context reverts before the scene disposes)',
      () => {
        outer?.revert();
        scene.dispose();
      },
    ],
  ])('disposes to the static markup after %s', async (_, leave) => {
    const server = snapshot();
    // Mounted, rendered and measured with the matchMedia context current, as mountPinnedSection does.
    outer = gsap.context(() => mount(Promise.resolve()));
    const inMode = (run: () => void) => outer!.add(() => run());
    await Promise.resolve();
    inMode(() => scene.render(0.05, { step: 0, localProgress: 0.3 }));
    intro().progress(0.5);
    inMode(() => scene.render(0.3, AT.job(1)));
    intro().progress(1); // live: the Mercadeo dimension draws in
    playOut();
    inMode(() => scene.render(0.31, mercadeoAt(20))); // the label rides ahead of the playhead
    inMode(() => scene.measure?.());
    inMode(() => scene.render(0.32, mercadeoAt(105)));
    inMode(() => scene.render(0.33, mercadeoAt(108))); // it lands behind it, fading in
    inMode(() => scene.render(0.9, AT.education(0))); // mid-flight: the crosshair dropping, a dimension drawing
    // Nothing nests in the mode's context (F4): its revert must not undo what the scene's own dispose restores.
    expect(outer!.data).toEqual([]);
    leave();
    disposed = true;

    // Time passes: a tween the scene started and did not revert would now write its values.
    finishAll();
    expect(snapshot()).toEqual(server);
    expect(all('[data-span]').every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
  });

  // Below 64rem the chart is display:none: a transform clearProps there makes GSAP re-parse the
  // element's transform, which moves it under <html> and back, with forced layouts.
  it('clears the drawn transforms as the intro finishes, so dispose leaves them alone', async () => {
    mount(Promise.resolve());
    await Promise.resolve();
    scene.render(0, AT.job(0));
    intro().progress(1);
    playOut();
    const drawn = [el('[data-ruler-base]'), ...all('[data-ruler-tick]'), el('[data-playhead-line]')];
    expect(drawn.filter((node) => node.style.transform !== '')).toEqual([]);
    const reparent = vi.spyOn(document.documentElement, 'appendChild');
    const set = vi.spyOn(gsap, 'set');
    scene.dispose();
    disposed = true;
    const cleared = set.mock.calls.flatMap(([targets, vars]) => (String(vars.clearProps ?? '').includes('transform') ? gsap.utils.toArray<Element>(targets) : []));
    expect(reparent.mock.calls.filter(([node]) => drawn.includes(node as HTMLElement))).toEqual([]);
    expect(cleared.filter((node) => drawn.includes(node as HTMLElement))).toEqual([]);
    set.mockRestore();
    reparent.mockRestore();
  });

  it('forgets finished tweens over a long session and still disposes to the static markup', async () => {
    const server = snapshot();
    mount(Promise.resolve());
    await Promise.resolve();
    const ctx = vi.mocked(detachedContext).mock.results.at(-1)!.value as gsap.Context;
    scene.render(0, AT.job(0));
    intro().progress(1);
    playOut();
    const laps = [AT.job(0), AT.job(1), AT.job(2), AT.education(0), AT.education(1), AT.education(2)];
    const recorded: number[] = [];
    for (let change = 1; change <= 30; change++) {
      scene.render(0.5, laps[change % laps.length]!);
      recorded.push((ctx.data as unknown[]).length);
      playOut();
    }
    // Steady state: a lap records no more than the one before it.
    expect(recorded.slice(18, 24)).toEqual(recorded.slice(12, 18));
    scene.render(0.3, AT.job(1)); // left mid-flight
    scene.dispose();
    disposed = true;
    finishAll();
    expect(snapshot()).toEqual(server);
  });

  // The controller leaves a scene that fails to mount unpinned: nothing built before the failure may
  // outlive it (split panels, the chart's tweens in the context, bound buttons).
  it.each([
    ['the panels', () => vi.mocked(createResumePanels).mockImplementationOnce(() => {
      throw new Error('panels');
    })],
    ['the span jumps', () => vi.mocked(bindSpanJumps).mockImplementationOnce(() => {
      throw new Error('jumps');
    })],
  ])('undoes what it built, in reverse, when building %s throws, then rethrows', (_, fail) => {
    const server = snapshot();
    fail();
    expect(() => mount()).toThrow();
    disposed = true;

    // Time passes: a tween the scene started and did not revert would now write its values.
    finishAll();
    expect(snapshot()).toEqual(server);
    expect(gsap.getTweensOf(el('[data-playhead-cross]'))).toEqual([]);
    // The buttons are back as the server sent them: disabled, and a click jumps nowhere.
    expect(all('[data-span]').every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    all('[data-span]').forEach((button) => button.click());
    expect(controls.scrollToStep).not.toHaveBeenCalled();
  });

  it('does not arm the intro once disposed', async () => {
    const create = vi.spyOn(ScrollTrigger, 'create');
    let arm = () => {};
    mount(new Promise<void>((resolve) => (arm = resolve)));
    scene.dispose();
    disposed = true;
    arm();
    await Promise.resolve();
    expect(create).not.toHaveBeenCalled();
    create.mockRestore();
  });
});

let outer: gsap.Context | null = null;
