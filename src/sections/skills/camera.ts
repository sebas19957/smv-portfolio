import type { StepPosition } from '../../shared/motion/pinned/step-model';
import { blockBounds, SHEET, type Rect } from './sheet-layout';
import { SKILL_SERIES } from './skills-model';

/** Camera pose: a sheet point (x, y) lands on screen at (tx + s·x, ty + s·y). */
export interface Pose { readonly s: number; readonly tx: number; readonly ty: number }
export interface Size { readonly width: number; readonly height: number }

/** 0 overview · 1–7 series (SKILL_SERIES order) · 8 final zoom-out. */
export const STOP_COUNT = 9;
/** Share of each step held at its stop before flying to the next. */
export const CAMERA_HOLD = 0.4;

const LAST_STOP = STOP_COUNT - 1;
const isOverview = (stop: number) => stop === 0 || stop === LAST_STOP;

/** Step weights: overview and final zoom-out are short, series stops grow with their item count. */
export function skillsStepWeights(counts: readonly number[]): number[] {
  return [0.6, ...counts.map((n) => 0.8 + 0.02 * n), 0.6];
}

/** What the camera frames at a stop. */
export function stopRect(stop: number): Rect {
  if (isOverview(stop)) return { x0: -26, y0: -30, x1: SHEET.width + 26, y1: SHEET.height + 8 };
  const category = SKILL_SERIES[stop - 1].category;
  const { x0, y0, x1, y1 } = blockBounds(category);
  // The ai strip has a right-aligned caption to its left, so widen the frame to show it.
  if (category === 'ai') return { x0: x0 - 200, y0: y0 - 34, x1: x1 + 18, y1: y1 + 34 };
  return { x0: x0 - 18, y0: y0 - 30, x1: x1 + 18, y1: y1 + 30 };
}

/** What the viewfinder locks onto at a stop. */
export function stopTarget(stop: number): Rect {
  if (isOverview(stop)) return { x0: 0, y0: 0, x1: SHEET.width, y1: SHEET.height };
  return blockBounds(SKILL_SERIES[stop - 1].category);
}

/** Largest pose (capped at maxScale) that fits `rect` inside `lens` with `pad` breathing room, centred. */
export function fitPose(rect: Rect, lens: Rect, pad: number, maxScale: number): Pose {
  const rw = rect.x1 - rect.x0;
  const rh = rect.y1 - rect.y0;
  const lw = lens.x1 - lens.x0;
  const lh = lens.y1 - lens.y0;
  const s = Math.min((lw * pad) / rw, (lh * pad) / rh, maxScale);
  return {
    s,
    tx: (lens.x0 + lens.x1) / 2 - (s * (rect.x0 + rect.x1)) / 2,
    ty: (lens.y0 + lens.y1) / 2 - (s * (rect.y0 + rect.y1)) / 2,
  };
}

export function stopPoses(lenses: { readonly full: Rect; readonly series: Rect }): Pose[] {
  return Array.from({ length: STOP_COUNT }, (_, stop) =>
    isOverview(stop)
      ? fitPose(stopRect(stop), lenses.full, 1, 9)
      : fitPose(stopRect(stop), lenses.series, 0.94, 1.85),
  );
}

/** Van Wijk & Nuij smooth zoom between two poses (same maths as d3.interpolateZoom). */
export function flyPath(from: Pose, to: Pose, stage: Size, rho = 1.25): (t: number) => Pose {
  const { width: W, height: H } = stage;
  const view = (p: Pose) => [(W / 2 - p.tx) / p.s, (H / 2 - p.ty) / p.s, W / p.s] as const;
  const [ux0, uy0, w0] = view(from);
  const [ux1, uy1, w1] = view(to);
  const dx = ux1 - ux0;
  const dy = uy1 - uy0;
  const d2 = dx * dx + dy * dy;

  let at: (t: number) => readonly [number, number, number];
  if (d2 < 1e-6) {
    const S = Math.log(w1 / w0) / rho;
    at = (t) => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(rho * t * S)];
  } else {
    const d1 = Math.sqrt(d2);
    const b0 = (w1 * w1 - w0 * w0 + rho ** 4 * d2) / (2 * w0 * rho * rho * d1);
    const b1 = (w1 * w1 - w0 * w0 - rho ** 4 * d2) / (2 * w1 * rho * rho * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
    const S = (r1 - r0) / rho;
    at = (t) => {
      const s = t * S;
      const u = (w0 / (rho * rho * d1)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return [ux0 + u * dx, uy0 + u * dy, (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0)];
    };
  }

  return (t) => {
    if (t <= 0) return from;
    if (t >= 1) return to;
    const [ux, uy, w] = at(t);
    const s = W / w;
    return { s, tx: W / 2 - ux * s, ty: H / 2 - uy * s };
  };
}

export interface CameraLeg { readonly from: number; readonly to: number; readonly t: number }

/** Which stop the camera is leaving, which it is flying to, and how far along (0-1). */
export function cameraLeg(position: StepPosition, stepCount: number, hold = CAMERA_HOLD): CameraLeg {
  const { step, localProgress } = position;
  if (step >= stepCount - 1 || localProgress <= hold) return { from: step, to: step, t: 0 };
  return { from: step, to: step + 1, t: (localProgress - hold) / (1 - hold) };
}

/** The stop whose content is shown: switches at mid-flight (the flight ease is symmetric). */
export function displayedStop(leg: CameraLeg): number {
  return leg.t < 0.5 ? leg.from : leg.to;
}

export function toScreen(rect: Rect, pose: Pose): Rect {
  return {
    x0: pose.tx + pose.s * rect.x0,
    y0: pose.ty + pose.s * rect.y0,
    x1: pose.tx + pose.s * rect.x1,
    y1: pose.ty + pose.s * rect.y1,
  };
}
