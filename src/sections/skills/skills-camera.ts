import { fillTemplate } from '../../i18n/template';
import type { Dispose } from '../../shared/lib/dispose';
import { EASE } from '../../shared/motion/gsap';
import type { StepPosition } from '../../shared/motion/pinned/step-model';
import { cameraLeg, displayedStop, flyPath, STOP_COUNT, stopPoses, stopTarget, toScreen, type Pose } from './camera';
import type { Rect } from './sheet-layout';
import { camReadout, cameraLenses, panelWidth, viewfinderRect, type Lenses } from './stage-geometry';

export interface CameraFrame {
  /** Stop whose content is shown (switches at mid-flight). */
  readonly stop: number;
  /** Continuous stop position: from + (to − from) · eased flight. */
  readonly position: number;
  /** Viewfinder box in stage px. */
  readonly target: Rect;
}

export interface SkillsCamera {
  /** Reads the stage and its chrome, sizes the side panel and recomputes every pose. */
  measure(): void;
  render(position: StepPosition): CameraFrame;
  /** Scan line across the viewfinder: `p` 0–1 across it, `a` its opacity. Drawn on render/redraw. */
  readonly scan: { p: number; a: number };
  /** Renders the last position again (after `scan` or the layout changed). */
  redraw(): void;
  readonly dispose: Dispose;
}

/** Viewfinder brackets: space around the target and arm length; the tag rises above the top arms. */
const VF_PAD = 10;
const VF_ARM = 18;
const VF_TAG_RISE = 24;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const isSeriesStop = (stop: number): boolean => stop >= 1 && stop <= STOP_COUNT - 2;
const at = (el: HTMLElement) => ({ el, at: Number(el.dataset.at) });

/**
 * The pinned Skills camera (markup in `SkillsHud.astro` and `SkillsSection.astro`): flies the 1:1
 * sheet between the stops' poses and keeps the rulers, the viewfinder and the CAM readout locked
 * to it. Everything is written in stage px with `translate3d()`; the sheet itself gets a 2D
 * transform at rest so its text stays crisp, and a compositor hint only while it flies.
 */
export function createSkillsCamera(root: HTMLElement): SkillsCamera {
  const q = (selector: string) => root.querySelector<HTMLElement>(selector);
  const stage = q('[data-pin-stage]');
  const cam = q('[data-skills-cam]');
  const panel = q('[data-skills-panel]');
  const bar = q('[data-skills-bar]');
  const rulerX = q('[data-ruler-x]');
  const rulerY = q('[data-ruler-y]');
  const marksX = rulerX ? [...rulerX.querySelectorAll<HTMLElement>('[data-ruler-label], [data-ruler-tick]')].map(at) : [];
  const marksY = rulerY ? [...rulerY.querySelectorAll<HTMLElement>('[data-ruler-label], [data-ruler-tick]')].map(at) : [];
  const hlX = rulerX?.querySelector<HTMLElement>('[data-ruler-hl]') ?? null;
  const hlY = rulerY?.querySelector<HTMLElement>('[data-ruler-hl]') ?? null;
  const corners = ['tl', 'tr', 'bl', 'br'].map((corner) => q(`[data-vf-corner="${corner}"]`));
  const anchor = q('[data-vf-tag-anchor]');
  const scanEl = q('[data-vf-scan]');
  const readout = q('[data-skills-readout]');
  const template = readout?.dataset.template ?? '';

  const scan = { p: 0, a: 0 };
  let poses: Pose[] = [];
  let flights: Array<(t: number) => Pose> = [];
  let lenses: Lenses | null = null;
  let last: StepPosition | null = null;
  /** What the sheet, rulers and viewfinder were last drawn for: skip the writes while it holds. */
  let drawn: readonly number[] = [];
  let flying: boolean | null = null;
  let scanOn = false;
  let readoutText = '';

  const move = (el: HTMLElement | null, x: number, y: number, extra = '') => {
    if (el) el.style.transform = `translate3d(${x}px, ${y}px, 0px)${extra}`;
  };

  function draw(position: StepPosition, force: boolean): CameraFrame {
    const leg = cameraLeg(position, STOP_COUNT);
    const stop = displayedStop(leg);
    const inFlight = leg.from !== leg.to;
    const e = inFlight ? EASE.inOut(leg.t) : 0;
    const frame = (target: Rect) => ({ stop, position: leg.from + (leg.to - leg.from) * e, target });
    if (!lenses || !cam) return frame({ x0: 0, y0: 0, x1: 0, y1: 0 });

    const pose = inFlight ? flights[leg.from](e) : poses[leg.from];
    const R = viewfinderRect(toScreen(stopTarget(leg.from), pose), toScreen(stopTarget(leg.to), pose), leg.t);
    const key = [inFlight ? 1 : 0, stop, pose.s, pose.tx, pose.ty, R.x0, R.y0, R.x1, R.y1];

    if (force || key.some((value, i) => value !== drawn[i])) {
      drawn = key;
      if (inFlight !== flying) {
        flying = inFlight;
        cam.style.willChange = inFlight ? 'transform' : 'auto';
      }
      cam.style.transform = inFlight
        ? `translate3d(${pose.tx}px, ${pose.ty}px, 0px) scale(${pose.s})`
        : `translate(${pose.tx}px, ${pose.ty}px) scale(${pose.s})`;

      const [tl, tr, bl, br] = corners;
      move(tl, R.x0 - VF_PAD, R.y0 - VF_PAD);
      move(tr, R.x1 + VF_PAD - VF_ARM, R.y0 - VF_PAD);
      move(bl, R.x0 - VF_PAD, R.y1 + VF_PAD - VF_ARM);
      move(br, R.x1 + VF_PAD - VF_ARM, R.y1 + VF_PAD - VF_ARM);
      move(anchor, R.x1 + VF_PAD, R.y0 - VF_PAD - VF_TAG_RISE);

      marksX.forEach((mark) => move(mark.el, pose.tx + pose.s * mark.at, 0));
      marksY.forEach((mark) => move(mark.el, 0, pose.ty + pose.s * mark.at));
      move(hlX, R.x0, 0, ` scaleX(${R.x1 - R.x0})`);
      move(hlY, 0, R.y0, ` scaleY(${R.y1 - R.y0})`);

      const text = fillTemplate(template, camReadout(pose, isSeriesStop(stop) ? lenses.series : lenses.full, poses[0].s));
      if (readout && text !== readoutText) {
        readoutText = text;
        readout.textContent = text;
      }
    }

    if (scanEl && scan.a > 0.001) {
      scanOn = true;
      move(scanEl, lerp(R.x0, R.x1, scan.p), R.y0, ` scale(2, ${R.y1 - R.y0})`);
      scanEl.style.opacity = String(scan.a);
    } else if (scanEl && scanOn) {
      scanOn = false;
      clear(scanEl);
    }

    return frame(R);
  }

  function redraw(): void {
    if (last) draw(last, true);
  }

  return {
    scan,
    measure() {
      if (!stage) return;
      const size = { width: stage.clientWidth, height: stage.clientHeight };
      const chrome = {
        // The x-ruler sits right under the HUD bar: its bottom edge is HUD bar + ruler height.
        top: rulerX ? rulerX.offsetTop + rulerX.offsetHeight : 0,
        bottom: bar?.offsetHeight ?? 0,
        left: rulerY?.offsetWidth ?? 0,
        right: parseFloat(getComputedStyle(stage).getPropertyValue('--skills-safe-right')) || 0,
      };
      const panelPx = panelWidth(size.width, chrome.right);
      if (panel) panel.style.width = `${panelPx}px`;
      lenses = cameraLenses(size, chrome, panelPx);
      poses = stopPoses(lenses);
      flights = poses.slice(0, -1).map((pose, k) => flyPath(pose, poses[k + 1], size));
      redraw();
    },
    render(position) {
      last = position;
      return draw(position, false);
    },
    redraw,
    dispose() {
      [cam, panel, hlX, hlY, anchor, scanEl, ...corners, ...marksX.map((m) => m.el), ...marksY.map((m) => m.el)].forEach(clear);
      if (readout) readout.textContent = '';
      lenses = null;
      last = null;
      drawn = [];
      flying = null;
      scanOn = false;
      readoutText = '';
    },
  };
}

/** Removes what the camera writes inline (and the empty `style=""` browsers would keep). */
function clear(el: HTMLElement | null): void {
  if (!el) return;
  for (const prop of ['transform', 'opacity', 'will-change', 'width']) el.style.removeProperty(prop);
  if (!el.style.length) el.removeAttribute('style');
}
