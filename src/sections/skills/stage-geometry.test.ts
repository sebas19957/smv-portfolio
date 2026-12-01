import { describe, expect, it } from 'vitest';
import { barProgress, camReadout, cameraLenses, panelFit, panelWidth, viewfinderRect } from './stage-geometry';

describe('panelWidth', () => {
  it('is 28% of the free width, clamped to 360–420', () => {
    expect([1440, 1280, 1920, 1024].map((w) => panelWidth(w))).toEqual([403, 360, 420, 360]);
    expect(panelWidth(1440, 60)).toBe(386);
  });
});

describe('cameraLenses', () => {
  // Pure-function fixture: the stage size is an input, never assumed.
  const stage = { width: 1440, height: 809 };
  it('keeps the full lens inside the rulers and bars, and the series lens left of the panel', () => {
    expect(cameraLenses(stage, { top: 68, bottom: 54, left: 30, right: 0 }, 403)).toEqual({
      full: { x0: 48, y0: 82, x1: 1422, y1: 743 }, series: { x0: 56, y0: 88, x1: 985, y1: 735 },
    });
  });
  it('clears the scroll rail on the right', () => {
    const lenses = cameraLenses(stage, { top: 68, bottom: 54, left: 30, right: 60 }, 386);
    expect([lenses.full.x1, lenses.series.x1]).toEqual([1362, 942]);
  });
  it('follows a narrower stage', () => {
    const lenses = cameraLenses({ width: 1278, height: 809 }, { top: 68, bottom: 54, left: 30, right: 0 }, 360);
    expect([lenses.full.x1, lenses.series.x1]).toEqual([1260, 866]);
  });
});

describe('panelFit', () => {
  it('keeps the spectrum while rows stay comfortable, capped at 42px', () => {
    expect(panelFit(700, 120, 5)).toEqual({ rowHeight: 42, spectrum: true });
  });
  it('drops the spectrum before squeezing rows under 26px', () => {
    expect(panelFit(600, 120, 15)).toEqual({ rowHeight: 32, spectrum: false });
  });
  it('never goes under 22px rows', () => {
    expect(panelFit(400, 110, 15)).toEqual({ rowHeight: 22, spectrum: false });
  });
  it('handles an empty series', () => {
    expect(panelFit(400, 110, 0)).toEqual({ rowHeight: 42, spectrum: true });
  });
});

describe('camReadout', () => {
  it('reads the lens centre in column/row units and the zoom against the overview', () => {
    expect(camReadout({ s: 1, tx: 0, ty: 0 }, { x0: 0, y0: 0, x1: 1736, y1: 830 }, 0.5)).toEqual({ x: '08.0', y: '03.5', zoom: '2.00' });
  });
});

describe('barProgress', () => {
  it('runs from 0 at the overview through series centres to 1 at the end', () => {
    expect([0, 1, 4, 7, 8].map(barProgress)).toEqual([0, 1 / 14, 0.5, 13 / 14, 1]);
    expect(barProgress(0.5)).toBeCloseTo(1 / 28, 9);
    expect(barProgress(7.5)).toBeCloseTo(27 / 28, 9);
  });
});

describe('viewfinderRect', () => {
  const a = { x0: 0, y0: 0, x1: 100, y1: 100 }; const b = { x0: 200, y0: 200, x1: 300, y1: 300 };
  it('holds, then eases between targets in the middle 70% of a flight', () => {
    expect(viewfinderRect(a, b, 0.1)).toEqual(a);
    expect(viewfinderRect(a, b, 0.9)).toEqual(b);
    expect(viewfinderRect(a, b, 0.5)).toEqual({ x0: 100, y0: 100, x1: 200, y1: 200 });
  });
});
