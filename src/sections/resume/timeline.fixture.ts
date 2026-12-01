import type { MonthRange } from './resume-dates';
import { buildTimeline, type ResumeTimeline } from './resume-timeline';

export const FIXTURE_NOW = 24322;

export const FIXTURE_RANGES: { work: MonthRange[]; education: MonthRange[] } = {
  work: [
    { start: 24304, end: 24322 },
    { start: 24254, end: 24301 },
    { start: 24240, end: 24250 },
  ],
  education: [
    { start: 24204, end: 24311 },
    { start: 24252, end: 24263 },
    { start: 24240, end: 24251 },
  ],
};

export function fixtureTimeline(): ResumeTimeline {
  return buildTimeline({ now: FIXTURE_NOW, ...FIXTURE_RANGES });
}
