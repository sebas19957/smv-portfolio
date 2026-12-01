// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import gsap, { ScrollTrigger } from '../../shared/motion/gsap';
import type { PinnedControls } from '../../shared/motion/pinned/pinned-section';
import { createStepModel } from '../../shared/motion/pinned/step-model';
import { SWAP } from './assemble';
import { createProductStage } from './product-stage';
import { projectStepWeights } from './projects-model';
import type { ProjectsRail } from './projects-rail';
import { createProjectsScene, type ProjectsScene } from './projects-scene';
import { projectsMarkup, settleAll, snapshot, stubProjectsLayout, TAB_BOX } from './projects.fixture';

vi.mock('./product-stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./product-stage')>();
  return { ...actual, createProductStage: vi.fn(actual.createProductStage) };
});

/** Parts per product. */
const COUNTS = [2, 1, 3];
/** The info elements the scene tweens, the split summary lines aside (SplitText styles those itself). */
const INFO_PARTS = '[data-xv-meta-row], [data-xv-tabs], [data-xv-tab], [data-xv-line-in], [data-xv-part-title], [data-xv-team], [data-xv-chips] > li, [data-xv-actions]';

describe('createProjectsScene', () => {
  let root: HTMLElement;
  let scene: ProjectsScene;
  let controls: PinnedControls & { scrollToStep: Mock<PinnedControls['scrollToStep']> };
  let rail: ProjectsRail & { set: Mock<ProjectsRail['set']> };
  let disposed = false;

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string, scope: ParentNode = root) => [...scope.querySelectorAll<HTMLElement>(selector)];
  const product = (i: number) => el(`[data-xv-product="${i}"]`);
  const tabs = (i: number) => all('[data-xv-tab]', product(i));
  const panels = (i: number) => all('[data-xv-panels] > [data-xv-panel]', product(i));
  const plates = (i: number) => all('[data-xv-axo] > [data-xv-plate]', product(i));
  const marked = (i: number, name: string) => all(`[data-xv-product][${name}]`).map((node) => Number(node.dataset.xvProduct)).filter((k) => i < 0 || k === i);
  const shown = () => marked(-1, 'data-xv-shown');
  const active = () => marked(-1, 'data-xv-active');
  const sources = (i: number) => all('img[data-xv-src]', product(i)).map((img) => img.getAttribute('src'));
  /** Info parts of product `i` left with an inline style. */
  const styled = (i: number) => all(INFO_PARTS, product(i)).filter((node) => node.getAttribute('style'));
  const next = () => el('[data-xv-next]') as HTMLButtonElement;
  /** A scrubbed frame resting inside `step`. */
  const at = (step: number) => scene.render(0.05 + step * 0.3, { step, localProgress: 0.2 });

  function mount(ready: Promise<void> = new Promise(() => {})): void {
    scene = createProjectsScene(root, controls, { ready, rail });
    scene.measure?.();
  }

  /** Mounted with the preloader done, then a first frame inside the pin. */
  async function start(): Promise<void> {
    mount(Promise.resolve());
    await Promise.resolve();
    at(0);
  }

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup(COUNTS);
    root = document.querySelector<HTMLElement>('[data-xv]')!;
    stubProjectsLayout(root);
    controls = { model: createStepModel(projectStepWeights(COUNTS)), scrollToStep: vi.fn<PinnedControls['scrollToStep']>() };
    rail = { set: vi.fn<ProjectsRail['set']>(), progress: vi.fn<ProjectsRail['progress']>(), clear: vi.fn<ProjectsRail['clear']>(), dispose: vi.fn<() => void>() };
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) scene.dispose();
    outer?.kill();
    outer = null;
    settleAll();
    document.body.innerHTML = '';
  });

  it('shows nothing before ready, and assembles the located product once started', async () => {
    let arm = () => {};
    mount(new Promise<void>((resolve) => (arm = resolve)));
    scene.render(0.05, { step: 0, localProgress: 0.05 });
    expect(shown()).toEqual([]);
    expect(sources(0).every((src) => src === null)).toBe(true);

    arm();
    await Promise.resolve();
    scene.render(0.05, { step: 0, localProgress: 0.05 });
    expect(active()).toEqual([0]);
    expect(shown()).toEqual([0]);
    expect(rail.set).toHaveBeenLastCalledWith(0);
    expect(el('[data-xv-next-bar]').style.transform).toBe('scaleX(0.0500)');
    expect(sources(0).every((src) => src !== null)).toBe(true);
    expect(sources(1).every((src) => src !== null)).toBe(true); // the next step
    expect(sources(2).every((src) => src === null)).toBe(true);
  });

  it('hands over on a step change: the old product exits while the new one enters', async () => {
    await start();
    settleAll();
    at(1);
    expect(active()).toEqual([1]);
    expect(shown()).toEqual([0, 1]);
    settleAll();
    expect(shown()).toEqual([1]);
    expect(styled(0)).toEqual([]);
    expect(all('.xv-line', product(0)).filter((line) => line.style.transform !== '')).toEqual([]);
  });

  it('holds the shown product during a jump until the target step', async () => {
    await start();
    scene.jump(2);
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(2);
    at(1);
    expect(active()).toEqual([0]);
    at(2);
    expect(active()).toEqual([2]);
  });

  it('selects a part from its tab: aria, panel, plate gap and accent', async () => {
    await start();
    settleAll();
    const [, tab] = tabs(0);
    tab.click();
    expect(tab.getAttribute('aria-selected')).toBe('true');
    // The panels cross-fade (F7): the old one stays on until the swap reaches SWAP.at.
    expect(panels(0).map((panel) => panel.hasAttribute('data-xv-on'))).toEqual([true, false]);
    const swap = gsap.getTweensOf(panels(0)[0].querySelector('[data-xv-part-title]')!).find((tween) => tween.progress() < 1)!.parent!;
    swap.time(SWAP.at - 0.01);
    expect(panels(0).map((panel) => panel.hasAttribute('data-xv-on'))).toEqual([true, false]);
    swap.time(SWAP.at + 0.01);
    expect(panels(0).map((panel) => panel.hasAttribute('data-xv-on'))).toEqual([false, true]);

    settleAll();
    const [lead, picked] = panels(0);
    expect(picked.hasAttribute('data-xv-on')).toBe(true);
    expect(plates(0).map((plate) => plate.hasAttribute('data-xv-selected'))).toEqual([false, true]);
    expect(product(0).classList.contains(`accent-${picked.dataset.xvAccent}`)).toBe(true);
    expect(product(0).classList.contains(`accent-${lead.dataset.xvAccent}`)).toBe(false);
    expect(el('[data-xv-cur-part]').textContent).toBe(`— ${tab.dataset.xvLabel}`);
    const indicator = el('[data-xv-product="0"] [data-xv-ind]');
    expect(gsap.getProperty(indicator, 'x')).toBe(TAB_BOX.pitch);
    expect(gsap.getProperty(indicator, 'scaleX')).toBe(TAB_BOX.width);
    expect(styled(0)).toEqual([]);
  });

  it('leaves the actions unclipped after a part swap during the enter, and back', async () => {
    await start();
    tabs(0)[1].click(); // the enter's actions wipe is still running: the swap overwrites it
    settleAll();
    tabs(0)[0].click();
    settleAll();
    const actions = panels(0)[0].querySelector<HTMLElement>('[data-xv-actions]')!;
    expect(actions.getAttribute('style') ?? '').not.toContain('clip-path');
    expect(styled(0)).toEqual([]);
  });

  it('selects the part of a clicked plate', async () => {
    await start();
    settleAll();
    plates(0)[1].click();
    expect(tabs(0).map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(plates(0)[1].hasAttribute('data-xv-selected')).toBe(true);
  });

  it('reveals a deep-linked part at once', async () => {
    await start();
    scene.reveal(2, 2);
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(2, { immediate: true });
    expect(tabs(2).map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
    expect(panels(2).map((panel) => panel.hasAttribute('data-xv-on'))).toEqual([false, false, true]);
    expect(sources(2).every((src) => src !== null)).toBe(true);
    at(1);
    expect(active()).toEqual([0]);
    at(2);
    expect(active()).toEqual([2]);
    expect(plates(2).map((plate) => plate.hasAttribute('data-xv-selected'))).toEqual([false, false, true]);
  });

  it('reveals another part of the product already shown, at once and without a handover', async () => {
    await start();
    settleAll();
    scene.reveal(0, 1);
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(0, { immediate: true });
    expect(tabs(0).map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(panels(0).map((panel) => panel.hasAttribute('data-xv-on'))).toEqual([false, true]);
    expect(plates(0).map((plate) => plate.hasAttribute('data-xv-selected'))).toEqual([false, true]);
    settleAll();
    expect(el('[data-xv-cur-part]').textContent).toBe(`— ${tabs(0)[1].dataset.xvLabel}`);
    at(0);
    expect(shown()).toEqual([0]);
    expect(active()).toEqual([0]);
  });

  it('jumps to the next product from the Next button', async () => {
    await start();
    next().click();
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(1);
    at(1);
    next().click();
    expect(controls.scrollToStep).toHaveBeenLastCalledWith(2);
  });

  it('rolls the counter and decodes the footer to the shown product', async () => {
    await start();
    at(2);
    settleAll();
    const columns = all('[data-xv-odo-col]').map((col) => Number(gsap.getProperty(col, 'yPercent')));
    expect(columns[0]).toBeCloseTo(0);
    expect(columns[1]).toBeCloseTo(-30);
    expect(el('[data-xv-cur-name]').textContent).toBe(product(2).dataset.xvName);
    expect(el('[data-xv-cur-part]').textContent).toBe(`— ${tabs(2)[0].dataset.xvLabel}`);
    expect(next().disabled).toBe(true);
    expect(next().getAttribute('aria-label')).toBe(root.dataset.xvEnd);
    expect(el('[data-xv-next-name]').textContent).toBe(root.dataset.xvEnd);

    at(0);
    settleAll();
    expect(next().disabled).toBe(false);
    expect(next().getAttribute('aria-label')).toBe(`Next: ${product(1).dataset.xvName}`);
    expect(el('[data-xv-next-name]').textContent).toBe(product(1).dataset.xvName);
  });

  it('keeps the second of two jumps gated until its target, and lets a reveal go after its hold', async () => {
    await start();
    settleAll();
    const delayed = vi.spyOn(gsap, 'delayedCall');
    scene.jump(1);
    scene.jump(2);
    const [first, second] = delayed.mock.results.map((result) => result.value as gsap.core.Tween);
    first.progress(1); // where the first jump's hold would have run out
    at(1);
    expect(active()).toEqual([0]);
    second.progress(1); // the second's hold runs out: the scroll is followed again
    expect(active()).toEqual([1]);

    settleAll();
    scene.reveal(2, 1);
    const hold = delayed.mock.results.at(-1)!.value as gsap.core.Tween;
    at(0); // the immediate scroll did not land on the product
    expect(active()).toEqual([1]);
    hold.progress(1);
    expect(active()).toEqual([0]);
    delayed.mockRestore();
  });

  it('never shows more than two products, and one active, through quick step changes', async () => {
    await start();
    for (const step of [1, 2, 0, 1, 2]) {
      at(step);
      expect(shown().length).toBeLessThanOrEqual(2);
      expect(active()).toEqual([step]);
    }
    settleAll();
    expect(shown()).toEqual([2]);
    expect(styled(0)).toEqual([]);
    expect(styled(1)).toEqual([]);
  });

  it('settles A to B to A, and a swap then a step change, with A fully shown', async () => {
    await start();
    settleAll();
    at(1);
    at(0);
    settleAll();
    expect(shown()).toEqual([0]);
    expect(active()).toEqual([0]);
    expect(styled(0)).toEqual([]);
    expect(all('.xv-line', product(0)).filter((line) => line.style.transform !== '')).toEqual([]);

    tabs(0)[1].click();
    at(1);
    settleAll();
    expect(shown()).toEqual([1]);
    expect(panels(0).map((panel) => panel.hasAttribute('data-xv-on'))).toEqual([false, true]);
    expect(styled(0)).toEqual([]);

    at(0);
    settleAll();
    expect(shown()).toEqual([0]);
    expect(tabs(0)[1].getAttribute('aria-selected')).toBe('true');
    expect(styled(0)).toEqual([]);
  });

  it('loads the plate images of a jump target ahead of the scroll', async () => {
    await start();
    expect(sources(2).every((src) => src === null)).toBe(true);
    scene.jump(2);
    expect(sources(2).every((src) => src !== null)).toBe(true);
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
  ])('leaves the server markup after %s', async (_, leave) => {
    const server = snapshot(root);
    // In view, so the frame draws (the floor grid, the gizmo, the angle readout, the stacks).
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1440, 6000));
    // Mounted, rendered and measured with the matchMedia context current, as mountPinnedSection does.
    outer = gsap.context(() => mount(Promise.resolve()));
    const inMode = (run: () => void) => outer!.add(() => run());
    await Promise.resolve();
    inMode(() => at(0));
    settleAll();
    gsap.ticker.tick();
    tabs(0)[1].click(); // a part swap runs
    inMode(() => at(2)); // product 0 leaves mid-swap, product 2 assembles
    tabs(2)[1].click(); // a swap mid-assemble
    inMode(() => scene.measure?.());
    inMode(() => at(2));
    gsap.ticker.tick();
    expect(el('[data-xv-grid]').style.transform).toContain('rotateX(');
    expect(el('[data-xv-axis="x"]').getAttribute('x2')).not.toBeNull();
    expect(all('[data-xv-product="2"] [data-xv-plate]').every((plate) => plate.style.transform !== '')).toBe(true);
    // Nothing nests in the mode's context: its revert must not undo what the scene's own dispose restores.
    expect(outer!.data).toEqual([]);
    leave();
    disposed = true;

    // Time passes: a tween the scene started and did not revert would now write its values.
    settleAll();
    expect(snapshot(root)).toEqual(server);
    expect(next().disabled).toBe(true);
  });

  it('undoes a partial build and rethrows when a product fails to build', () => {
    const server = snapshot(root);
    const real = vi.mocked(createProductStage).getMockImplementation()!;
    // Product 0 is built whole (splits, stage, tabs); product 1 fails at its stage, its splits made.
    vi.mocked(createProductStage)
      .mockImplementationOnce(real)
      .mockImplementationOnce(() => {
        throw new Error('stage');
      });
    expect(() => mount()).toThrow('stage');
    disposed = true;

    settleAll();
    expect(all('[role="tabpanel"]')).toEqual([]);
    expect(all('.xv-line')).toEqual([]);
    expect(snapshot(root)).toEqual(server);
    tabs(0)[1].click(); // no listener is left behind
    expect(tabs(0).map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false']);
  });

  it('restores everything else when a stage fails to dispose, then rethrows its error', async () => {
    const server = snapshot(root);
    const real = vi.mocked(createProductStage).getMockImplementation()!;
    // Product 1's stage restores its own markup, then throws.
    vi.mocked(createProductStage)
      .mockImplementationOnce(real)
      .mockImplementationOnce((el, context) => {
        const stage = real(el, context);
        const { dispose } = stage;
        return Object.assign(stage, {
          dispose: () => {
            dispose();
            throw new Error('stage dispose');
          },
        });
      });
    await start();
    settleAll();
    tabs(0)[1].click();
    expect(() => scene.dispose()).toThrow('stage dispose');
    disposed = true;

    settleAll();
    expect(snapshot(root)).toEqual(server);
  });

  it('writes the HUD texts back when arming the scene fails', async () => {
    const hud = () => all('[data-xv-hud-text]').map((node) => node.textContent);
    const server = hud();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const create = vi.spyOn(ScrollTrigger, 'create').mockImplementation(() => {
      throw new Error('arm');
    });
    mount(Promise.resolve());
    expect(hud().every((text) => text === '')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0)); // the ready callback, then its catch
    expect(hud()).toEqual(server);
    expect(error).toHaveBeenCalled();
    create.mockRestore();
    error.mockRestore();
  });

  it('builds nothing when disposed before ready', async () => {
    const server = snapshot(root);
    const create = vi.spyOn(ScrollTrigger, 'create');
    let arm = () => {};
    mount(new Promise<void>((resolve) => (arm = resolve)));
    scene.dispose();
    disposed = true;
    arm();
    await Promise.resolve();
    settleAll();
    expect(create).not.toHaveBeenCalled();
    expect(snapshot(root)).toEqual(server);
    create.mockRestore();
  });
});

let outer: gsap.Context | null = null;
