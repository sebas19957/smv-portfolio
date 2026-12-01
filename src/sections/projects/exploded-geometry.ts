import { clamp } from '../../shared/lib/math';

/*
 * Geometry of the exploded product view: an axonometric stack of plates, spread apart on the z axis,
 * with leader lines between them and a callout at each plate's right corner. Pure functions only:
 * constants are in degrees and pixels, angles are radians at runtime.
 */

/** Rest pose: rotateX (`tilt`) and rotateZ (`turn`) in degrees; plate depth and height/width ratio. */
export const AXO = { tilt: 56, turn: -36, thickness: 8, ratio: 0.625 } as const;
/** Plate width fit to the stage (px): room kept beside and above the stack, and the width bounds. */
export const FIT = { side: 230, vertical: 250, min: 260, max: 470 } as const;
/** Spread of the exploded stack (px): free height, selected-plate clearance, gap bounds, origin shift, collapsed gap. */
export const SPREAD = { margin: 96, clear: 30, gap: 165, minGap: 40, maxGap: 125, shift: 92, collapse: 3 } as const;
/** View tilt: scroll and pointer ranges (deg), chase rates (1/s) and the frame-time cap (s). */
export const TILT = { scroll: 12, pointerTurn: 5, pointerTilt: 4, rate: 3.2, floorRate: 7, maxDt: 0.064 } as const;

export interface Size { readonly width: number; readonly height: number }
export interface Point { readonly x: number; readonly y: number }
/** View angles in radians. */
export interface Angles { readonly tilt: number; readonly turn: number }

const DEG = Math.PI / 180;

/** The `AXO` rest pose, in radians. */
export const REST: Angles = { tilt: AXO.tilt * DEG, turn: AXO.turn * DEG };

/** Plate footprint (px); `rise` is the on-screen height the footprint takes at rest. */
export interface PlateSize { readonly width: number; readonly height: number; readonly rise: number }

/** Plate width fitted to the stage at the rest angles, clamped to `FIT.min`–`FIT.max`. */
export function plateSize(stage: Size): PlateSize {
  const a = Math.abs(REST.turn);
  const kW = Math.cos(a) + AXO.ratio * Math.sin(a);
  const kH = (Math.sin(a) + AXO.ratio * Math.cos(a)) * Math.cos(REST.tilt);
  const fit = Math.min((stage.width - FIT.side) / kW, (stage.height - FIT.vertical) / (2 * kH));
  const width = Math.round(clamp(fit, FIT.min, FIT.max));
  return { width, height: Math.round(width * AXO.ratio), rise: width * kH };
}

/** Plate heights (z) with the stack closed: one thickness plus `SPREAD.collapse` apart, top plate first. */
export function collapsedZ(count: number): number[] {
  return Array.from({ length: count }, (_, k) => (count - 1 - k) * (AXO.thickness + SPREAD.collapse));
}

/**
 * Plate heights (z) with the stack exploded, top plate first and the bottom plate at 0. With the top
 * plate selected the gaps are even; otherwise the gap above the selected plate opens wide enough to
 * show all of it, and the other gaps share the rest of the free height.
 */
export function explodedZ(count: number, selected: number, stageHeight: number, rise: number): number[] {
  const sx = Math.sin(REST.tilt);
  const span = Math.max(0, (stageHeight - SPREAD.margin - rise) / sx - AXO.thickness);
  const need = (rise + SPREAD.clear) / sx + AXO.thickness;
  // gapAbove(k): distance between plate k and the plate above it (k ≥ 1).
  const gapAbove = (k: number): number => {
    if (selected <= 0) return Math.min(SPREAD.gap, span / (count - 1));
    if (k === selected) return need;
    return clamp((span - need) / (count - 2), SPREAD.minGap, SPREAD.maxGap);
  };
  const zs = Array.from({ length: count }, () => 0);
  for (let k = count - 1; k > 0; k--) zs[k - 1] = zs[k] + gapAbove(k);
  return zs;
}

/** Screen position of the stack's z-0 centre: centred vertically, shifted left to leave room for the callouts. */
export function sceneOrigin(zs: readonly number[], stage: Size): Point {
  const sx = Math.sin(REST.tilt);
  const top = zs[0] ?? 0;
  const bottom = zs[zs.length - 1] ?? 0;
  return {
    x: stage.width / 2 - SPREAD.shift,
    y: stage.height / 2 + ((top + bottom - AXO.thickness) * sx) / 2,
  };
}

/** Projected footprint corners at z 0, relative to the plate centre. */
export interface PlateOutline { readonly left: Point; readonly front: Point; readonly right: Point }

/** Projects a footprint point at height 0 through rotateZ(`turn`) then rotateX(`tilt`). */
function project(px: number, py: number, angles: Angles): Point {
  const sz = Math.sin(angles.turn);
  const cz = Math.cos(angles.turn);
  return { x: px * cz - py * sz, y: (px * sz + py * cz) * Math.cos(angles.tilt) };
}

/** The left-most, front-most (lowest on screen) and right-most corners of the plate footprint. */
export function plateOutline(plate: Pick<PlateSize, 'width' | 'height'>, angles: Angles): PlateOutline {
  const w = plate.width / 2;
  const h = plate.height / 2;
  const corners = [project(-w, -h, angles), project(w, -h, angles), project(-w, h, angles), project(w, h, angles)];
  const pick = (better: (a: Point, b: Point) => boolean) => corners.reduce((best, c) => (better(c, best) ? c : best));
  return {
    left: pick((a, b) => a.x < b.x),
    front: pick((a, b) => a.y > b.y),
    right: pick((a, b) => a.x > b.x),
  };
}

export interface Segment { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }

/** Three vertical leaders per gap (left, front, right corner), from the lower plate up to the underside of the upper one. */
export function leaderLines(zs: readonly number[], outline: PlateOutline, origin: Point, tilt: number): Segment[] {
  const sx = Math.sin(tilt);
  const corners = [outline.left, outline.front, outline.right];
  return zs.slice(0, -1).flatMap((upper, i) =>
    corners.map((c) => {
      const x = origin.x + c.x;
      return {
        x1: x,
        y1: origin.y + c.y - zs[i + 1] * sx,
        x2: x,
        y2: origin.y + c.y - (upper - AXO.thickness) * sx,
      };
    }),
  );
}

/** A plate's callout: the dot on its right corner, a short horizontal line, and the label box's top-left. */
export interface Callout { readonly dot: Point; readonly line: Segment; readonly box: Point }

/** One callout per plate, top plate first, anchored at the plate's right corner. */
export function callouts(zs: readonly number[], outline: PlateOutline, origin: Point, tilt: number): Callout[] {
  const sx = Math.sin(tilt);
  return zs.map((z) => {
    const dot = { x: origin.x + outline.right.x, y: origin.y + outline.right.y - z * sx };
    return {
      dot,
      line: { x1: dot.x + 3, y1: dot.y, x2: dot.x + 30, y2: dot.y },
      box: { x: dot.x + 30, y: dot.y - 15 },
    };
  });
}

/** View angles to chase: the turn sweeps ±`TILT.scroll / 2` with the progress, and the pointer (0–1) nudges both. */
export function tiltTarget(progress: number, pointer: Point | null): Angles {
  const turn = REST.turn + (progress - 0.5) * TILT.scroll * DEG + (pointer ? (pointer.x - 0.5) * TILT.pointerTurn * DEG : 0);
  const tilt = REST.tilt + (pointer ? (pointer.y - 0.5) * -TILT.pointerTilt * DEG : 0);
  return { tilt, turn };
}

/** Frame-rate independent exponential chase, with the frame time capped at `TILT.maxDt`. */
export function approach(current: number, target: number, dt: number, rate: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.min(dt, TILT.maxDt) * rate));
}

/** HUD readout of the view angles in whole degrees; the turn reads as a positive magnitude. */
export function angleReadout(angles: Angles): { readonly ax: number; readonly az: number } {
  return { ax: Math.round(angles.tilt / DEG), az: Math.round(Math.abs(angles.turn) / DEG) };
}
