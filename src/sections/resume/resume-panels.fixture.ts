import { pad2 } from '../../i18n';
import { collapsed, DURATION_COPY, NOW_TEXT } from './resume-chart.fixture';
import { formatDuration } from './resume-dates';

/**
 * Test support for the pinned panels and readers: the Task 8 panel contract (`ResumeJobPanel`,
 * `ResumePanelHead`, `ReadingList` and `ResumeEducationPanel`), trimmed to the hooks they read and write.
 */

export interface JobFixture {
  readonly months: number;
  readonly role: string;
  readonly company: string;
  readonly description: string | null;
  readonly duties: readonly string[];
  /** Percentages become `[data-figure]` runs, as `splitFigures` makes them. */
  readonly achievements: readonly string[];
  readonly chips: readonly string[];
}

/** Job 0 has 3 duties and 2 achievements; its second achievement holds the figure 30. Job 1 spans 48 months. */
export const JOBS: readonly JobFixture[] = [
  {
    months: 19,
    role: 'Frontend developer',
    company: 'Home Power',
    description: null,
    duties: ['Built the storefront.', 'Wrote the component tests.', 'Shipped every week.'],
    achievements: ['Cut the bundle in half.', 'Raised conversion by 30%.'],
    chips: ['React', 'TypeScript', 'Vite'],
  },
  {
    months: 48,
    role: 'Full-stack developer',
    company: 'Mercadeo Virtual',
    description: 'An agency building e-commerce for retail brands.',
    duties: ['Led the storefront rebuild.', 'Ran the code reviews.', 'Owned the deploys.', 'Mentored two developers.'],
    achievements: ['Halved the page weight.', 'Grew organic traffic by 25%.', 'Moved the team to CI.'],
    chips: ['Node', 'NestJS', 'PostgreSQL', 'Docker'],
  },
  {
    months: 11,
    role: 'Frontend engineer',
    company: 'Atlas Global',
    description: 'A logistics platform.',
    duties: ['Built the dashboard.', 'Wrote the design system.'],
    achievements: ['Shipped the tracking view.'],
    chips: ['Vue', 'Pinia'],
  },
];

export const EDUCATION = [
  { title: 'Systems Engineering', institution: 'University', period: '2008 - 2017' },
  { title: 'NestJS', institution: 'Academy', period: '2022' },
  { title: 'React · Next', institution: 'Academy', period: '2023' },
] as const;

const figures = (text: string) =>
  text.replace(
    /(\d+)%/g,
    (run, n: string) => `<b class="reading__figure"><span aria-hidden="true" data-figure="${n}">${run}</span><span class="sr-only">${run}</span></b>`,
  );

interface MetaRow {
  readonly label: string;
  readonly value: string;
  readonly months?: number;
}

function head(badge: string, kicker: string, title: string, meta: readonly MetaRow[], company?: string, description?: string | null): string {
  return `
    <header class="panel-head" data-panel-head>
      <div>
        <div><span class="num-badge hud-label" data-panel-badge>${badge}</span> <span data-panel-fade><span class="hud-label" data-panel-decode>${kicker}</span></span></div>
        <h3 data-panel-role>${title}</h3>
        ${company ? `<p class="hud-label" data-panel-fade><span data-panel-decode>${company}</span></p>` : ''}
        ${description ? `<p data-panel-desc>${description}</p>` : ''}
      </div>
      <dl class="hud-label" data-panel-fade>
        ${meta
          .map((row) => `<div><dt>${row.label}</dt>${row.months === undefined ? `<dd data-panel-decode>${row.value}</dd>` : `<dd data-panel-months="${row.months}">${row.value}</dd>`}</div>`)
          .join('')}
      </dl>
    </header>`;
}

function readingList(kind: 'duties' | 'achievements', items: readonly string[]): string {
  return `
    <section data-list="${kind}">
      <header><h4>${kind}</h4><span aria-hidden="true"><span><b data-list-current>00</b> / </span>${pad2(items.length)}</span></header>
      <div data-list-window>
        <ol data-list-track>
          ${items
            .map(
              (text, i) =>
                `<li data-list-item><span data-list-text>${kind === 'achievements' ? `<span aria-hidden="true">${pad2(i + 1)}</span>` : ''}<span>${figures(text)}</span></span></li>`,
            )
            .join('')}
        </ol>
      </div>
    </section>`;
}

export function jobPanel(job: JobFixture, step: number, total: number): string {
  const meta = [
    { label: 'Period', value: `${2020 + step} - ${NOW_TEXT}` },
    { label: 'Location', value: 'Remote' },
    { label: 'Span', value: formatDuration(job.months, DURATION_COPY), months: job.months },
  ];
  return `
    <li id="resume-job-${step}" data-resume-panel="${step}" data-pin-step="${step}">
      ${head(pad2(step + 1), `Experience · ${pad2(step + 1)} / ${pad2(total)}`, job.role, meta, job.company, job.description)}
      <div>
        ${readingList('duties', job.duties)}
        ${readingList('achievements', job.achievements)}
        <section>
          <h4><span>Stack</span><span aria-hidden="true">${pad2(job.chips.length)}</span></h4>
          <div data-chip-window><div data-chip-track>${job.chips.map((chip) => `<span class="chip">${chip}</span>`).join('')}</div></div>
        </section>
      </div>
    </li>`;
}

export function educationPanel(step: number): string {
  const meta = [
    { label: 'Period', value: '2008 - 2023' },
    { label: 'Entries', value: pad2(EDUCATION.length) },
  ];
  return `
    <li id="resume-education" data-resume-panel="${step}" data-pin-step="${step}">
      ${head(pad2(step + 1), `Education · ${pad2(EDUCATION.length)} entries`, 'Education', meta)}
      <ol>
        ${EDUCATION.map(
          (entry, k) => `
          <li data-edu-card="${k}">
            <div><span aria-hidden="true">${pad2(k + 1)}</span><span><span class="chip">Degree</span><span class="chip">${entry.period}</span></span></div>
            <h4>${entry.title}</h4>
            <p>${entry.institution}</p>
            <span aria-hidden="true">${pad2(k + 1)}</span>
          </li>`,
        ).join('')}
      </ol>
    </li>`;
}

/** The panels list: one panel per job, then the education panel. */
export function panelsMarkup(jobs: readonly JobFixture[] = JOBS): string {
  return `
    <ol aria-label="Resume" data-swipe-track>
      ${jobs.map((job, step) => jobPanel(job, step, jobs.length)).join('')}
      ${educationPanel(jobs.length)}
    </ol>`;
}

/** happy-dom has no layout: every list line 60px below the last in a 300px track, read through a 200px window. */
export const LIST_LAYOUT = { line: 60, track: 300, window: 200 } as const;
/** The chips stack: 260px of chips in a 200px window. */
export const CHIP_LAYOUT = { content: 260, window: 200 } as const;

/** Stubs the readers' metrics and, in panel order, the job heads' heights. */
export function stubPanelLayout(root: HTMLElement, heads: readonly number[] = []): void {
  const define = (el: Element, props: Record<string, number>) => {
    for (const [key, value] of Object.entries(props)) Object.defineProperty(el, key, { configurable: true, value });
  };
  root.querySelectorAll('[data-list-track]').forEach((track) => {
    define(track, { offsetHeight: LIST_LAYOUT.track });
    track.querySelectorAll(':scope > [data-list-item]').forEach((item, i) => define(item, { offsetTop: i * LIST_LAYOUT.line }));
  });
  root.querySelectorAll('[data-list-window]').forEach((window) => define(window, { clientHeight: LIST_LAYOUT.window }));
  root.querySelectorAll('[data-chip-track]').forEach((track) => define(track, { offsetHeight: CHIP_LAYOUT.content }));
  root.querySelectorAll('[data-chip-window]').forEach((window) => define(window, { clientHeight: CHIP_LAYOUT.window }));
  heads.forEach((height, k) => {
    const node = root.querySelector(`[data-resume-panel="${k}"] [data-panel-head]`);
    if (node) define(node, { offsetHeight: height });
  });
}

/** Every element under `root` with its attributes (as a set) and, for leaves, its collapsed text. */
export function markupSnapshot(root: Element): string[] {
  return [root, ...root.querySelectorAll('*')].map((node) => {
    const attrs = [...node.attributes].map((attr) => `${attr.name}=${JSON.stringify(attr.value)}`).sort();
    const text = node.childElementCount === 0 ? ` "${collapsed(node)}"` : '';
    return `${node.tagName.toLowerCase()} ${attrs.join(' ')}${text}`;
  });
}
