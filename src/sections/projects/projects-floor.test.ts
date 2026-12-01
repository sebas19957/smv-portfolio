// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REST } from './exploded-geometry';
import { createFloorView, GIZMO, GRID, type FloorView } from './projects-floor';
import { FLOOR, projectsMarkup, snapshot, stubProjectsLayout } from './projects.fixture';

describe('createFloorView', () => {
  let root: HTMLElement;
  let stage: HTMLElement;
  let floor: FloorView;
  let server: string[];

  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const grid = () => el('[data-xv-grid]');

  beforeEach(() => {
    document.body.innerHTML = projectsMarkup([1]);
    root = document.querySelector<HTMLElement>('[data-xv]')!;
    stubProjectsLayout(root);
    stage = root.querySelector<HTMLElement>('[data-pin-stage]')!;
    server = snapshot(root);
    floor = createFloorView(root, stage);
  });

  afterEach(() => {
    floor.dispose();
    document.body.innerHTML = '';
  });

  it('measures the floor box as the stage', () => {
    expect(floor.measure()).toEqual(FLOOR);
  });

  it('draws the grid under the placed origin, the gizmo and the readout at the rest view', () => {
    floor.measure();
    floor.place({ x: 100, y: 200 });
    const view = floor.draw(0.5, null, 0); // no time passes: the view stays at rest
    expect(view.tilt).toBeCloseTo(REST.tilt);
    expect(view.turn).toBeCloseTo(REST.turn);
    expect(grid().style.transform.startsWith('translate3d(100.00px, 200.00px, 0) rotateX(')).toBe(true);
    expect(grid().style.transform.endsWith(`translate3d(${-GRID.half}px, ${-GRID.half}px, ${GRID.depth}px)`)).toBe(true);
    const x = el('[data-xv-axis="x"]');
    expect([x.getAttribute('x1'), x.getAttribute('y1')]).toEqual([GIZMO.left.toFixed(1), (FLOOR.height - GIZMO.bottom).toFixed(1)]);
    expect(el('[data-xv-angle-readout]').textContent).toBe('AXO 56° / 36°');
  });

  it('writes only what changed', () => {
    floor.measure();
    floor.draw(0.5, null, 0);
    const set = vi.spyOn(grid().style, 'setProperty');
    const attr = vi.spyOn(el('[data-xv-axis="y"]'), 'setAttribute');
    floor.draw(0.5, null, 0);
    expect(set).not.toHaveBeenCalled();
    expect(attr).not.toHaveBeenCalled();
  });

  it('chases the scroll, the pointer and the origin over time', () => {
    floor.measure();
    floor.place({ x: 0, y: 0 });
    stage.dispatchEvent(new MouseEvent('pointermove', { clientX: window.innerWidth, clientY: 0 }));
    const view = floor.draw(1, { x: 300, y: 300 }, 1 / 60);
    expect(view.turn).toBeGreaterThan(REST.turn); // scrolled to the end and pointing right: it turns less
    const [, fx, fy] = /translate3d\(([\d.]+)px, ([\d.]+)px, 0\)/.exec(grid().style.transform)!.map(Number);
    expect(fx).toBeGreaterThan(0);
    expect(fx).toBeLessThan(300);
    expect(fy).toBeCloseTo(fx, 6);
  });

  it('writes back the server markup on dispose', () => {
    floor.measure();
    for (let frame = 0; frame < 30; frame++) floor.draw(1, { x: 300, y: 300 }, 0.05);
    expect(el('[data-xv-angle-readout]').textContent).not.toBe('AXO 56° / 36°');
    floor.dispose();
    expect(snapshot(root)).toEqual(server);
  });
});
