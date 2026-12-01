import type { Locale } from '../../i18n/locales';
import type { AccentKey, SkillCategory, SkillFact } from '../../i18n/types';
import type { BrandIconRef } from '../../shared/ui/brand-icons';

export interface SkillSeriesDef {
  readonly category: SkillCategory;
  readonly accent: AccentKey;
}

/** Display order and accent of the seven series. */
export const SKILL_SERIES: readonly SkillSeriesDef[] = [
  { category: 'frontend', accent: 'blue' },
  { category: 'backend', accent: 'vermilion' },
  { category: 'mobile', accent: 'green' },
  { category: 'devops', accent: 'amber' },
  { category: 'cloud', accent: 'teal' },
  { category: 'tools', accent: 'orange' },
  { category: 'ai', accent: 'violet' },
];

/** Longest cell label that fits a 113px cell. */
export const SHORT_NAME_MAX = 11;

type Localized = string | Readonly<Record<'en' | 'es', string>>;

const localize = (value: Localized, locale: Locale): string => (typeof value === 'string' ? value : value[locale]);

export function skillName(skill: Pick<SkillFact, 'name'>, locale: Locale): string {
  return localize(skill.name, locale);
}

export function skillShortName(skill: Pick<SkillFact, 'name' | 'short'>, locale: Locale): string {
  return localize(skill.short ?? skill.name, locale);
}

export interface SkillEntry {
  readonly index: number;
  readonly name: string;
  readonly short: string;
  readonly level: number;
  readonly icon: BrandIconRef;
}

export interface SeriesStats {
  readonly count: number;
  readonly mean: number;
  readonly peak: number;
  readonly low: number;
  readonly distinct: number;
}

export interface SeriesGroup extends SkillSeriesDef {
  readonly number: number;
  readonly skills: readonly SkillEntry[];
  readonly stats: SeriesStats;
}

export function seriesStats(levels: readonly number[]): SeriesStats {
  if (levels.length === 0) return { count: 0, mean: 0, peak: 0, low: 0, distinct: 0 };
  const sum = levels.reduce((total, level) => total + level, 0);
  return {
    count: levels.length,
    mean: Math.round(sum / levels.length),
    peak: Math.max(...levels),
    low: Math.min(...levels),
    distinct: new Set(levels).size,
  };
}

export function groupSkills(skills: readonly SkillFact[], locale: Locale): SeriesGroup[] {
  return SKILL_SERIES.map((def, position) => {
    const entries: SkillEntry[] = [];
    skills.forEach((skill, at) => {
      if (skill.category !== def.category) return;
      entries.push({ index: at + 1, name: skillName(skill, locale), short: skillShortName(skill, locale), level: skill.level, icon: skill.icon });
    });
    return { ...def, number: position + 1, skills: entries, stats: seriesStats(entries.map((entry) => entry.level)) };
  });
}

export interface SpectrumLine {
  readonly level: number;
  readonly count: number;
}

export function spectrumLines(levels: readonly number[]): SpectrumLine[] {
  const counts = new Map<number, number>();
  for (const level of levels) counts.set(level, (counts.get(level) ?? 0) + 1);
  return [...counts].map(([level, count]) => ({ level, count })).sort((a, b) => a.level - b.level);
}
