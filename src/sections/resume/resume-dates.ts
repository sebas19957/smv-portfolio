import { fillTemplate } from '../../i18n/template';
import type { DurationCopy } from '../../i18n/types';


export interface MonthRange {
  readonly start: number;
  readonly end: number;
}

const MONTH_PATTERN = /^(\d{4})(?:-(\d{2}))?$/;

/** 'YYYY-MM' or 'YYYY' (start is January, end is December) as a month index (year * 12 + month0). */
export function parseMonth(value: string, edge: 'start' | 'end'): number {
  const match = MONTH_PATTERN.exec(value);
  if (!match) throw new RangeError(`Invalid month "${value}"`);
  const year = Number(match[1]);
  if (match[2] === undefined) return year * 12 + (edge === 'start' ? 0 : 11);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new RangeError(`Invalid month "${value}"`);
  return year * 12 + month - 1;
}

/** Local calendar month index of a date. */
export function monthOf(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

/** Month index as 'YYYY·MM'. */
export function formatYearMonth(month: number): string {
  const year = Math.floor(month / 12);
  return `${String(year).padStart(4, '0')}·${String((month % 12) + 1).padStart(2, '0')}`;
}

/** Inclusive month range; an open end (`null`) is `now`. */
export function monthRange(start: string, end: string | null, now: number): MonthRange {
  const range = { start: parseMonth(start, 'start'), end: end === null ? now : parseMonth(end, 'end') };
  if (range.end < range.start) throw new RangeError(`Range ends before it starts: ${start} to ${end ?? 'now'}`);
  return range;
}

/** Months covered by the range, counting both end months. */
export function inclusiveMonths(range: MonthRange): number {
  return range.end - range.start + 1;
}

/** '1 yr 7 mo' style label. Fractional input (a count-up) is rounded; negatives clamp to 0. */
export function formatDuration(months: number, labels: DurationCopy): string {
  const total = Math.max(0, Math.round(months));
  const y = Math.floor(total / 12);
  const r = total % 12;
  const parts: string[] = [];
  if (y > 0) parts.push(fillTemplate(y === 1 ? labels.year : labels.years, { n: y }));
  if (r > 0) parts.push(fillTemplate(r === 1 ? labels.month : labels.months, { n: r }));
  return parts.length > 0 ? parts.join(' ') : fillTemplate(labels.months, { n: 0 });
}
