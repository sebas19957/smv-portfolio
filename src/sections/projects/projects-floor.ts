import { fillTemplate } from '../../i18n/template';
import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes } from '../../shared/lib/inline-style';
import { createWriteMemo } from '../../shared/lib/write-memo';
import { angleReadout, approach, AXO, REST, tiltTarget, TILT, type Angles, type Point, type Size } from './exploded-geometry';
import { recordText, restoreTexts } from './recorded-text';

/** Floor grid: half of its 1500px side, and its depth below the bottom plate (−T − 46). */
export const GRID = { half: 750, depth: -(AXO.thickness + 46) } as const;
/** Axis gizmo: origin (from the floor's bottom-left), axis length, label distance (× length) and nudge. */
export const GIZMO = { left: 34, bottom: 40, length: 30, label: 1.32, dx: -3, dy: 3 } as const;
const AXES = ['x', 'y', 'z'] as const;
/** The gizmo attributes the view writes: each axis line's segment, each label's position. */
const COORDS = ['x1', 'y1', 'x2', 'y2', 'x', 'y'] as const;

export interface FloorView {
  /** Reads the floor's box: the stage every stack lays out in. */
  measure(): Size;
  /** Puts the grid under `origin` at once (after a measure). */
  place(origin: Point): void;
  /**
   * One frame of `dt` seconds: the view chases its tilt (the scroll `progress` and the pointer), the
   * grid follows `origin` (when there is one) and turns with the view, the gizmo and the angle
   * readout follow it. Writes only what changed; returns the view to draw the stacks at.
   */
  draw(progress: number, origin: Point | null, dt: number): Angles;
  /** Removes the pointer listeners and writes back the grid, the gizmo and the readout as the server rendered them. */
  readonly dispose: Dispose;
}

/**
 * The pinned Projects stage's view (markup in `ExplodedFloor.astro` and `ProjectsHud.astro`): the
 * view tilt that follows the scroll and the pointer over `pinStage`, the floor grid under the shown
 * stack, the axis gizmo and the HUD's angle readout.
 */
export function createFloorView(root: HTMLElement, pinStage: HTMLElement): FloorView {
  const q = <E extends Element = HTMLElement>(selector: string) => root.querySelector<E>(selector);
  const floorEl = q('[data-xv-floor]');
  const grid = q('[data-xv-grid]');
  const axisLines = new Map(AXES.map((axis) => [axis, q<SVGElement>(`[data-xv-axis="${axis}"]`)]));
  const axisLabels = new Map(AXES.map((axis) => [axis, q<SVGElement>(`[data-xv-axis-label="${axis}"]`)]));
  const angleEl = q('[data-xv-angle-readout]');
  const angleTemplate = root.dataset.xvAngle ?? '';
  const restoreGrid = keepStyleAttributes(grid ? [grid] : []);
  const angleText = recordText(angleEl);

  const view = { tilt: REST.tilt, turn: REST.turn };
  const floor = { x: 0, y: 0 };
  let stage: Size = { width: 0, height: 0 };
  let pointer: Point | null = null;
  /** What the view wrote last: it writes only when a string changed. */
  const memo = createWriteMemo();
  const write = (el: Element | null, key: string, value: string, apply: (node: Element) => void) => {
    if (el && memo.changed(el, key, value)) apply(el);
  };
  const setCoord = (el: Element | null, name: string, value: number) => {
    const text = value.toFixed(1);
    write(el, name, text, (node) => node.setAttribute(name, text));
  };

  const listening = new AbortController();
  const { signal } = listening;
  pinStage.addEventListener(
    'pointermove',
    (event) => {
      pointer = { x: event.clientX / window.innerWidth, y: event.clientY / window.innerHeight };
    },
    { signal },
  );
  pinStage.addEventListener(
    'pointerleave',
    () => {
      pointer = null;
    },
    { signal },
  );

  function drawGizmo(angles: Angles): void {
    const ox = GIZMO.left;
    const oy = stage.height - GIZMO.bottom;
    const L = GIZMO.length;
    const sx = Math.sin(angles.tilt);
    const cx = Math.cos(angles.tilt);
    const sz = Math.sin(angles.turn);
    const cz = Math.cos(angles.turn);
    const vectors = { x: [cz * L, sz * cx * L], y: [-sz * L, cz * cx * L], z: [0, -sx * L] } as const;
    for (const axis of AXES) {
      const [vx, vy] = vectors[axis];
      const line = axisLines.get(axis) ?? null;
      const label = axisLabels.get(axis) ?? null;
      setCoord(line, 'x1', ox);
      setCoord(line, 'y1', oy);
      setCoord(line, 'x2', ox + vx);
      setCoord(line, 'y2', oy + vy);
      setCoord(label, 'x', ox + vx * GIZMO.label + GIZMO.dx);
      setCoord(label, 'y', oy + vy * GIZMO.label + GIZMO.dy);
    }
  }

  return {
    measure() {
      const rect = floorEl?.getBoundingClientRect();
      stage = { width: rect?.width ?? 0, height: rect?.height ?? 0 };
      return stage;
    },

    place(origin) {
      floor.x = origin.x;
      floor.y = origin.y;
    },

    draw(progress, origin, dt) {
      const target = tiltTarget(progress, pointer);
      view.tilt = approach(view.tilt, target.tilt, dt, TILT.rate);
      view.turn = approach(view.turn, target.turn, dt, TILT.rate);
      if (origin) {
        floor.x = approach(floor.x, origin.x, dt, TILT.floorRate);
        floor.y = approach(floor.y, origin.y, dt, TILT.floorRate);
      }
      const transform = `translate3d(${floor.x.toFixed(2)}px, ${floor.y.toFixed(2)}px, 0) rotateX(${view.tilt.toFixed(4)}rad) rotateZ(${view.turn.toFixed(4)}rad) translate3d(${-GRID.half}px, ${-GRID.half}px, ${GRID.depth}px)`;
      write(grid, 'transform', transform, (node) => (node as HTMLElement).style.setProperty('transform', transform));
      drawGizmo(view);
      const angle = fillTemplate(angleTemplate, angleReadout(view));
      write(angleEl, 'text', angle, (node) => (node.textContent = angle));
      return view;
    },

    dispose() {
      listening.abort();
      restoreGrid();
      for (const el of [...axisLines.values(), ...axisLabels.values()]) {
        for (const name of COORDS) if (el?.hasAttribute(name)) el.removeAttribute(name);
      }
      restoreTexts(angleText);
      memo.reset();
    },
  };
}
