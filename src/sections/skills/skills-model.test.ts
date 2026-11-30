import { describe, expect, it } from 'vitest';
import { profile } from '../../i18n/content/profile';
import { LOCALES } from '../../i18n/locales';
import { SHORT_NAME_MAX, SKILL_SERIES, groupSkills, seriesStats, skillName, skillShortName, spectrumLines } from './skills-model';

describe('SKILL_SERIES', () => {
  it('orders the seven series with their accents', () => {
    expect(SKILL_SERIES.map((s) => `${s.category}:${s.accent}`)).toEqual([
      'frontend:blue', 'backend:vermilion', 'mobile:green', 'devops:amber', 'cloud:teal', 'tools:orange', 'ai:violet',
    ]);
  });
});

describe('names', () => {
  it('falls back from short to full name, per locale', () => {
    expect(skillShortName({ name: 'Vite' }, 'en')).toBe('Vite');
    expect(skillShortName({ name: 'Redux Toolkit', short: 'Redux TK' }, 'es')).toBe('Redux TK');
    expect(skillShortName({ name: { en: 'AI Agents', es: 'Agentes de IA' } }, 'es')).toBe('Agentes de IA');
    expect(skillShortName({ name: { en: 'AI Agents', es: 'Agentes de IA' }, short: { en: 'AI Agents', es: 'Agentes IA' } }, 'es')).toBe('Agentes IA');
    expect(skillName({ name: { en: 'AI Agents', es: 'Agentes de IA' } }, 'en')).toBe('AI Agents');
  });
  it('keeps every cell label short enough for a 113px cell', () => {
    for (const locale of LOCALES) for (const skill of profile.skills) expect(skillShortName(skill, locale).length, skillName(skill, locale)).toBeLessThanOrEqual(SHORT_NAME_MAX);
  });
  it('uses the agreed short labels', () => {
    const short = (name: string) => skillShortName(profile.skills.find((s) => skillName(s, 'en') === name)!, 'en');
    expect(short('React Testing Library')).toBe('RTL');
    expect(short('styled-components')).toBe('styled-c.');
    expect(short('Android Studio')).toBe('Android St.');
  });
});

describe('groupSkills', () => {
  const series = groupSkills(profile.skills, 'en');
  it('groups the profile into the seven series, in data order', () => {
    expect(series.map((s) => s.category)).toEqual(SKILL_SERIES.map((s) => s.category));
    expect(series.map((s) => s.skills.length)).toEqual([15, 15, 5, 7, 5, 4, 6]);
    expect(series.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(series[0].skills[0]).toMatchObject({ index: 1, name: 'React.js', level: 95 });
    expect(series[2].skills[0]).toMatchObject({ index: 31, name: 'Flutter' });
  });
  it('numbers each skill once, 1 to 57', () => {
    expect(series.flatMap((s) => s.skills.map((k) => k.index)).sort((a, b) => a - b)).toEqual(Array.from({ length: 57 }, (_, i) => i + 1));
  });
});

describe('seriesStats', () => {
  it('reports count, rounded mean, peak, low and distinct levels', () => {
    expect(seriesStats([95, 95, 90, 90, 95, 75, 85, 95, 90, 85, 90, 80, 80, 85, 75])).toEqual({ count: 15, mean: 87, peak: 95, low: 75, distinct: 5 });
    expect(seriesStats([95, 70, 75, 70]).mean).toBe(78);
  });
  it('is all zeros for an empty series', () => {
    expect(seriesStats([])).toEqual({ count: 0, mean: 0, peak: 0, low: 0, distinct: 0 });
  });
});

describe('spectrumLines', () => {
  it('counts each distinct level, lowest first', () => {
    expect(spectrumLines([90, 90, 85])).toEqual([{ level: 85, count: 1 }, { level: 90, count: 2 }]);
  });
});
