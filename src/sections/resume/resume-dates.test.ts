import { describe, expect, it } from 'vitest';
import { formatDuration, formatYearMonth, inclusiveMonths, monthOf, monthRange, parseMonth } from './resume-dates';

const EN = { year: '{n} yr', years: '{n} yrs', month: '{n} mo', months: '{n} mo' };
const ES = { year: '{n} año', years: '{n} años', month: '{n} mes', months: '{n} meses' };
const NOW = 24322; // 2026-11

describe('parseMonth', () => {
  it('reads YYYY-MM as a month index', () => {
    expect(parseMonth('2026-11', 'start')).toBe(24322);
    expect(parseMonth('2019-01', 'end')).toBe(24228);
  });
  it('spans a bare year from January to December', () => {
    expect(parseMonth('2017', 'start')).toBe(2017 * 12);
    expect(parseMonth('2025', 'end')).toBe(2025 * 12 + 11);
  });
  it.each(['2025-13', '2025-00', '25-01', '2025-1', 'May 2025', ''])('rejects %j', (value) => {
    expect(() => parseMonth(value, 'start')).toThrow(RangeError);
  });
});

describe('monthOf / formatYearMonth', () => {
  it('uses the local calendar month', () => expect(monthOf(new Date(2026, 10, 30))).toBe(24322));
  it('prints YYYY·MM', () => {
    expect(formatYearMonth(24322)).toBe('2026·11');
    expect(formatYearMonth(24228)).toBe('2019·01');
  });
});

describe('monthRange / inclusiveMonths', () => {
  it('counts both end months; an open end is the build month', () => {
    expect(inclusiveMonths(monthRange('2025-05', null, NOW))).toBe(19);
    expect(inclusiveMonths(monthRange('2021-03', '2025-02', NOW))).toBe(48);
    expect(inclusiveMonths(monthRange('2020-01', '2020-11', NOW))).toBe(11);
    expect(inclusiveMonths(monthRange('2017', '2025', NOW))).toBe(108);
    expect(inclusiveMonths(monthRange('2021', '2021', NOW))).toBe(12);
  });
  it('rejects an end before the start', () => {
    expect(() => monthRange('2021-03', '2021-02', NOW)).toThrow(RangeError);
    expect(() => monthRange('2027-01', null, NOW)).toThrow(RangeError);
  });
});

describe('formatDuration', () => {
  it.each([
    [19, '1 yr 7 mo', '1 año 7 meses'], [48, '4 yrs', '4 años'], [11, '11 mo', '11 meses'], [12, '1 yr', '1 año'],
    [13, '1 yr 1 mo', '1 año 1 mes'], [1, '1 mo', '1 mes'], [0, '0 mo', '0 meses'], [108, '9 yrs', '9 años'],
  ])('%i months', (months, en, es) => {
    expect(formatDuration(months, EN)).toBe(en);
    expect(formatDuration(months, ES)).toBe(es);
  });
  it('rounds the fractional values a count-up passes, and never goes negative', () => {
    expect(formatDuration(18.6, EN)).toBe('1 yr 7 mo');
    expect(formatDuration(-3, EN)).toBe('0 mo');
  });
});
