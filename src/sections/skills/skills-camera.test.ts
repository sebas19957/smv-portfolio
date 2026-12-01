// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STOP_COUNT, stopPoses, stopTarget, toScreen } from './camera';
import { rulerMarks } from './sheet-layout';
import { createSkillsCamera, type SkillsCamera } from './skills-camera';
import { cameraLenses, panelWidth } from './stage-geometry';

const MARKS = rulerMarks();
const STAGE = { width: 1278, height: 709 };
const CHROME = { top: 40 + 24, bottom: 48, left: 30, right: 60 };

/** The Task 9 DOM contract, trimmed to what the camera reads and writes. */
const markup = () => `
  <div data-skills data-pin-track>
    <div data-pin-stage style="--skills-safe-right: ${CHROME.right}px">
      <div data-skills-hud>
        <p data-skills-readout data-template="CAM  X {x}  Y {y}  ZOOM {zoom}×"></p>
        <div data-ruler-x>
          ${MARKS.columns.map((m) => `<span data-ruler-label data-col="${m.index}" data-at="${m.at}"></span>`).join('')}
          ${MARKS.columnEdges.map((at) => `<span data-ruler-tick data-at="${at}"></span>`).join('')}
          <span data-ruler-hl></span>
        </div>
        <div data-ruler-y>
          ${MARKS.rows.map((m) => `<span data-ruler-label data-row="${m.index}" data-at="${m.at}"></span>`).join('')}
          ${MARKS.rowEdges.map((at) => `<span data-ruler-tick data-at="${at}"></span>`).join('')}
          <span data-ruler-hl></span>
        </div>
        <div data-vf>
          <i data-vf-corner="tl"></i><i data-vf-corner="tr"></i><i data-vf-corner="bl"></i><i data-vf-corner="br"></i>
          <span data-vf-tag-anchor><span data-vf-tag>Plate</span></span>
          <i data-vf-scan></i>
        </div>
      </div>
      <div data-skills-lens><div data-skills-cam></div></div>
      <nav data-skills-bar></nav>
      <div data-skills-panel></div>
    </div>
  </div>`;

/** happy-dom has no layout: give the stage and its chrome the sizes a 1280x800 viewport has. */
function stubLayout(root: HTMLElement): void {
  const set = (selector: string, props: Record<string, number>) => {
    const el = root.querySelector(selector)!;
    for (const [key, value] of Object.entries(props)) Object.defineProperty(el, key, { configurable: true, value });
  };
  set('[data-pin-stage]', { clientWidth: STAGE.width, clientHeight: STAGE.height });
  set('[data-ruler-x]', { offsetTop: 40, offsetHeight: 24 });
  set('[data-ruler-y]', { offsetWidth: CHROME.left });
  set('[data-skills-bar]', { offsetHeight: CHROME.bottom });
}

const at = (step: number, localProgress = 0) => ({ step, localProgress });
/** Local progress that puts the camera `t` of the way through the flight after its step's hold. */
const flight = (step: number, t: number) => at(step, 0.4 + 0.6 * t);

describe('createSkillsCamera', () => {
  let root: HTMLElement;
  let camera: SkillsCamera;
  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const panel = panelWidth(STAGE.width, CHROME.right);
  const lenses = cameraLenses(STAGE, CHROME, panel);
  const poses = stopPoses(lenses);

  beforeEach(() => {
    document.body.innerHTML = markup();
    root = document.querySelector<HTMLElement>('[data-skills]')!;
    stubLayout(root);
    camera = createSkillsCamera(root);
    camera.measure();
  });

  afterEach(() => {
    camera.dispose();
    document.body.innerHTML = '';
  });

  it('sizes the side panel from the stage and the rail-safe inset', () => {
    expect(el('[data-skills-panel]').style.width).toBe(`${panel}px`);
  });

  it('frames the overview at rest with a crisp 2D transform and no compositor hint', () => {
    const frame = camera.render(at(0));
    const { s, tx, ty } = poses[0];
    expect(el('[data-skills-cam]').style.transform).toBe(`translate(${tx}px, ${ty}px) scale(${s})`);
    expect(el('[data-skills-cam]').style.willChange).toBe('auto');
    expect(el('[data-skills-readout]').textContent).toMatch(/ZOOM 1\.00×$/);
    expect(frame).toMatchObject({ stop: 0, position: 0 });
  });

  it('flies on the compositor and shows the next stop from mid-flight on', () => {
    const early = camera.render(flight(0, 0.25));
    expect(el('[data-skills-cam]').style.transform).toMatch(/^translate3d\(/);
    expect(el('[data-skills-cam]').style.willChange).toBe('transform');
    expect(early.stop).toBe(0);
    expect(early.position).toBeGreaterThan(0);
    expect(early.position).toBeLessThan(0.5);
    const late = camera.render(flight(0, 0.75));
    expect(late.stop).toBe(1);
    expect(late.position).toBeGreaterThan(0.5);
    expect(late.position).toBeLessThan(1);
    camera.render(at(1));
    expect(el('[data-skills-cam]').style.transform).toMatch(/^translate\(/);
    expect(el('[data-skills-cam]').style.willChange).toBe('auto');
  });

  it('locks the viewfinder and the ruler highlights onto the framed series', () => {
    const frame = camera.render(at(1));
    const R = toScreen(stopTarget(1), poses[1]);
    expect(frame.target).toEqual(R);
    expect(el('[data-vf-corner="tl"]').style.transform).toBe(`translate3d(${R.x0 - 10}px, ${R.y0 - 10}px, 0px)`);
    expect(el('[data-vf-corner="br"]').style.transform).toBe(`translate3d(${R.x1 - 8}px, ${R.y1 - 8}px, 0px)`);
    expect(el('[data-vf-tag-anchor]').style.transform).toBe(`translate3d(${R.x1 + 10}px, ${R.y0 - 34}px, 0px)`);
    const [hlX, hlY] = all('[data-ruler-hl]');
    expect(hlX.style.transform).toBe(`translate3d(${R.x0}px, 0px, 0px) scaleX(${R.x1 - R.x0})`);
    expect(hlY.style.transform).toBe(`translate3d(0px, ${R.y0}px, 0px) scaleY(${R.y1 - R.y0})`);
  });

  it('moves the ruler marks with the camera along their own axis', () => {
    camera.render(at(1));
    const { s, tx, ty } = poses[1];
    const column = el('[data-ruler-x] [data-ruler-label][data-col="5"]');
    const row = el('[data-ruler-y] [data-ruler-label][data-row="4"]');
    expect(column.style.transform).toBe(`translate3d(${tx + s * Number(column.dataset.at)}px, 0px, 0px)`);
    expect(row.style.transform).toBe(`translate3d(0px, ${ty + s * Number(row.dataset.at)}px, 0px)`);
  });

  it('reads the zoom relative to the overview against the series lens', () => {
    camera.render(at(1));
    expect(el('[data-skills-readout]').textContent).toContain(`ZOOM ${(poses[1].s / poses[0].s).toFixed(2)}×`);
    camera.render(at(STOP_COUNT - 1));
    expect(el('[data-skills-readout]').textContent).toMatch(/ZOOM 1\.00×$/);
  });

  it('draws the scan across the target only while it is visible', () => {
    camera.render(at(1));
    const scan = el('[data-vf-scan]');
    camera.scan.a = 0.9;
    camera.scan.p = 0.5;
    camera.redraw();
    const R = toScreen(stopTarget(1), poses[1]);
    expect(scan.style.opacity).toBe('0.9');
    expect(scan.style.transform).toBe(`translate3d(${(R.x0 + R.x1) / 2}px, ${R.y0}px, 0px) scale(2, ${R.y1 - R.y0})`);
    camera.scan.a = 0;
    camera.redraw();
    expect(scan.hasAttribute('style')).toBe(false);
  });

  it('leaves no inline style and an empty readout once disposed', () => {
    camera.render(flight(3, 0.5));
    camera.scan.a = 0.5;
    camera.redraw();
    camera.dispose();
    const written = all('[data-skills-cam], [data-skills-panel], [data-ruler-label], [data-ruler-tick], [data-ruler-hl], [data-vf-corner], [data-vf-tag-anchor], [data-vf-scan]');
    expect(written.filter((node) => node.hasAttribute('style'))).toEqual([]);
    expect(el('[data-skills-readout]').textContent).toBe('');
  });
});
