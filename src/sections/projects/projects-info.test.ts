// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detachedContext } from '../../shared/motion/detached-context';
import gsap, { SplitText } from '../../shared/motion/gsap';
import { SWAP } from './assemble';
import { plateSize } from './exploded-geometry';
import { bindPartTabs, type PartTabs } from './part-tabs';
import { createProductStage, type ProductStage } from './product-stage';
import { enterInfo, finishExit, infoElements, leaveInfo, readInfo, swapInfo, type InfoProduct } from './projects-info';
import { FLOOR, projectsMarkup, settleAll } from './projects.fixture';

/** Parts of the one product. */
const PARTS = 3;

describe('projects-info', () => {
  let li: HTMLElement;
  let ctx: gsap.Context;
  let stage: ProductStage;
  let tabs: PartTabs;
  let splits: SplitText[];
  let product: InfoProduct;

  const all = (selector: string) => [...li.querySelectorAll<HTMLElement>(selector)];
  const panelsOn = () => all('[data-xv-panels] > [data-xv-panel]').map((panel) => panel.hasAttribute('data-xv-on'));
  /** Info elements (and split lines) left with an inline style. */
  const styled = () => [...infoElements(li), ...all('.xv-line')].filter((node) => node.getAttribute('style')?.match(/opacity|transform|clip-path/));
  const actions = (k: number) => all('[data-xv-actions]')[k];

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup([PARTS]);
    li = document.querySelector<HTMLElement>('[data-xv-product="0"]')!;
    ctx = detachedContext(li);
    stage = createProductStage(li, ctx);
    stage.setGeometry(FLOOR, plateSize(FLOOR));
    tabs = bindPartTabs(li, () => {});
    splits = [];
    const split = (el: HTMLElement | null) => {
      if (!el) return null;
      const made = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'xv-line', aria: 'none' });
      splits.push(made);
      return made;
    };
    product = { ...readInfo(li, split), el: li, stage, tabs };
  });

  afterEach(() => {
    product.swap?.kill();
    product.info?.kill();
    tabs.dispose();
    stage.dispose();
    splits.forEach((made) => made.revert());
    ctx.revert();
    settleAll();
    document.body.innerHTML = '';
  });

  it('reads the info column as the server rendered it, nothing running', () => {
    expect(product.parts.map((part) => part.label)).toEqual(['Frontend', 'Mobile app', 'Backend']);
    expect(product.parts[0].fades.map((el) => el.dataset.xvPartTitle !== undefined || el.dataset.xvTeam !== undefined)).toEqual([true, true]);
    expect(product.parts[1].fades).toHaveLength(1); // no team note
    expect(product.metaText).toBe('Personal — 3 parts');
    expect([product.info, product.swap, product.exit, product.leaving]).toEqual([null, null, null, null]);
  });

  it('enters: marks the product shown and active, and settles with no inline style', () => {
    enterInfo(product, 1, false, ctx);
    expect(li.hasAttribute('data-xv-active')).toBe(true);
    expect(li.hasAttribute('data-xv-shown')).toBe(true);
    expect(actions(0).style.clipPath).not.toBe(''); // the wipe's start state renders at once
    settleAll();
    expect(styled()).toEqual([]);
    expect(stage.visible).toBe(true);
  });

  it('leaves: the product is no longer shown once both its info and its stack are done', () => {
    enterInfo(product, 1, false, ctx);
    settleAll();
    leaveInfo(product, 1, ctx);
    expect(li.hasAttribute('data-xv-active')).toBe(false);
    expect(li.hasAttribute('data-xv-shown')).toBe(true);
    finishExit(product);
    expect(li.hasAttribute('data-xv-shown')).toBe(false);
    expect([product.info, product.exit, product.leaving]).toEqual([null, null, null]);
    expect(styled()).toEqual([]);
  });

  it('swaps parts: the old one fades out, the panel switches at SWAP.at, the new one comes in', () => {
    enterInfo(product, 1, false, ctx);
    settleAll();
    tabs.select(2, { showPanel: false });
    swapInfo(product, 0, 2, ctx);
    const swap = product.swap!;
    swap.time(SWAP.at - 0.01);
    expect(panelsOn()).toEqual([true, false, false]);
    expect(Number(gsap.getProperty(actions(0), 'opacity'))).toBe(0);
    swap.time(SWAP.at + 0.01);
    expect(panelsOn()).toEqual([false, false, true]);
    settleAll();
    expect(product.swap).toBeNull();
    expect(styled()).toEqual([]);
  });

  it('clears the actions wipe of an enter that a swap overwrote', () => {
    enterInfo(product, 1, false, ctx);
    tabs.select(1, { showPanel: false });
    swapInfo(product, 0, 1, ctx); // the enter's wipe on part 0's actions is still running
    settleAll();
    expect(actions(0).getAttribute('style') ?? '').not.toContain('clip-path');
    expect(styled()).toEqual([]);
  });
});
