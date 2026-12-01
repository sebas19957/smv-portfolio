/**
 * Server-only view model for the Resume section: joins profile facts with
 * localized copy. Imported by Astro components, never by client code.
 */
import type { TechChip } from '../../i18n/content/tech';
import type { AccentKey, EducationCategory, Profile, ResumeCopy } from '../../i18n/types';
import { formatDuration, inclusiveMonths, monthRange, type MonthRange } from './resume-dates';
import { splitFigures, type TextRun } from './reading-list';
import { buildTimeline, type ResumeTimeline } from './resume-timeline';

export const EDUCATION_ACCENT: AccentKey = 'blue';

export interface JobView {
  readonly id: string;
  readonly number: number;
  readonly accent: AccentKey;
  readonly company: string;
  readonly short: string;
  readonly location: string;
  readonly position: string;
  readonly period: string;
  readonly description: string | null;
  readonly duties: readonly string[];
  readonly achievements: readonly (readonly TextRun[])[];
  readonly tech: readonly TechChip[];
  readonly current: boolean;
  readonly months: number;
  readonly duration: string;
}

export interface EducationView {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly short: string;
  readonly institution: string;
  readonly period: string;
  readonly description: string;
  readonly category: EducationCategory;
  readonly categoryLabel: string;
  readonly months: number;
  readonly duration: string;
}

export interface ResumeView {
  readonly now: number;
  /** `timeline.work[i]` is `jobs[i]`; `timeline.education[k]` is `education[k]`. */
  readonly timeline: ResumeTimeline;
  readonly jobs: readonly JobView[];
  readonly education: readonly EducationView[];
  /** First start year - last end year, e.g. '2017 - 2025'. */
  readonly educationPeriod: string;
}

function assertPaired(kind: string, factIds: readonly string[], copyIds: readonly string[]): void {
  for (const id of factIds) if (!copyIds.includes(id)) throw new Error(`Resume ${kind} "${id}" has a fact but no copy`);
  for (const id of copyIds) if (!factIds.includes(id)) throw new Error(`Resume ${kind} "${id}" has copy but no fact`);
}

export function buildResumeView(
  profile: Pick<Profile, 'experience' | 'education'>,
  copy: ResumeCopy,
  now: number,
): ResumeView {
  // Fails the build, not the page: the pinned scene needs both lanes, and the period reads both ends.
  if (profile.experience.length === 0) throw new Error('Resume needs at least one job');
  if (profile.education.length === 0) throw new Error('Resume needs at least one education entry');
  assertPaired('experience', profile.experience.map((f) => f.id), copy.experience.map((c) => c.id));
  assertPaired('education', profile.education.map((f) => f.id), copy.education.map((c) => c.id));
  profile.education.forEach((fact, i) => {
    if (copy.education[i].id !== fact.id) {
      throw new Error(`Resume education "${fact.id}" is out of order with its copy ("${copy.education[i].id}")`);
    }
  });

  const durationCopy = copy.timeline.duration;
  const workRanges: MonthRange[] = profile.experience.map((f) => monthRange(f.start, f.end, now));
  const eduRanges: MonthRange[] = profile.education.map((f) => monthRange(f.start, f.end, now));

  const jobs = profile.experience.map((fact, i): JobView => {
    const text = copy.experience.find((c) => c.id === fact.id)!;
    const months = inclusiveMonths(workRanges[i]);
    return {
      id: fact.id,
      number: i + 1,
      accent: fact.accent,
      company: fact.company,
      short: fact.short,
      location: fact.location,
      position: text.position,
      period: text.period,
      description: text.description ?? null,
      duties: text.responsibilities,
      achievements: text.achievements.map(splitFigures),
      tech: fact.tech,
      current: fact.current,
      months,
      duration: formatDuration(months, durationCopy),
    };
  });

  const education = copy.education.map((text, k): EducationView => {
    const months = inclusiveMonths(eduRanges[k]);
    return {
      id: text.id,
      number: k + 1,
      title: text.title,
      short: text.short,
      institution: text.institution,
      period: text.period,
      description: text.description,
      category: text.category,
      categoryLabel: copy.educationCategories[text.category],
      months,
      duration: formatDuration(months, durationCopy),
    };
  });

  const startYear = Math.min(...eduRanges.map((r) => Math.floor(r.start / 12)));
  const endYear = Math.max(...eduRanges.map((r) => Math.floor(r.end / 12)));

  return {
    now,
    timeline: buildTimeline({ now, work: workRanges, education: eduRanges }),
    jobs,
    education,
    educationPeriod: `${startYear} - ${endYear}`,
  };
}
