// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap from '../../shared/motion/gsap';
import { ASSEMBLE_MAX } from './assemble';
import { callouts, explodedZ, plateOutline, plateSize, REST, sceneOrigin, type Size } from './exploded-geometry';
import { createProductStage, type ProductStage } from './product-stage';
import { projectsMarkup, settleAll, snapshot } from './projects.fixture';

const STAGE: Size = { width: 760, height: 620 };
const PLATE = plateSize(STAGE);
const PLATES = 3;

describe('createProductStage', () => {
  let product: HTMLElement;
  let ctx: gsap.Context;
  let stage: ProductStage;
  let disposed: boolean;
  /** The callout tag and sub texts, and the whole product, as the server rendered them. */
  let serverTexts: string[];
  let server: string[];

  const el = (selector: string) => product.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...product.querySelectorAll<HTMLElement>(selector)];
  const plates = () => all('[data-xv-plate]');
  const texts = () => all('[data-xv-call-tag], [data-xv-call-sub]').map((node) => node.textContent);
  /** The z term of a plate's `translate3d`, px. */
  const zOf = (plate: HTMLElement) => Number(/translate3d\([^,]+,[^,]+,\s*(-?[\d.]+)px\)/.exec(plate.style.transform)?.[1]);
  const zs = () => plates().map(zOf);
  const exploded = (selected: number, size: Size = STAGE, rise = PLATE.rise) => explodedZ(PLATES, selected, size.height, rise);
  const expectZ = (expected: readonly number[], digits = 1) => {
    const actual = zs();
    expect(actual).toHaveLength(expected.length);
    actual.forEach((z, i) => expect(z).toBeCloseTo(expected[i], digits));
  };
  /** Runs a whole assemble and draws it at rest. */
  const assemble = () => {
    stage.enter(1, true);
    settleAll();
    stage.render(REST);
  };

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup([PLATES]);
    product = document.querySelector<HTMLElement>('[data-xv-product="0"]')!;
    serverTexts = texts();
    server = snapshot(product);
    ctx = detachedContext(product);
    stage = createProductStage(product, ctx);
    stage.setGeometry(STAGE, PLATE);
    disposed = false;
  });

  afterEach(() => {
    if (!disposed) {
      stage.dispose();
      ctx.revert();
    }
    settleAll();
    document.body.innerHTML = '';
  });

  it('assembles within 1.2s and ends exploded, cornered and decoded', () => {
    const tl = stage.enter(1, true);
    expect(stage.visible).toBe(true);
    expect(tl.totalDuration()).toBeLessThanOrEqual(ASSEMBLE_MAX);
    settleAll();
    stage.render(REST);

    expectZ(exploded(0));
    plates().forEach((plate) => expect(plate.style.transform.startsWith('translate3d(-151.5px, -94.5px,')).toBe(true));
    all('[data-xv-face], [data-xv-edge]').forEach((leaf) => expect(leaf.style.opacity).toBe('1'));
    all('[data-xv-corner]').forEach((corner) => {
      expect(gsap.getProperty(corner, 'rotation')).toBe(0);
      expect(gsap.getProperty(corner, 'scaleX')).toBe(1);
      expect(gsap.getProperty(corner, 'scaleY')).toBe(1);
    });
    expect(texts()).toEqual(serverTexts);
    expect(el('[data-xv-lines]').style.opacity).toBe('1');
    expect(el('[data-xv-callouts]').style.opacity).toBe('1');
    expect(el('[data-xv-callouts]').style.visibility).toBe('');

    // The annotations follow the geometry: the origin, a callout box and its dot.
    const origin = sceneOrigin(exploded(0), STAGE);
    expect(stage.origin.x).toBeCloseTo(origin.x, 2);
    expect(stage.origin.y).toBeCloseTo(origin.y, 2);
    const [first] = callouts(exploded(0), plateOutline(PLATE, REST), origin, REST.tilt);
    expect(el('[data-xv-callout="0"]').style.transform).toContain(`translate3d(${first.box.x.toFixed(1)}px, ${first.box.y.toFixed(1)}px,`);
    expect(el('[data-xv-call-dot="0"]').getAttribute('cx')).toBe(first.dot.x.toFixed(1));
    expect(el('[data-xv-lines]').getAttribute('viewBox')).toBe('0 0 760 620');
  });

  it('re-lays an assembled stack at once on an instant select', () => {
    assemble();
    stage.select(1, { instant: true });
    stage.render(REST);
    expectZ(exploded(1));
  });

  it('interrupts the assemble: the exit starts where the plates are', () => {
    stage.enter(1, false).progress(0.3);
    stage.render(REST);
    const before = zs();
    const onDone = vi.fn();
    stage.exit(1, onDone);
    stage.render(REST);
    zs().forEach((z, i) => expect(z).toBeCloseTo(before[i], 2));
    settleAll();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(stage.visible).toBe(false);
  });

  it('widens the gap above the selected plate and outlines it', () => {
    assemble();
    stage.select(2);
    settleAll();
    stage.render(REST);
    expectZ(exploded(2));
    expect(all('[data-xv-selected]')).toEqual([
      el('[data-xv-plate="2"]'),
      el('[data-xv-call-line="2"]'),
      el('[data-xv-call-dot="2"]'),
      el('[data-xv-callout="2"]'),
    ]);
  });

  it('writes nothing after dispose and ctx.revert', () => {
    stage.enter(1, true).progress(0.8);
    // The callouts are mid-decode: their tweens have rendered, so a revert would write their start text.
    gsap.getTweensOf(all('[data-xv-call-tag]')).forEach((tween) => tween.progress(0.5));
    stage.render(REST);
    stage.select(2);
    stage.exit(1, vi.fn()).progress(0.4);
    stage.render(REST);

    stage.dispose();
    ctx.revert();
    disposed = true;
    settleAll();
    stage.render(REST);
    stage.select(1);

    all('[data-xv-plate], [data-xv-face], [data-xv-edge], [data-xv-corner], [data-xv-callout], [data-xv-callouts], [data-xv-axo], [data-xv-lines]').forEach(
      (node) => expect(node.hasAttribute('style')).toBe(false),
    );
    all('[data-xv-leader], [data-xv-call-line], [data-xv-call-dot]').forEach((node) => {
      ['x1', 'y1', 'x2', 'y2', 'cx', 'cy'].forEach((name) => expect(node.hasAttribute(name)).toBe(false));
    });
    expect(all('[data-xv-selected]')).toEqual([]);
    expect(texts()).toEqual(serverTexts);
    expect(snapshot(product)).toEqual(server);
  });

  it('finishes a stale exit at once (preflight F5)', () => {
    assemble();
    const onDone = vi.fn();
    stage.exit(-1, onDone).progress(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(stage.visible).toBe(false);
    // A hidden stage draws nothing.
    const drawn = snapshot(product);
    stage.render({ tilt: 1, turn: 0.2 });
    expect(snapshot(product)).toEqual(drawn);
  });

  it('keeps a product that comes back during its exit (preflight F6)', () => {
    assemble();
    const onDone = vi.fn();
    stage.exit(1, onDone).progress(0.5);
    stage.enter(-1, true);
    settleAll();
    stage.render(REST);
    expect(onDone).not.toHaveBeenCalled();
    expect(stage.visible).toBe(true);
    expectZ(exploded(0));
    all('[data-xv-face], [data-xv-edge]').forEach((leaf) => expect(leaf.style.opacity).toBe('1'));
    expect(texts()).toEqual(serverTexts);
  });

  it('explodes to a plate selected while hidden (a deep link)', () => {
    stage.select(2, { instant: true });
    expect(el('[data-xv-plate="2"]').hasAttribute('data-xv-selected')).toBe(true);
    stage.enter(1, false);
    settleAll();
    stage.render(REST);
    expectZ(exploded(2));
  });

  it('explodes to a plate selected before the explode starts', () => {
    stage.enter(1, false).progress(0.1);
    stage.select(1);
    settleAll();
    stage.render(REST);
    expectZ(exploded(1));
    expect(all('[data-xv-plate][data-xv-selected]')).toEqual([el('[data-xv-plate="1"]')]);
  });

  it('re-lays a visible, idle stack when the geometry changes', () => {
    assemble();
    const size: Size = { width: 900, height: 720 };
    const plate = plateSize(size);
    stage.setGeometry(size, plate);
    stage.render(REST);
    expectZ(exploded(0, size, plate.rise));
    expect(plates()[0].style.transform.startsWith(`translate3d(${-plate.width / 2}px, ${-plate.height / 2}px,`)).toBe(true);
    expect(el('[data-xv-lines]').getAttribute('viewBox')).toBe('0 0 900 720');
  });

  it('writes a frame only where a value changed', () => {
    assemble();
    const [plate] = plates();
    plate.style.transform = 'none';
    stage.render(REST);
    expect(plate.style.transform).toBe('none');
  });

  it('forgets finished tweens at each activation', () => {
    assemble();
    for (let k = 1; k <= 12; k++) {
      stage.select(k % PLATES);
      settleAll();
    }
    expect((ctx.data as unknown[]).length).toBeLessThan(10);
  });
});
