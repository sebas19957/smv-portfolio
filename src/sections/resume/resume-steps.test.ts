import { describe, expect, it } from 'vitest';
import {
  activeDimension,
  crosshair,
  dodgeLabel,
  LABEL_REST,
  laneOf,
  placeLabel,
  playheadFrame,
  resumeStepWeights,
  spanView,
  tagMonth,
  type PlayheadFrame,
} from './resume-steps';
import { fixtureTimeline } from './timeline.fixture';

const T = fixtureTimeline();
const W = resumeStepWeights([11, 14, 11], 3);
const at = (step: number, localProgress: number) => playheadFrame({ step, localProgress }, T, W);
const frame = (over: Partial<PlayheadFrame>): PlayheadFrame => ({ date: 24323, lane: 0, job: 0, read: 0, education: -1, ...over });

describe('resumeStepWeights', () => {
  it('weighs each job by its lines, then the education sweep', () => {
    expect(W.map((w) => +w.toFixed(2))).toEqual([1.24, 1.48, 1.24, 1.48]);
  });
  it.each([[[], 3], [[11], 0]])('rejects %j jobs and %i entries', (sizes, count) => {
    expect(() => resumeStepWeights(sizes, count)).toThrow(RangeError);
  });
});

// Phase points are written against W (not 1.24 / 1.48 literals), so they meet the implementation's own sums exactly.
describe('playheadFrame — jobs', () => {
  it('waits at NOW, then reads the current job from its end to its start', () => {
    expect(at(0, 0)).toEqual({ date: 24323, lane: 0, job: 0, read: 0, education: -1 });
    const mid = at(0, 0.8 / W[0]);
    expect(mid.date).toBeCloseTo(24311.7407, 3);
    expect(mid.read).toBeCloseTo(0.5, 9);
    expect(at(0, 1)).toMatchObject({ date: 24304, read: 1 });
  });
  it('crosses the gap from the previous start to the next end before reading', () => {
    expect(at(1, 0)).toMatchObject({ date: 24304, job: 1, read: 0 });
    expect(at(1, 0.16 / W[1]).date).toBeCloseTo(24302, 9);
  });
});

describe('playheadFrame — education', () => {
  it('sweeps back to the newest entry while the crosshair drops to the education lane', () => {
    expect(at(3, 0)).toEqual({ date: 24240, lane: 0, job: -1, read: 1, education: -1 });
    const half = at(3, 0.21 / W[3]);
    expect(half.education).toBe(0);
    expect(half.lane).toBeCloseTo(0.5, 9);
    expect(half.date).toBeCloseTo(24276, 9);
    expect(at(3, 0.42 / W[3])).toMatchObject({ lane: 1, education: 0 });
    expect(at(3, 0.42 / W[3]).date).toBeCloseTo(24312, 9);
  });
  it('lights each entry in turn without jumping, then runs to the axis start', () => {
    const second = at(3, 0.87 / W[3]);
    expect(second.education).toBe(1);
    expect(second.date).toBeCloseTo(24258, 6);
    const end = at(3, 1);
    expect(end).toMatchObject({ lane: 1, job: -1, read: 1, education: 2 });
    expect(end.date).toBeCloseTo(24228, 9);
  });
  it('eases the return sweep with the given ease', () => {
    const eased = playheadFrame({ step: 3, localProgress: 0.21 / W[3] }, T, W, (t) => t * t);
    expect(eased.lane).toBeCloseTo(0.25, 9);
    expect(eased.date).toBeCloseTo(24258, 6);
  });
});

describe('laneOf', () => {
  it('reads the lane a span or dimension is on; anything but education is work', () => {
    expect(laneOf({ dataset: { lane: 'education' } })).toBe('education');
    expect(laneOf({ dataset: { lane: 'work' } })).toBe('work');
    expect(laneOf({ dataset: {} })).toBe('work');
  });
});

describe('spanView', () => {
  const reading = frame({ job: 1, date: 24278 });
  it('fills the active span behind the playhead and hatches the read ones with an empty fill', () => {
    expect(spanView('work', 1, T, reading)).toEqual({ state: 'active', fill: 0.5 });
    expect(spanView('work', 0, T, reading)).toEqual({ state: 'done', fill: 0 });
    expect(spanView('work', 2, T, reading)).toEqual({ state: 'idle', fill: 0 });
    expect(spanView('work', 0, T, frame({ job: -1, education: 0 }))).toEqual({ state: 'done', fill: 0 });
    expect(spanView('education', 1, T, reading).state).toBe('idle');
  });
  it('fills an education span only once the crosshair is on its lane', () => {
    expect(spanView('education', 0, T, frame({ job: -1, education: 0, lane: 0.5, date: 24276 }))).toEqual({ state: 'active', fill: 0 });
    expect(spanView('education', 0, T, frame({ job: -1, education: 0, lane: 1, date: 24288 })).fill).toBeCloseTo(24 / 84, 9);
    expect(spanView('education', 0, T, frame({ job: -1, education: 1, lane: 1 }))).toEqual({ state: 'done', fill: 0 });
    expect(spanView('education', 2, T, frame({ job: -1, education: 1, lane: 1 }))).toEqual({ state: 'idle', fill: 0 });
  });
});

describe('activeDimension', () => {
  it('dimensions the job being read, then the lit entry', () => {
    expect(activeDimension(frame({ job: 1 }))).toEqual({ lane: 'work', index: 1 });
    expect(activeDimension(frame({ job: -1, education: 2 }))).toEqual({ lane: 'education', index: 2 });
    expect(activeDimension(frame({ job: -1, education: -1 }))).toBeNull();
  });
});

describe('crosshair', () => {
  const centers = { work: 105, education: [137, 157] };
  it('follows the lane blend, then the lit entry’s row', () => {
    expect(crosshair(frame({ lane: 0 }), T, centers)).toEqual({ y: 0, lane: 'work', row: 0 });
    expect(crosshair(frame({ lane: 0.25 }), T, centers)).toEqual({ y: 8, lane: 'work', row: 0 });
    expect(crosshair(frame({ lane: 0.5, education: 0 }), T, centers)).toEqual({ y: 16, lane: 'education', row: 0 });
    expect(crosshair(frame({ lane: 1, education: 1 }), T, centers)).toEqual({ y: 52, lane: 'education', row: 1 });
  });
});

describe('dodgeLabel', () => {
  const span = { x0: 100 };
  it('keeps the label at its padding when the playhead is away', () => {
    expect(dodgeLabel(span, 80, null)).toEqual({ x: 8, onFill: false, riding: false });
    expect(dodgeLabel(span, 80, 50)).toEqual({ x: 8, onFill: false, riding: false });
    expect(dodgeLabel(span, 80, 207)).toEqual({ x: 8, onFill: true, riding: false });
  });
  it('rides just ahead of the playhead while it would cover the label, entering continuously', () => {
    expect(dodgeLabel(span, 80, 89)).toEqual({ x: 8, onFill: false, riding: false });
    expect(dodgeLabel(span, 80, 90)).toEqual({ x: 8, onFill: false, riding: true });
    expect(dodgeLabel(span, 80, 150)).toEqual({ x: 68, onFill: false, riding: true });
  });
  it('leaves the zone at head 207: the label steps back to its padding, so callers fade on the riding flip', () => {
    expect(dodgeLabel(span, 80, 206)).toEqual({ x: 124, onFill: false, riding: true });
    expect(dodgeLabel(span, 80, 207)).toEqual({ x: 8, onFill: true, riding: false });
  });
});

describe('placeLabel', () => {
  // A work label (15px tall) on the work row, centred at 105; the free lane ends 200px right of the span.
  const slot = { x0: 100, freeTo: 300, width: 80, half: 7.5, row: 105 };
  const place = (head: number, { cross = 105, moved = null as number | null, last = LABEL_REST, over = {} } = {}) =>
    placeLabel({ ...slot, ...over }, { head, cross, moved }, last);

  it('steps aside only on a row in the crosshair’s way; every other label rests', () => {
    expect(place(150)).toEqual({ placement: dodgeLabel(slot, 80, 150), hidden: false, jumped: false });
    expect(place(150).placement).toEqual({ x: 68, onFill: false, riding: true });
    // Out of the way, a label rests at its padding, never on the fill, wherever the playhead is.
    expect(place(150, { cross: 105 + 40 })).toEqual({ placement: LABEL_REST, hidden: false, jumped: false });
    expect(place(260, { cross: 105 + 40 }).placement).toEqual(LABEL_REST);
  });

  it('counts half the label’s height into the way', () => {
    // 15px off: closer than half the crosshair (12.5) plus half the label (7.5).
    expect(place(150, { cross: 120 }).placement.riding).toBe(true);
    // The same 15px is clear of a label with no height.
    expect(place(150, { cross: 120, over: { half: 0 } }).placement.riding).toBe(false);
    // The neighbouring education row, 20px below, stays out for a 12px label (12.5 + 6 = 18.5).
    expect(place(150, { cross: 157, over: { half: 6, row: 137 } }).placement).toEqual(LABEL_REST);
  });

  it('lets a riding label run over free lane, but stops and hides it before the next span', () => {
    // Room to ride: 300 − 100 − 8 − 80 = 112px from the span's left.
    expect(place(190)).toEqual({ placement: { x: 108, onFill: false, riding: true }, hidden: false, jumped: false });
    expect(place(200)).toEqual({ placement: { x: 112, onFill: false, riding: true }, hidden: true, jumped: false });
    // With less room than its padding, it hides at its padding.
    expect(place(200, { over: { freeTo: 190 } }).placement.x).toBe(8);
  });

  it('marks a jump further than the playhead moved, as a label stops or starts riding', () => {
    const open = { freeTo: 400 }; // room to ride to the end of the dodge zone
    const riding = place(206, { over: open }).placement;
    expect(riding).toEqual({ x: 124, onFill: false, riding: true });
    // The playhead leaves the zone by 1px: the label lands back at its padding, on the fill.
    expect(place(207, { moved: 1, last: riding, over: open })).toEqual({
      placement: { x: 8, onFill: true, riding: false },
      hidden: false,
      jumped: true,
    });
    // Entering the zone, it starts riding from where it rests: no jump.
    expect(place(90, { moved: 1, last: place(89).placement }).jumped).toBe(false);
    // The crosshair glides off its row, the playhead still: it lands back behind the playhead.
    expect(place(150, { cross: 145, moved: 0, last: place(150).placement }).jumped).toBe(true);
    // The first placement has nothing to jump from.
    expect(place(207, { last: riding }).jumped).toBe(false);
  });
});

describe('tagMonth', () => {
  it('shows the month to the right of the playhead', () => {
    expect(tagMonth(24288.5, T)).toBe(24288);
    expect(tagMonth(24323, T)).toBe(24322);
  });
  it('shows a job’s first month when the playhead sits exactly on its start', () => {
    expect(tagMonth(24304, T)).toBe(24304);
    expect(tagMonth(24304 + 1e-12, T)).toBe(24304);
    expect(tagMonth(24301, T)).toBe(24300);
  });
  it('never shows a month before the axis', () => {
    expect(tagMonth(24228, T)).toBe(24228);
  });
});
