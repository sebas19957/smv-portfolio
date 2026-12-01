import { describe, expect, it } from 'vitest';
import { getContent } from '../../i18n';
import { buildResumeView } from './resume-view';

const NOW = 24322;
const view = (locale: 'en' | 'es') => {
  const { profile, copy } = getContent(locale);
  return buildResumeView(profile, copy.resume, NOW);
};

describe('buildResumeView', () => {
  it('joins each job with its copy, in profile order, with inclusive durations', () => {
    const { jobs } = view('en');
    expect(jobs.map((j) => [j.id, j.number, j.months, j.duration, j.current])).toEqual([
      ['home-power', 1, 19, '1 yr 7 mo', true],
      ['mercadeo-virtual', 2, 48, '4 yrs', false],
      ['atlas-global', 3, 11, '11 mo', false],
    ]);
    expect(jobs[1].achievements[1]).toContainEqual({ text: '30%', figure: 30 });
    expect(jobs[0].description).toBeNull();
  });

  it('formats durations per locale', () => {
    expect(view('es').jobs.map((j) => j.duration)).toEqual(['1 año 7 meses', '4 años', '11 meses']);
  });

  it('builds the education entries and the timeline from the facts', () => {
    const v = view('en');
    expect(v.education.map((e) => [e.id, e.short, e.duration, e.categoryLabel])).toEqual([
      ['systems-engineering', 'Systems Engineering', '9 yrs', 'Systems'],
      ['nestjs-microservices', 'NestJS', '1 yr', 'Diploma'],
      ['react-nextjs', 'React · Next', '1 yr', 'Diploma'],
    ]);
    expect(v.educationPeriod).toBe('2017 - 2025');
    expect(v.timeline.work[1].left).toBeCloseTo(21 / 95, 9);
    expect(v.timeline.education.map((s) => s.row)).toEqual([0, 1, 1]);
  });

  it('fails loudly on a fact or copy entry without its pair (content is never dropped)', () => {
    const { profile, copy } = getContent('en');
    expect(() => buildResumeView({ ...profile, education: profile.education.slice(1) }, copy.resume, NOW)).toThrow(
      /systems-engineering/,
    );
    expect(() => buildResumeView({ ...profile, experience: profile.experience.slice(1) }, copy.resume, NOW)).toThrow(
      /home-power/,
    );
  });

  // The pinned scene needs a job and an education entry, and the education period reads both ends.
  it('fails the build on an empty work or education list', () => {
    const { profile, copy } = getContent('en');
    expect(() => buildResumeView({ ...profile, experience: [] }, { ...copy.resume, experience: [] }, NOW)).toThrow(
      /at least one job/,
    );
    expect(() => buildResumeView({ ...profile, education: [] }, { ...copy.resume, education: [] }, NOW)).toThrow(
      /at least one education entry/,
    );
  });

  it.each(['en', 'es'] as const)('carries every copy item unchanged (%s)', (locale) => {
    const { profile, copy } = getContent(locale);
    const v = buildResumeView(profile, copy.resume, NOW);
    expect(v.jobs).toHaveLength(copy.resume.experience.length);
    expect(v.education).toHaveLength(copy.resume.education.length);
    v.jobs.forEach((job, i) => {
      const source = copy.resume.experience.find((e) => e.id === job.id)!;
      const fact = profile.experience.find((e) => e.id === job.id)!;
      expect(job.duties).toEqual(source.responsibilities);
      expect(job.achievements).toHaveLength(source.achievements.length);
      expect(job.achievements.map((runs) => runs.map((r) => r.text).join(''))).toEqual(source.achievements);
      expect(job.description).toBe(source.description ?? null);
      expect(job.position).toBe(source.position);
      expect(job.period).toBe(source.period);
      expect(job.tech).toEqual(fact.tech);
      expect(job.company).toBe(fact.company);
      expect(job.number).toBe(i + 1);
    });
    v.education.forEach((entry, i) => {
      const source = copy.resume.education[i];
      expect(entry.id).toBe(source.id);
      expect(entry.title).toBe(source.title);
      expect(entry.institution).toBe(source.institution);
      expect(entry.period).toBe(source.period);
      expect(entry.description).toBe(source.description);
      expect(entry.categoryLabel).toBe(copy.resume.educationCategories[source.category]);
    });
  });
});
