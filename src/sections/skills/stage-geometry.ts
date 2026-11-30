import { clamp01 } from '../../shared/lib/motion';
import type { Pose, Size } from './camera';
import { SHEET, type Rect } from './sheet-layout';

/** Space the stage reserves around the sheet: HUD bar + x-ruler, category bar, y-ruler width, rail safe inset. */
export interface StageChrome { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number }
export interface Lenses { readonly full: Rect; readonly series: Rect }

const clamp = (x: number, min: number, max: number): number => Math.max(min, Math.min(max, x));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (x: number): number => x * x * (3 - 2 * x);

/** Side panel width: 28% of the free stage width, clamped to 360–420. */
export function panelWidth(stageWidth: number, right = 0): number {
  return Math.round(clamp(0.28 * (stageWidth - right), 360, 420));
}

/** Screen rectangles the camera frames into: the whole sheet, or the area left of the panel. */
export function cameraLenses(stage: Size, chrome: StageChrome, panel: number): Lenses {
  const { top, bottom, left, right } = chrome;
  return {
    full: { x0: left + 18, y0: top + 14, x1: stage.width - right - 18, y1: stage.height - bottom - 12 },
    series: { x0: left + 26, y0: top + 20, x1: stage.width - right - 18 - panel - 34, y1: stage.height - bottom - 20 },
  };
}

export const PANEL_ROW = { min: 22, comfort: 26, max: 42 } as const;
export const SPECTRUM_HEIGHT = 100;

export interface PanelFit { readonly rowHeight: number; readonly spectrum: boolean }

/** Row height for the panel's skill list; the spectrum goes first when rows would drop below comfort. */
export function panelFit(available: number, header: number, count: number): PanelFit {
  if (count === 0) return { rowHeight: PANEL_ROW.max, spectrum: true };
  const space = available - header;
  const withSpectrum = Math.floor((space - SPECTRUM_HEIGHT) / count);
  if (withSpectrum >= PANEL_ROW.comfort) return { rowHeight: Math.min(PANEL_ROW.max, withSpectrum), spectrum: true };
  return { rowHeight: clamp(Math.floor(space / count), PANEL_ROW.min, PANEL_ROW.max), spectrum: false };
}

/** HUD readout: lens centre in column/row units of the sheet, and zoom relative to the overview. */
export function camReadout(pose: Pose, lens: Rect, overviewScale: number): { readonly x: string; readonly y: string; readonly zoom: string } {
  const wx = ((lens.x0 + lens.x1) / 2 - pose.tx) / pose.s;
  const wy = ((lens.y0 + lens.y1) / 2 - pose.ty) / pose.s;
  const pad = (v: number) => v.toFixed(1).padStart(4, '0');
  return {
    x: pad(wx / (SHEET.width / 15) + 0.5),
    y: pad(wy / (SHEET.height / 6) + 0.5),
    zoom: (pose.s / overviewScale).toFixed(2),
  };
}

const barStop = (k: number): number => (k === 0 ? 0 : k >= 8 ? 1 : (k - 0.5) / 7);

/** Continuous stop position 0–8 to bar fill 0–1: series stops sit at their segment centres. */
export function barProgress(position: number): number {
  const p = clamp(position, 0, 8);
  const k = Math.min(7, Math.floor(p));
  return lerp(barStop(k), barStop(k + 1), p - k);
}

/** Viewfinder box: holds on its target, then eases to the next across the middle 70% of a flight. */
export function viewfinderRect(from: Rect, to: Rect, t: number): Rect {
  const m = smoothstep(clamp01((t - 0.15) / 0.7));
  return { x0: lerp(from.x0, to.x0, m), y0: lerp(from.y0, to.y0, m), x1: lerp(from.x1, to.x1, m), y1: lerp(from.y1, to.y1, m) };
}
