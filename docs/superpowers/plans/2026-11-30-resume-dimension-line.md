# Resume Dimension Line Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the stacked Resume rows with a technical timeline ("cota"). On desktop the section pins: a playhead moves along a NOW→2019 ruler, dimensions the active job, and reads that job's lists through masked windows, then sweeps the education lane. On mobile it becomes CSS swipe cards under a mini ruler. Without JS, with reduced motion or on short desktop heights it is a static stacked layout in the same visual language.

**Architecture:** Server-rendered Astro markup is complete on its own, and CSS alone gives the static, swipe and no-JS layouts. Pure, unit-tested modules own the dates, the timeline geometry, the playhead choreography, the reading windows and the view model. Thin DOM controllers (Dispose pattern, `gsap.matchMedia()`) add the pinned mode through the shared `mountPinnedSection` from the Skills unit. Every tween created after mount belongs to one detached `gsap.context` per pinned scene. Localized strings reach the client only as `data-*` attributes.

**Tech Stack:** Astro 7, TypeScript 6, GSAP 3.15 (ScrollTrigger, ScrambleText, SplitText, CustomEase), Lenis 1.3 (on `gsap.ticker`), Vitest 5 (+ happy-dom per file), headless Chrome over CDP for QA.

**Spec:** `docs/superpowers/specs/2026-11-30-pinned-sections-redesign-design.md`. The sections that apply are "Shared architecture", "Resume: dimension line ("cota")", "Resolved after builder review" items 1, 2, 3, 4 and 7, and "Testing". The visual reference is prototype A in `.superpowers/brainstorm/188119-1796051069/content/resume.html`. It is throwaway, and every value it contributes is copied into this plan. Its screenshots are `$SCRATCH/proto/resume/shot-a1-reading-mercadeo-1440.png` (Mercadeo being read), `shot-a2-job-swap-midframe-1440.png` (job swap mid-frame) and `shot-a3-education-sweep-1440.png` (education sweep). Where the spec states a rule, the spec wins: the crosshair stays clear of labels, education dimensions show a duration, and "Present" is the build date.

Paths used below:
- `$REPO` = `/home/smosquera/Documentos/personal-projects/smv-portfolio-2`
- `$SCRATCH` = `/tmp/claude-1028801625/-home-smosquera-Documentos-personal-projects-smv-portfolio-2/62471972-d87f-4359-b5de-2000bf0e8a96/scratchpad`
- `$QA` = `$SCRATCH/qa/resume` (screenshots, patches and the QA script)

Month arithmetic used everywhere: a **month index** is `year × 12 + (month − 1)`, so 2026-11 is 24322. A **boundary** `b` is the instant month `b` starts. The ruler runs from boundary `now + 1` (NOW, x = 0, left) to boundary `axisStart` (x = 1, right).

## Global Constraints

- **Content:** do not summarize, shorten or drop any content. That covers all 3 jobs with every responsibility, achievement, description, tech chip, period and location, and all 3 education entries with title, institution, period, description and category. New text is limited to HUD/UI labels and the span short labels.
- **Copy files:** every new label goes into `src/i18n/types.ts`, `content/en.ts` and `content/es.ts`. Code, comments, identifiers and English UI copy are in English. Spanish appears only in `es.ts`. Display periods stay the copy strings. Structured dates are used only for positions and durations.
- **Dates:** "Present" is the build month, `monthOf(new Date())` at render time. Never hard-code it. Durations count months inclusively and are formatted per locale.
- **Visual language:** paper and ink, 1px hairlines, `.tick` crosshairs, mono HUD labels (`.hud-label`) that decode, numbers that count, one accent per item, no radius, no shadows. Job accents come from `ExperienceFact.accent`; education uses `accent-blue` (prototype). Company names use `--app-ink`.
- **Mode gates:**
  - Pinned only when `MQ.pinned` matches (desktop, motion allowed, at least 1024×700).
  - Desktop without the pin is static.
  - Under 64rem it is swipe, through CSS scroll-snap alone, with or without JS.
- **Pin mechanism:**
  - Reuse `mountPinnedSection` and `pinned.css` unchanged.
  - Never use the ScrollTrigger `pin`, never snap, never change Lenis settings.
  - Span clicks call `controls.scrollToStep(step)`. They never set progress.
- **Lifecycle:**
  - Every controller returns a `Dispose` and uses `gsap.matchMedia()`.
  - Each pinned scene owns ONE `detachedContext(root)`, created outside the matchMedia context. Every tween created after mount (ScrollTrigger callbacks, swaps, counts, decodes, `quickTo`) is added to it.
  - `dispose` reverts that context, `clearProps` every element it touched, and writes back every text it changed (counters, counts, decodes, the playhead tag, figures).
  - A mode switch leaves the section byte-identical to a clean static load. Task 12 `--probe=modes` asserts this.
- **Decode targets:** `replayDecode` kills every tween on its element. Never tween anything else on a decode target. Fade its wrapper (`[data-panel-fade]`) instead.
- **GSAP gotchas from the Skills unit:**
  - `overwrite: 'auto'` does not kill a tween still in its delay. Use `overwrite: true` wherever the last change must win: dimension fades, panel chapter fades, the crosshair.
  - `ctx.add(fn)` calls `fn(ctx)`, so never pass a function that has an optional parameter straight to it. Wrap it in an arrow function.
  - Never tween transforms on an element that is `display: none` in the current mode, because GSAP re-parents it to parse transforms. In happy-dom tests, compare collapsed text (`textContent.replace(/\s+/g, ' ').trim()`).
- **Client bundle:**
  - Client modules never import `src/i18n/index.ts`, `content/*` or `profile.ts`.
  - They import `src/i18n/template.ts`, type-only `src/i18n/types.ts`, the pure resume modules and shared motion only.
  - Strings and dates reach the client as `data-*` attributes on `[data-resume]` and the spans.
- **Accessibility:**
  - All content stays in the DOM in reading order: heading, lead, timeline buttons, panels.
  - Inactive panels are hidden with `opacity` only, never `visibility` or `display`.
  - Ruler, gutter, dimension lines, playhead, HUD, mini ruler, counters and decorative numerals are `aria-hidden`.
  - Span jumps are real `<button>`s. They are `disabled` in the server HTML and enabled by JS, so no-JS pages have no dead controls.
  - There are no live regions.
- **DOM contract:**
  - Hooks are listed in Task 8. Every pinned-only hiding rule is scoped under `[data-pinned]`, so no-JS and reduced motion stay complete.
  - Decorative copies use their own hooks (`[data-mini-range]`, `[data-dim]`), never the real ones (`[data-span]`, `[data-resume-panel]`).
  - Controllers scope queries, for example `[data-resume-lanes] [data-span]`.
- **`--stuck-top` is a `calc()` string:** never `parseFloat` it. Lenis `scrollTo(el)` and `scrollIntoView` already honour `scroll-margin-top: var(--stuck-top)`. QA measures it with a probe `div` of `height: var(--stuck-top)`.
- **Viewports to check:**
  - 320 (WCAG reflow) and 390;
  - 900–1023 (tablet swipe);
  - 1280×700, 1280×800 and 1440×900 (pinned).
- **Tests:**
  - Strict TDD for pure logic: write the failing test, watch it fail, then implement.
  - `pnpm test` and `pnpm check` must stay green.
  - DOM and visual work is verified by happy-dom dispose tests and QA in `$QA`.
- **No commits, no pushes, no staging:** the owner has not asked for any. Every task ends with a verification step.
- **Dirty tree:** the working tree holds uncommitted work. Never revert, reformat or restage unrelated files, and never run a formatter over the repo.
- **Shell:** use `rg`/`fd`/`eza` in commands. `bat` and `sd` are not installed, so read files with the Read tool. Never use `cat`/`grep`/`find`/`ls`/`sed`.
- **Dev server:** it runs at `http://localhost:4322`. Check it with `pnpm astro dev status`. If it is down, start it with `pnpm astro dev --background`, and never start a second one.

## Review Focus

1. **Short desktop heights and Spanish** (1280×700, `/es/`). Watch Mercadeo's two-line description under the fixed header height, the 22-chip Mercadeo stack, the long Spanish periods in the meta table ("Marzo 2021 - Febrero 2025") and "1 año 7 meses" in a narrow dimension. Nothing may be clipped, every list must reach its last line, and the stack must pan to its last chip. Pinned by: Task 5 `panOffset`/`listFrame` tests, and the Task 11 and 12 QA at 1280×700 in en and es.
2. **Mode switches mid-pin.** The window drops under 700px tall or 64rem wide, or reduced motion toggles, at step 1. The page must fall back with no leftover transform, SplitText line, `data-state`, `data-active`, `--resume-head-h` or counted text, and the buttons must be in the right enabled state. Pinned by: the Task 10/11 dispose tests and the Task 12 `--probe=modes` snapshot.
3. **Entering mid-pin.** This covers a reload with restored scroll, a nav click from `#projects` back up, and back/forward. Playhead, panel, lists and dimension must match the scroll, and the panel area is never empty once the intro has hurried. Pinned by: the Task 10 hurry test and Task 12 `--probe=enter`.
4. **Crosshair against labels on narrow spans.** Atlas is 11 months wide and spans narrow as the build date advances; NestJS and React · Next touch on one row. A label is never under the crosshair, never clipped by its span, and never left dark-on-dark in dark mode. Pinned by: the Task 4 `dodgeLabel` tests and Task 10 `--probe=labels`.
5. **Reflow at 320px and tablet swipe at 900–1023px.** No element of `#resume` outside the swipe track crosses the viewport edge: the meta values wrap and the mini ruler labels stay inside. At tablet widths the last card (education) becomes current at the track end. Pinned by: Task 8 `--probe=overflow`, and the Task 9 `--card=3` run at 1000×800.

---

## File structure

| File | Responsibility |
|---|---|
| `src/sections/resume/resume-dates.ts` (+test) | Pure: `YYYY`/`YYYY-MM` parsing, month index, inclusive months, `YYYY·MM`, locale duration |
| `src/i18n/types.ts`, `content/en.ts`, `content/es.ts`, `content/profile.ts` | `ExperienceFact.start/end/short`, `EducationFact`, `Profile.education`, `EducationCopy.id/short`, `ResumeCopy.timeline` |
| `src/sections/resume/resume-timeline.ts` (+test, `timeline.fixture.ts`) | Pure: rows, axis x, span boxes, ruler ticks, year labels |
| `src/sections/resume/resume-steps.ts` (+test) | Pure: step weights, playhead frame, span state, dimension, crosshair, label dodge |
| `src/sections/resume/reading-list.ts` (+test) | Pure: duties→achievements split, list window frame, stack pan, figure runs |
| `src/sections/resume/resume-view.ts` (+test) | Pure, server-only: facts + copy → view model |
| `src/shared/motion/detached-context.ts` (+test), `pinned.css` | Shared: detached context (moved from Skills), `--pin-safe-right` |
| `src/sections/resume/*.astro` | `ResumeSection` (container); `ResumeDimension`, `ReadingList` (atoms/molecules); `ResumeHud`, `ResumeMiniRuler` (molecules); `ResumeChart`, `ResumeJobPanel`, `ResumeEducationPanel` (organisms) |
| `src/sections/resume/resume-lanes.ts`, `resume-swipe.ts`, `resume-chart.ts`, `resume-reader.ts`, `resume-panels.ts`, `resume-scene.ts`, `resume-motion.ts` | DOM controllers |
| Delete: `ExperienceRow.astro`, `EducationCell.astro`; rewrite `resume-motion.ts` | Replaced |

---

### Task 1: Dates and durations

**Files:**
- Create: `src/sections/resume/resume-dates.ts`, `src/sections/resume/resume-dates.test.ts`

**Interfaces:**
- Consumes: `fillTemplate` from `src/i18n/template.ts`. Type `DurationCopy` from `src/i18n/types.ts` (added in Task 2; until then declare it locally in this file and switch to the type import in Task 2).
- Produces:
```ts
export function parseMonth(value: string, edge: 'start' | 'end'): number;  // 'YYYY-MM', or 'YYYY' (start → January, end → December); RangeError otherwise
export function monthOf(date: Date): number;                                // local calendar month index
export function formatYearMonth(month: number): string;                     // 24322 → '2026·11'
export interface MonthRange { readonly start: number; readonly end: number } // inclusive month indices
export function monthRange(start: string, end: string | null, now: number): MonthRange; // end null → now; RangeError if end < start
export function inclusiveMonths(range: MonthRange): number;
// DurationCopy = { year: '{n} yr'; years: '{n} yrs'; month: '{n} mo'; months: '{n} mo' } (each holds {n})
export function formatDuration(months: number, labels: DurationCopy): string;
```

- [ ] **Step 0: Snapshot the dirty tree** (Task 12 diffs against it)

Run: `mkdir -p $QA && git -C $REPO status --short > $QA/git-status-before.txt`
Expected: the file is written and nothing is printed.

- [ ] **Step 1: Write the failing test** (`resume-dates.test.ts`)

```ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/resume/resume-dates.test.ts`
Expected: FAIL, because `./resume-dates` cannot be resolved.

- [ ] **Step 3: Implement `resume-dates.ts`**

- `parseMonth` matches `/^(\d{4})(?:-(\d{2}))?$/`, and the month must be in 1–12.
- `formatDuration`:
  - Start from `m = Math.max(0, Math.round(months))`, then take `y = ⌊m/12⌋` and `r = m % 12`.
  - The parts are `year`/`years` filled with `y` (when `y > 0`) and `month`/`months` filled with `r` (when `r > 0`), joined by a space.
  - With both parts empty, return `months` filled with 0.
  - Singular forms are used only for 1.
- Type-only imports, so client modules can import this file.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/resume/resume-dates.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: all green, and astro check reports 0 errors (existing warnings only).

---

### Task 2: Facts and copy

**Files:**
- Modify: `src/i18n/types.ts` (`ExperienceFact` ~137, `Profile` ~157, `EducationCopy` ~280, `ResumeCopy` ~288), `src/i18n/content/profile.ts` (experience ~113, new `education`), `src/i18n/content/en.ts` and `es.ts` (`resume` ~120–223), `src/sections/resume/resume-dates.ts` (import `DurationCopy`)
- Test: `src/i18n/sections.test.ts` (append two `describe`s; hoist the `leaves`/`holes` helpers out of the "skills plate copy" block to module scope)

**Interfaces:**
- Produces:
```ts
// ExperienceFact gains (current stays; a test ties it to end === null):
readonly start: string;           // 'YYYY-MM'
readonly end: string | null;      // null while current
readonly short: string;           // span label on the timeline; the full company name stays in the panel and the button's name
export interface EducationFact { readonly id: string; readonly start: string; readonly end: string } // 'YYYY' or 'YYYY-MM'
// Profile gains: readonly education: readonly EducationFact[];
// EducationCopy gains: readonly id: string; readonly short: string;   // short = span label
export interface DurationCopy { readonly year: string; readonly years: string; readonly month: string; readonly months: string }
export interface ResumeTimelineCopy {
  readonly scale: string; readonly scrollHint: string; readonly now: string;
  readonly lanes: { readonly time: string; readonly work: string; readonly education: string };
  readonly lanesLabel: string; readonly jumpTo: string;
  readonly meta: { readonly period: string; readonly location: string; readonly span: string; readonly entries: string };
  readonly stackLabel: string; readonly entries: string; readonly duration: DurationCopy;
}
// ResumeCopy gains: readonly timeline: ResumeTimelineCopy;
```

- [ ] **Step 1: Write the failing tests** (append to `sections.test.ts`)

```ts
describe('resume timeline copy', () => {
  const PLACEHOLDERS: Record<string, string[]> = {
    '.lanes.work': ['{count}'], '.lanes.education': ['{count}'], '.jumpTo': ['{name}'], '.entries': ['{count}'],
    '.duration.year': ['{n}'], '.duration.years': ['{n}'], '.duration.month': ['{n}'], '.duration.months': ['{n}'],
  };
  it('fills every label in every locale with the same keys', () => {
    const [first, ...rest] = LOCALES.map((locale) => leaves(getContent(locale).copy.resume.timeline));
    for (const list of rest) expect(list.map(([path]) => path)).toEqual(first.map(([path]) => path));
    for (const locale of LOCALES) for (const [path, text] of leaves(getContent(locale).copy.resume.timeline)) expect(text.trim(), `${locale}${path}`).not.toBe('');
  });
  it('keeps the agreed placeholders', () => {
    for (const locale of LOCALES) {
      const timeline = Object.fromEntries(leaves(getContent(locale).copy.resume.timeline));
      for (const [path, expected] of Object.entries(PLACEHOLDERS)) expect(holes(timeline[path]), `${locale}${path}`).toEqual(expected);
    }
  });
});

describe('resume facts', () => {
  const { profile } = getContent('en');
  it('dates every job; end is null exactly for the current one', () => {
    expect(profile.experience.map((f) => [f.id, f.start, f.end])).toEqual([
      ['home-power', '2025-05', null], ['mercadeo-virtual', '2021-03', '2025-02'], ['atlas-global', '2020-01', '2020-11'],
    ]);
    for (const fact of profile.experience) expect(fact.current, fact.id).toBe(fact.end === null);
  });
  it('pairs the education facts with the copy in both locales, newest end first', () => {
    for (const locale of LOCALES) expect(getContent(locale).copy.resume.education.map((e) => e.id)).toEqual(profile.education.map((f) => f.id));
    expect(profile.education.map((f) => [f.id, f.start, f.end])).toEqual([
      ['systems-engineering', '2017', '2025'], ['nestjs-microservices', '2021', '2021'], ['react-nextjs', '2020', '2020'],
    ]);
  });
  it('uses the agreed span labels', () => {
    expect(profile.experience.map((f) => f.short)).toEqual(['Home Power', 'Mercadeo Virtual', 'Atlas Global']);
    expect(getContent('en').copy.resume.education.map((e) => e.short)).toEqual(['Systems Engineering', 'NestJS', 'React · Next']);
    expect(getContent('es').copy.resume.education.map((e) => e.short)).toEqual(['Ing. de Sistemas', 'NestJS', 'React · Next']);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/i18n/sections.test.ts`
Expected: FAIL, because `resume.timeline` and `profile.education` are undefined.

- [ ] **Step 3: Add the types, facts and copy**

Facts (`profile.ts`):
- home-power: `start '2025-05', end null, short 'Home Power'`.
- mercadeo-virtual: `start '2021-03', end '2025-02', short 'Mercadeo Virtual'`.
- atlas-global: `start '2020-01', end '2020-11', short 'Atlas Global'`.
- Add `education: [{ id: 'systems-engineering', start: '2017', end: '2025' }, { id: 'nestjs-microservices', start: '2021', end: '2021' }, { id: 'react-nextjs', start: '2020', end: '2020' }]`.

Education copy, in both locales, in data order:
- `id`: `systems-engineering`, `nestjs-microservices`, `react-nextjs`.
- `short`: as in the test.

Copy, exact:

| key | en | es |
|---|---|---|
| scale | `Scale 1 : 1 month · newest → oldest` | `Escala 1 : 1 mes · reciente → antiguo` |
| scrollHint | `Scroll to move the playhead` | `Desplázate para mover el cabezal` |
| now | `Now` | `Hoy` |
| lanes.time / work / education | `Time` / `Work · {count}` / `Edu · {count}` | `Tiempo` / `Trabajo · {count}` / `Edu · {count}` |
| lanesLabel | `Timeline: go to a job or to education` | `Línea de tiempo: ir a un trabajo o a la educación` |
| jumpTo | `Go to {name}` | `Ir a {name}` |
| meta.period / location / span / entries | `Period` / `Location` / `Span` / `Entries` | `Periodo` / `Ubicación` / `Duración` / `Entradas` |
| stackLabel | `Stack` | `Stack` |
| entries | `{count} entries` | `{count} entradas` |
| duration.year / years / month / months | `{n} yr` / `{n} yrs` / `{n} mo` / `{n} mo` | `{n} año` / `{n} años` / `{n} mes` / `{n} meses` |

In `resume-dates.ts`, replace the local `DurationCopy` with `import type { DurationCopy } from '../../i18n/types'`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test src/i18n/sections.test.ts src/sections/resume/resume-dates.test.ts`. Expected: PASS. The existing "education copy" test still passes, because it maps only title, period and category.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 3: Timeline geometry

**Files:**
- Create: `src/sections/resume/resume-timeline.ts`, `src/sections/resume/resume-timeline.test.ts`, `src/sections/resume/timeline.fixture.ts`

**Interfaces:**
- Consumes: `MonthRange` (Task 1).
- Produces:
```ts
export const AXIS_FROM_YEAR = 2019;
export const YEAR_LABEL_MIN_MONTHS = 6;   // a year shows its label only with at least this many months on the axis
export interface TimelineSpan extends MonthRange {
  readonly months: number;   // inclusive, unclamped
  readonly row: number;      // lane row (education: 0 or 1)
  readonly left: number;     // 0–1 from NOW
  readonly width: number;    // 0–1
  readonly broken: boolean;  // starts before the axis (drawn with a break mark)
}
export interface ResumeTimeline { readonly now: number; readonly axisStart: number; readonly work: readonly TimelineSpan[]; readonly education: readonly TimelineSpan[] }
export function layoutRows(ranges: readonly MonthRange[]): number[];   // greedy: first row whose last span ended before this start
export function buildTimeline(input: { readonly now: number; readonly work: readonly MonthRange[]; readonly education: readonly MonthRange[] }): ResumeTimeline;
export function axisX(timeline: Pick<ResumeTimeline, 'now' | 'axisStart'>, boundary: number): number;  // clamped 0–1
export interface RulerTick { readonly x: number; readonly kind: 'now' | 'year' | 'quarter' | 'month' }
export function rulerTicks(timeline: ResumeTimeline): RulerTick[];       // one per boundary, NOW first
export interface YearLabel { readonly year: number; readonly x: number }
export function yearLabels(timeline: ResumeTimeline): YearLabel[];       // newest first
// timeline.fixture.ts (test support, used by Tasks 3, 4, 10, 11)
export const FIXTURE_NOW = 24322;
export const FIXTURE_RANGES: { work: MonthRange[]; education: MonthRange[] };
export function fixtureTimeline(): ResumeTimeline;
```

- [ ] **Step 1: Write the fixture and the failing test**

`timeline.fixture.ts`:
- `FIXTURE_RANGES.work = [{24304, 24322}, {24254, 24301}, {24240, 24250}]`
- `FIXTURE_RANGES.education = [{24204, 24311}, {24252, 24263}, {24240, 24251}]`
- `fixtureTimeline()` returns `buildTimeline({ now: FIXTURE_NOW, ...FIXTURE_RANGES })`.

`resume-timeline.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { axisX, buildTimeline, layoutRows, rulerTicks, yearLabels } from './resume-timeline';
import { FIXTURE_RANGES, fixtureTimeline } from './timeline.fixture';

const T = fixtureTimeline();
const box = (s: { left: number; width: number }) => [s.left * 95, s.width * 95].map((v) => +v.toFixed(6));

describe('layoutRows', () => {
  it('stacks overlapping ranges and reuses a free row', () => {
    expect(layoutRows(FIXTURE_RANGES.education)).toEqual([0, 1, 1]);
    expect(layoutRows(FIXTURE_RANGES.work)).toEqual([0, 0, 0]);
    expect(layoutRows([{ start: 0, end: 10 }, { start: 5, end: 15 }, { start: 12, end: 20 }])).toEqual([0, 1, 0]);
  });
});

describe('buildTimeline', () => {
  it('runs the axis from NOW back to January 2019', () => {
    expect([T.now, T.axisStart]).toEqual([24322, 24228]);
  });
  it('places the jobs newest-left, in months of a 95-month axis', () => {
    expect(T.work.map(box)).toEqual([[0, 19], [21, 48], [72, 11]]);
    expect(T.work.map((s) => s.months)).toEqual([19, 48, 11]);
  });
  it('places education by period, breaking the span that starts before the axis', () => {
    expect(T.education.map(box)).toEqual([[11, 84], [59, 12], [71, 12]]);
    expect(T.education.map((s) => [s.row, s.broken, s.months])).toEqual([[0, true, 108], [1, false, 12], [1, false, 12]]);
  });
  it('extends the axis to the year of an older job', () => {
    expect(buildTimeline({ now: 24322, work: [{ start: 24220, end: 24230 }], education: [] }).axisStart).toBe(2018 * 12);
  });
});

describe('axisX', () => {
  it('maps boundaries to 0–1 and clamps', () => {
    expect(axisX(T, 24323)).toBe(0);
    expect(axisX(T, 24228)).toBe(1);
    expect(axisX(T, 24000)).toBe(1);
    expect(axisX(T, 24312)).toBeCloseTo(11 / 95, 9);
  });
});

describe('rulerTicks', () => {
  const ticks = rulerTicks(T);
  it('marks every month, with quarters and years', () => {
    expect(ticks).toHaveLength(96);
    expect(ticks[0]).toEqual({ x: 0, kind: 'now' });
    expect(ticks.at(-1)).toEqual({ x: 1, kind: 'year' });
    const count = (kind: string) => ticks.filter((t) => t.kind === kind).length;
    expect([count('year'), count('quarter'), count('month')]).toEqual([8, 24, 63]);
    expect(ticks.find((t) => t.kind === 'year')!.x).toBeCloseTo(11 / 95, 9);
  });
});

describe('yearLabels', () => {
  it('centres each year on its visible months', () => {
    const labels = yearLabels(T);
    expect(labels.map((l) => l.year)).toEqual([2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019]);
    expect(labels[0].x).toBeCloseTo(5.5 / 95, 9);
    expect(labels.at(-1)!.x).toBeCloseTo(89 / 95, 9);
  });
  it('drops a year with fewer than six months on the axis', () => {
    const at = (now: number) => yearLabels(buildTimeline({ now, ...FIXTURE_RANGES })).map((l) => l.year)[0];
    expect(at(24312)).toBe(2025);
    expect(at(24317)).toBe(2026);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/resume/resume-timeline.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `resume-timeline.ts`**

- **`axisStart`:** `Math.min(AXIS_FROM_YEAR * 12, 12 * ⌊min(work starts) / 12⌋)`.
- **`axisX(t, b)`:** `clamp01((t.now + 1 − b) / (t.now + 1 − t.axisStart))`.
- **Span:**
  - `left = axisX(end + 1)` and `right = axisX(max(start, axisStart))`; `width = right − left`.
  - `broken = start < axisStart`, `months = end − start + 1`.
  - Rows come from `layoutRows`, computed per lane.
- **Ticks:**
  - Boundaries run from `now + 1` down to `axisStart`. The first one is `now`.
  - The kind is `year` when `b % 12 === 0`, `quarter` when `b % 3 === 0`, and `month` otherwise.
- **Year labels:**
  - A year's segment is `[max(Y·12, axisStart), min(Y·12 + 12, now + 1)]`.
  - Keep the year when its length is at least `YEAR_LABEL_MIN_MONTHS`, and place the label at `x = axisX(midpoint)`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/resume/resume-timeline.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 4: Playhead choreography

**Files:**
- Create: `src/sections/resume/resume-steps.ts`, `src/sections/resume/resume-steps.test.ts`

**Interfaces:**
- Consumes: `ResumeTimeline`, `axisX` (Task 3); `StepPosition` (`src/shared/motion/pinned/step-model.ts`); `fixtureTimeline` (test).
- Produces:
```ts
export const JOB_WEIGHT = { transit: 0.16, lead: 0.2, item: 0.08 } as const;   // prototype A: gap 0.16vh, lead 0.2vh, 0.08vh per list line
export const EDU_WEIGHT = { transit: 0.42, entry: 0.3, tail: 0.16 } as const;
export function resumeStepWeights(listSizes: readonly number[], educationCount: number): number[]; // jobs (duties + achievements each), then education; RangeError if either is empty
export interface PlayheadFrame {
  readonly date: number;       // boundary under the playhead (fractional)
  readonly lane: number;       // 0 work lane … 1 education lane
  readonly job: number;        // job being read; −1 in the education step
  readonly read: number;       // reading progress of that job, 0–1
  readonly education: number;  // lit education entry; −1 before the first
}
export function playheadFrame(position: StepPosition, timeline: ResumeTimeline, weights: readonly number[], ease?: (t: number) => number): PlayheadFrame;
export type SpanLane = 'work' | 'education';
export interface SpanView { readonly state: 'idle' | 'active' | 'done'; readonly fill: number }
export function spanView(lane: SpanLane, index: number, timeline: ResumeTimeline, frame: PlayheadFrame): SpanView;
export function activeDimension(frame: PlayheadFrame): { readonly lane: SpanLane; readonly index: number } | null;
export interface LaneCenters { readonly work: number; readonly education: readonly number[] }  // px centre of the work lane and of each education row
export interface Crosshair { readonly y: number; readonly lane: SpanLane; readonly row: number }  // y: offset from the work lane centre
export function crosshair(frame: PlayheadFrame, timeline: ResumeTimeline, centers: LaneCenters): Crosshair;
export const LABEL_GAP = { pad: 8, clear: 18 } as const;   // span padding; crosshair half-width (12.5) + 5.5
export interface LabelPlacement { readonly x: number; readonly onFill: boolean }   // x: label left inside its span, px
export function dodgeLabel(span: { readonly x0: number; readonly x1: number }, width: number, head: number | null, gap?: typeof LABEL_GAP): LabelPlacement;
```

- [ ] **Step 1: Write the failing test** (`resume-steps.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { activeDimension, crosshair, dodgeLabel, playheadFrame, resumeStepWeights, spanView, type PlayheadFrame } from './resume-steps';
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
    expect(at(3, 1)).toEqual({ date: 24228, lane: 1, job: -1, read: 1, education: 2 });
  });
  it('eases the return sweep with the given ease', () => {
    const eased = playheadFrame({ step: 3, localProgress: 0.21 / W[3] }, T, W, (t) => t * t);
    expect(eased.lane).toBeCloseTo(0.25, 9);
    expect(eased.date).toBeCloseTo(24258, 6);
  });
});

describe('spanView', () => {
  const reading = frame({ job: 1, date: 24278 });
  it('fills the active span behind the playhead and hatches the read ones', () => {
    expect(spanView('work', 1, T, reading)).toEqual({ state: 'active', fill: 0.5 });
    expect(spanView('work', 0, T, reading)).toEqual({ state: 'done', fill: 0 });
    expect(spanView('work', 2, T, reading)).toEqual({ state: 'idle', fill: 0 });
    expect(spanView('work', 0, T, frame({ job: -1, education: 0 })).state).toBe('done');
    expect(spanView('education', 1, T, reading).state).toBe('idle');
  });
  it('fills an education span only once the crosshair is on its lane', () => {
    expect(spanView('education', 0, T, frame({ job: -1, education: 0, lane: 0.5, date: 24276 }))).toEqual({ state: 'active', fill: 0 });
    expect(spanView('education', 0, T, frame({ job: -1, education: 0, lane: 1, date: 24288 })).fill).toBeCloseTo(24 / 84, 9);
    expect(spanView('education', 0, T, frame({ job: -1, education: 1, lane: 1 })).state).toBe('done');
    expect(spanView('education', 2, T, frame({ job: -1, education: 1, lane: 1 })).state).toBe('idle');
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
  const span = { x0: 100, x1: 400 };
  it('keeps the label at its padding when the playhead is away', () => {
    expect(dodgeLabel(span, 80, null)).toEqual({ x: 8, onFill: false });
    expect(dodgeLabel(span, 80, 50)).toEqual({ x: 8, onFill: false });
    expect(dodgeLabel(span, 80, 207)).toEqual({ x: 8, onFill: true });
  });
  it('rides just ahead of the playhead while it would cover the label, entering continuously', () => {
    expect(dodgeLabel(span, 80, 90)).toEqual({ x: 8, onFill: false });
    expect(dodgeLabel(span, 80, 150)).toEqual({ x: 68, onFill: false });
  });
  it('rides past the end of a span too narrow to hold it, never under the crosshair', () => {
    expect(dodgeLabel({ x0: 100, x1: 220 }, 80, 150)).toEqual({ x: 68, onFill: false });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/resume/resume-steps.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `resume-steps.ts`**

- **Weights:**
  - Job k weighs `transit + lead + item·n_k`.
  - Education weighs `transit + entry·m + tail`.
- **Job step `k`** (with `w = weights[k]`, `a = transit/w`, `b = (transit + lead)/w`, `t = localProgress`):
  - Date:
    - `from` is `now + 1` for k = 0, otherwise `work[k−1].start`.
    - For `t < a`, `date = lerp(from, end + 1, t/a)`.
    - Otherwise `date = lerp(end + 1, start, (t − a)/(1 − a))`.
  - `read = t ≤ b ? 0 : (t − b)/(1 − b)`.
  - `lane` is 0, `education` is −1 and `job` is k.
- **Education step** (with `a = transit/w`, `e = entry/w` and `m` entries):
  - Entry k sweeps from `from_k` to `to_k`:
    - `from_0 = edu[0].end + 1` and `from_k = to_{k−1}`.
    - `to_k = max(start_k, edu[k+1].end + 1)` for k < m − 1, and `start_{m−1}` for the last entry.
    - This order makes the sweep continuous. It needs entries sorted newest end first, which Task 2 asserts.
  - **Transit**, for `t < a`:
    - `u = t/a` and `s = ease(u)`.
    - `date = lerp(work[J−1].start, from_0, s)`, `lane = s`, and `education = u < 0.5 ? −1 : 0`.
  - **Entries:** `k = min(m − 1, ⌊(t − a)/e⌋)`, with `date` lerped from `from_k` to `to_k` at the local u.
  - **Tail:** from `to_{m−1}` to `axisStart`, with education `m − 1`.
  - In this step `job` is −1 and `read` is 1.
  - Clamp `date` to `[axisStart, now + 1]`.
- **`spanView`:**
  - Work: `active` when `job === i`, `done` when `job > i || job === −1`.
  - Education: `active` when `education === i`, `done` when `education > i`.
  - Fill:
    - Work: `clamp01((end + 1 − date)/(end + 1 − start))`.
    - Education: `(end + 1 − date)/(end + 1 − max(start, axisStart))`, and only when `lane === 1`.
- **`crosshair`:**
  - When `lane < 1`, `y = lane · (centers.education[0] − centers.work)`. Otherwise use the row of `education[max(0, education)]`.
  - The reported lane is `work` while `lane < 0.5`; after that it is the row of that entry.
- **`dodgeLabel`:**
  - The label's zone is `[x0 + pad − clear, x0 + pad + width + clear]`.
  - When the head is inside the zone, return `{ x: head − x0 + clear, onFill: false }`.
  - Otherwise return `{ x: pad, onFill: head !== null && head ≥ x0 + pad + width }`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/resume/resume-steps.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 5: Reading windows and figures

**Files:**
- Create: `src/sections/resume/reading-list.ts`, `src/sections/resume/reading-list.test.ts`

**Interfaces:**
- Produces:
```ts
export interface ListReading { readonly duties: number; readonly achievements: number }  // −1 unread · 0–1 reading · 2 all read
export function splitReading(read: number, duties: number, achievements: number): ListReading;   // duties first, then achievements
export const READ_LEAD = { max: 52, share: 0.14 } as const;   // the current line sits min(52, 14% of the window) below its top
export interface ListMetrics { readonly tops: readonly number[]; readonly track: number; readonly window: number }
export interface ListFrame { readonly current: number; readonly offset: number }   // current −1 none · 0…n−1 · n all read; offset px, 2 decimals
export function listFrame(u: number, metrics: ListMetrics): ListFrame;
export function panOffset(progress: number, content: number, window: number): number;   // the stack's masked window
export interface TextRun { readonly text: string; readonly figure: number | null }
export function splitFigures(text: string): TextRun[];   // '30%' runs carry figure 30
```

- [ ] **Step 1: Write the failing test** (`reading-list.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { listFrame, panOffset, splitFigures, splitReading } from './reading-list';

describe('splitReading', () => {
  // 6 + 2 lines: every read below is exact in binary, so no case straddles the duties→achievements edge by rounding.
  it.each([
    [0, { duties: 0, achievements: -1 }], [0.5, { duties: 4 / 6, achievements: -1 }],
    [0.75, { duties: 2, achievements: 0 }], [0.875, { duties: 2, achievements: 0.5 }], [1, { duties: 2, achievements: 1 }],
    [-0.1, { duties: -1, achievements: -1 }], [1.2, { duties: 2, achievements: 2 }],
  ])('read %d of 6 duties + 2 achievements', (read, expected) => {
    const got = splitReading(read, 6, 2);
    expect(got.duties).toBeCloseTo(expected.duties, 9); expect(got.achievements).toBeCloseTo(expected.achievements, 9);
  });
  it('copes with an empty list on either side', () => {
    expect(splitReading(0.5, 0, 3)).toEqual({ duties: 2, achievements: 0.5 });
    expect(splitReading(1, 8, 0)).toEqual({ duties: 2, achievements: 2 });
  });
});

describe('listFrame', () => {
  const m = { tops: [0, 60, 120, 180], track: 300, window: 200 };
  it('moves the current line to the reading lead, clamped to the track', () => {
    expect(listFrame(-1, m)).toEqual({ current: -1, offset: 0 });
    expect(listFrame(0, m)).toEqual({ current: 0, offset: 0 });
    expect(listFrame(0.5, m)).toEqual({ current: 2, offset: 62 });
    expect(listFrame(1, m)).toEqual({ current: 3, offset: 100 });
    expect(listFrame(2, m)).toEqual({ current: 4, offset: 100 });
  });
  it('never moves a list that fits its window, nor an empty one', () => {
    expect(listFrame(1, { tops: [0, 40], track: 90, window: 200 })).toEqual({ current: 1, offset: 0 });
    expect(listFrame(0.5, { tops: [], track: 0, window: 200 })).toEqual({ current: -1, offset: 0 });
  });
});

describe('panOffset', () => {
  it('pans overflow with progress, never past the end', () => {
    expect([panOffset(0.5, 500, 300), panOffset(1.4, 500, 300), panOffset(-1, 500, 300), panOffset(0.5, 200, 300)]).toEqual([100, 200, 0, 0]);
  });
});

describe('splitFigures', () => {
  it('isolates percentages', () => {
    expect(splitFigures('improving backend efficiency by 30%.')).toEqual([
      { text: 'improving backend efficiency by ', figure: null }, { text: '30%', figure: 30 }, { text: '.', figure: null },
    ]);
    expect(splitFigures('40% faster and 30% leaner')).toEqual([
      { text: '40%', figure: 40 }, { text: ' faster and ', figure: null }, { text: '30%', figure: 30 }, { text: ' leaner', figure: null },
    ]);
    expect(splitFigures('Developed internal tools.')).toEqual([{ text: 'Developed internal tools.', figure: null }]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/resume/reading-list.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `reading-list.ts`** (from prototype A's `ReadList` and `JobReader`)

- **`splitReading`:**
  - `x = read · (n1 + n2)`.
  - Below 0 → `{−1, −1}`; above 1 → `{2, 2}`.
  - While `x < n1` → `{x/n1, −1}`.
  - Otherwise `{2, n2 ? min(1, (x − n1)/n2) : 2}`.
- **`listFrame`:**
  - `R = min(52, 0.14·window)` and `max = max(0, track − window)`.
  - Below 0, current = −1 and c = 0. Above 1, current = n and c = n − 1. Otherwise current = `min(n − 1, ⌊u·n⌋)` and c = `clamp(u·n − 0.5, 0, n − 1)`.
  - `top` is lerped between `tops[⌊c⌋]` and `tops[min(n − 1, ⌊c⌋ + 1)]`.
  - `offset = round2(clamp(top − R, 0, max))`.
- **`splitFigures`:** split on `/(\d+)%/g` and drop empty runs.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/resume/reading-list.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 6: Resume view model

**Files:**
- Create: `src/sections/resume/resume-view.ts`, `src/sections/resume/resume-view.test.ts`

**Interfaces:**
- Consumes: `parseMonth`, `monthRange`, `inclusiveMonths`, `formatDuration` (Task 1); `buildTimeline`, `ResumeTimeline` (Task 3); `splitFigures`, `TextRun` (Task 5); `Profile`, `ResumeCopy`, `AccentKey`, `EducationCategory`, `TechChip` (types).
- Produces (server-only; it is imported by Astro components, never by client code):
```ts
export const EDUCATION_ACCENT: AccentKey = 'blue';
export interface JobView {
  readonly id: string; readonly number: number; readonly accent: AccentKey;
  readonly company: string; readonly short: string; readonly location: string;
  readonly position: string; readonly period: string; readonly description: string | null;
  readonly duties: readonly string[]; readonly achievements: readonly (readonly TextRun[])[];
  readonly tech: readonly TechChip[]; readonly current: boolean; readonly months: number; readonly duration: string;
}
export interface EducationView {
  readonly id: string; readonly number: number; readonly title: string; readonly short: string;
  readonly institution: string; readonly period: string; readonly description: string;
  readonly category: EducationCategory; readonly categoryLabel: string; readonly months: number; readonly duration: string;
}
export interface ResumeView {
  readonly now: number; readonly timeline: ResumeTimeline;          // timeline.work[i] ↔ jobs[i], timeline.education[k] ↔ education[k]
  readonly jobs: readonly JobView[]; readonly education: readonly EducationView[];
  readonly educationPeriod: string;                                 // '2017 - 2025': first start year - last end year
}
export function buildResumeView(profile: Pick<Profile, 'experience' | 'education'>, copy: ResumeCopy, now: number): ResumeView;
```

- [ ] **Step 1: Write the failing test** (`resume-view.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { getContent } from '../../i18n';
import { buildResumeView } from './resume-view';

const NOW = 24322;
const view = (locale: 'en' | 'es') => { const { profile, copy } = getContent(locale); return buildResumeView(profile, copy.resume, NOW); };

describe('buildResumeView', () => {
  it('joins each job with its copy, in profile order, with inclusive durations', () => {
    const { jobs } = view('en');
    expect(jobs.map((j) => [j.id, j.number, j.months, j.duration, j.current])).toEqual([
      ['home-power', 1, 19, '1 yr 7 mo', true], ['mercadeo-virtual', 2, 48, '4 yrs', false], ['atlas-global', 3, 11, '11 mo', false],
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
      ['systems-engineering', 'Systems Engineering', '9 yrs', 'Systems'], ['nestjs-microservices', 'NestJS', '1 yr', 'Diploma'], ['react-nextjs', 'React · Next', '1 yr', 'Diploma'],
    ]);
    expect(v.educationPeriod).toBe('2017 - 2025');
    expect(v.timeline.work[1].left).toBeCloseTo(21 / 95, 9);
    expect(v.timeline.education.map((s) => s.row)).toEqual([0, 1, 1]);
  });
  it('fails loudly on a fact or copy entry without its pair (content is never dropped)', () => {
    const { profile, copy } = getContent('en');
    expect(() => buildResumeView({ ...profile, education: profile.education.slice(1) }, copy.resume, NOW)).toThrow(/systems-engineering/);
    expect(() => buildResumeView({ ...profile, experience: profile.experience.slice(1) }, copy.resume, NOW)).toThrow(/home-power/);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/resume/resume-view.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `buildResumeView`**

- Join experience by `id` in both directions. Join education by `id`, with the copy order equal to the facts order. Throw `Error` naming the unpaired id.
- Ranges come from `monthRange(fact.start, fact.end, now)`, and durations from `formatDuration(months, copy.timeline.duration)`.
- `achievements` comes from `splitFigures` per item.
- Build the timeline once from the ranges.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/resume/resume-view.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 7: Shared pinned helpers

**Files:**
- Create: `src/shared/motion/detached-context.ts`, `src/shared/motion/detached-context.test.ts`
- Modify: `src/sections/skills/skills-scene.ts:22-36` (delete the local `detachedContext` and import the shared one), `src/shared/motion/pinned/pinned.css` (append `--pin-safe-right`)

**Interfaces:**
- Produces:
```ts
/** A gsap.context the context being recorded right now (if any) does not own: its owner reverts it once, in dispose. */
export function detachedContext(scope: Element): gsap.Context;
```
- Produces, in CSS: `--pin-safe-right`, the width the 60px scroll-rail strip takes from the frame's right edge. It is 0 where the frame has side margins, and it is set on every `[data-pin-track]` under `html[data-ruler='on']`.

- [ ] **Step 1: Write the failing test** (`detached-context.test.ts`, `// @vitest-environment happy-dom`)

```ts
it('is not reverted by the context that was recording when it was made', () => {
  const el = document.createElement('div');
  let inner!: gsap.Context;
  const outer = gsap.context(() => { inner = detachedContext(el); });
  inner.add(() => gsap.set(el, { opacity: 0.5 }));
  outer.revert();
  expect(el.style.opacity).toBe('0.5');
  inner.revert();
  expect(el.style.opacity).toBe('');
});
it('works outside any recording context', () => {
  const el = document.createElement('div');
  const ctx = detachedContext(el);
  ctx.add(() => gsap.set(el, { x: 10 }));
  ctx.revert();
  expect(el.style.transform).toBe('');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/shared/motion/detached-context.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Move `detachedContext` and add the CSS**

Move the function body from `skills-scene.ts` unchanged, keeping its comment, and import it there.

Append to `pinned.css`:
```css
@property --pin-safe-right { syntax: '<length>'; inherits: true; initial-value: 0px; }
/* 60px: the fixed scroll-rail strip (RAIL_LAYOUT.railW), as Skills' --skills-safe-right. */
html[data-ruler='on'] [data-pin-track] { --pin-safe-right: max(0px, calc(60px - max(0px, (100vw - var(--frame-max)) / 2))); }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test src/shared/motion/detached-context.test.ts src/sections/skills`. Expected: PASS, with every Skills test unchanged.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 8: Static markup and layouts (no-JS, reduced motion, swipe)

**Files:**
- Create: `src/sections/resume/ResumeHud.astro`, `ResumeChart.astro`, `ResumeDimension.astro`, `ResumeMiniRuler.astro`, `ResumeJobPanel.astro`, `ReadingList.astro`, `ResumeEducationPanel.astro`; `$QA/qa.mjs`
- Rewrite: `src/sections/resume/ResumeSection.astro`, `src/sections/resume/resume-motion.ts` (temporary no-op)
- Modify: `src/app/client.ts:53` (`initResumeMotion({ ready: preloader.revealed, lenis: smooth.lenis })`)
- Delete: `src/sections/resume/ExperienceRow.astro`, `src/sections/resume/EducationCell.astro`

**Interfaces:**
- Consumes: `buildResumeView`, `EDUCATION_ACCENT` and the view types (Task 6); `rulerTicks`, `yearLabels`, `axisX` (Task 3); `monthOf` (Task 1); `copy.resume.timeline` (Task 2); `fillTemplate`, `pad2`, `sectionIndex`; `Section`, `RichText`, `TechChip`, `SECTION_ACCENTS`.
- Produces the DOM contract the controllers rely on:

| Selector | Where / meaning |
|---|---|
| `div.resume[data-resume][data-pin-track]` > `div[data-pin-stage]` | track (after the heading block) and stage (first in-flow child; the track has no padding or border). Root data: `data-now` (build month index), `data-now-label` (`timeline.now`), `data-duration` (JSON `DurationCopy`) |
| `[data-resume-hud]` (aria-hidden) | top bar; `[data-hud-decode]` texts; `[data-resume-hint]` |
| `[data-resume-chart]` | chart; `[data-gutter]` (aria-hidden) with `[data-gutter-label]`; `[data-chart-axis]` (the width the playhead x is measured against) |
| `[data-ruler]` (aria-hidden) | `[data-now-label]`, `[data-ruler-base]`, `[data-ruler-tick][data-kind]`, `[data-year-label][data-year]` |
| `nav[data-resume-lanes][aria-label]` | `button[data-span][data-lane=work\|education][data-index][data-step][data-start][data-end][data-row][aria-label][disabled]` holding `[data-span-hatch]`, `[data-span-fill]`, `[data-span-label]` (aria-hidden), and `[data-span-break]` when broken. JS writes `data-state=active\|done` and `data-on-fill` on the label |
| `[data-dims]` (aria-hidden) | `[data-dim][data-lane][data-index]` holding `[data-dim-ext]`×2, `[data-dim-line]`, `[data-dim-arrow]`×2 and `[data-dim-label]` (duration text) |
| `[data-playhead]` (aria-hidden) | `[data-playhead-line]`, `[data-playhead-tag]` (text = now label), `[data-playhead-cross]` (svg) |
| `[data-resume-mini]` (aria-hidden) | mini ruler; `[data-mini-range="0..3"]` (jobs, then education); JS writes `data-current` |
| `ol[data-swipe-track][aria-label]` > `li[data-resume-panel="k"][data-pin-step="k"]#resume-<id>` | panels: jobs 0–2, education 3 (`#resume-education`); JS writes `data-active` |
| job panel | `[data-panel-head]`, `[data-panel-badge]`, `[data-panel-role]` (h3), `[data-panel-desc]`, `[data-panel-fade]` wrappers holding `[data-panel-decode]` texts, `dd[data-panel-months="<n>"]`; `section[data-list=duties\|achievements]` holding `b[data-list-current]`, `[data-list-window]` > `ol[data-list-track]` > `li[data-list-item]` > `[data-list-text]`; figures `[data-figure="<n>"]`; `[data-chip-window]` > `[data-chip-track]` > `.chip` |
| education panel | same head hooks; `ol` of `li[data-edu-card="k"]`; JS writes `data-state=current\|past` |

- [ ] **Step 0: Save the dirty Resume files before replacing them**

Run: `git -C $REPO diff -- src/sections/resume > $QA/pre-resume.patch`
Expected: the patch is written. It holds the uncommitted Resume deltas and is used only for recovery.

- [ ] **Step 1: Write `ResumeDimension.astro` and `ResumeChart.astro`**

All lengths are px. These are the prototype A values with the gutter widened from 104 to 112 for Spanish.

`ResumeChart` props: `{ view: ResumeView; timeline: ResumeTimelineCopy; workHeading; educationHeading }`.
- **Chart:** grid `112px | 1fr`, height 198, with a hairline bottom.
- **Gutter:** aria-hidden, with a right hairline. It holds three labels (mono 10px, `--faint`, `right: 14px`, `translateY(-50%)`, nowrap) at tops 34, 104 and 144:
  - `lanes.time`;
  - `lanes.work` filled with `pad2(jobs)`;
  - `lanes.education` filled with `pad2(entries)`.
- **Axis `[data-chart-axis]`:** `position: relative; margin: 0 calc(36px + var(--pin-safe-right)) 0 32px`.
- **Ruler:**
  - NOW label: top 4, `translateX(-50%)`, mono 10px `--ink`.
  - Base: left −32, right −36, top 26, 1px `--line-strong`, origin `0 50%`.
  - Ticks: at `left: x%`, top 26, 1px, origin `50% 0`. Heights by kind:
    - month: 4px `--line`;
    - quarter: 8px `--line-strong`;
    - year: 15px `--ink`;
    - now: 15px `--ink`, 2px wide.
  - Year labels: top 34, `translateX(-50%)`, mono 10px, tracking 0.12em, `--faint`. `.is-on` turns them `--ink-strong` 600, with a 0.3s colour transition.
- **Lane buttons** (`.resume-span accent-<accent>`, `style="left:…%;width:…%"`, `disabled`):
  - `aria-label` is `jumpTo` filled with the company or the education title. `data-step` is the job index, or 3 for every education span.
  - Box: 1px `--line-strong` border, `--bg-raised` background, `overflow: visible`.
  - Work spans: top 92, height 26, padding `0 8px`, label mono 10px with 0.12em tracking.
  - Education spans: height 14, padding `0 6px`, label 9px with 0.1em tracking; row 0 at top 130, row 1 at top 150.
  - Hatch: `repeating-linear-gradient(-45deg, var(--app) 0 1px, transparent 1px 6px)` at opacity 0.
  - Fill: `--app`, `scaleX(0)`, origin `0 50%`.
  - Label: `--muted`, nowrap, `--bg-raised` chip with `padding: 0 4px; margin-left: -4px`, position relative.
  - Broken spans: no right border, plus a 12×24 svg at right −2, top −5, path `M3 0 9 24M-1 0 5 24`, stroke `--line-strong`.
  - States:
    - `[data-state=active]`: border `--app`, label `--ink`; with `[data-on-fill]` the label turns `#000` on a transparent background.
    - `[data-state=done]`: border `--app`, hatch at 0.5, label `--ink`.
  - `:disabled` gets `cursor: default`. Hover (hover-capable, enabled only) sets the border to `--ink`. `:focus-visible` gets a 2px `--accent` outline at offset 2.
- **`ResumeDimension`:** props `{ lane; index; row; left; width; accent; label }`, aria-hidden, `color: var(--ink)`.
  - Work: top 56, height 34; extension lines 30px tall from the bottom; line and label at top 10; arrows at top 7.
  - Education row 0: top 146, height 46; extensions 42px from the top; line and label at 36; arrows at 33.
  - Education row 1: top 166, height 26; extensions 22px; line and label at 16; arrows at 13.
  - Extension lines are 1px `currentColor`, one at left 0 and one at 100% − 1px.
  - The line is 1px, inset 1px each side.
  - Arrows are 9×7 svgs with paths `M0 3.5 9 .6 9 6.4Z` (left) and `M9 3.5 0 .6 0 6.4Z` (right).
  - The label is centred with `translate(-50%,-50%)`: mono 10px, 0.12em tracking, `--app-ink` on a `--bg` background with `padding: 0 7px`, nowrap.
- **Playhead:** aria-hidden; `position: absolute; left: 0; top: 0; bottom: 6px; width: 0; z-index: 6; pointer-events: none`.
  - Line: left −0.5, top 20, bottom 0, 1px `--accent`, origin `50% 0`.
  - Tag: top 1, `translateX(-50%)`, `padding: 2px 7px`, `--accent-ink` background, `#fff` text, mono 10px, 0.12em tracking, tabular numerals, nowrap.
  - Cross: 25×25 svg at left −12.5, top 92.5: a circle at r 6 with `--bg` fill and a 1.25 `--accent` stroke, plus the path `M12.5 0v25M0 12.5h25` with a 1px `--accent` stroke.

- [ ] **Step 2: Write `ReadingList.astro`, `ResumeJobPanel.astro`, `ResumeEducationPanel.astro`, `ResumeHud.astro` and `ResumeMiniRuler.astro`**

**`ReadingList`.** Props: `{ kind: 'duties' | 'achievements'; label: string; items: readonly string[] | readonly (readonly TextRun[])[] }`.
- **Head:** `h4.hud-label` plus an aria-hidden count: `<span class="reading__current"><b data-list-current>00</b> / </span>{pad2(n)}`. It is 10px `--faint`, with `<b>` in `--ink` 600 and `padding-bottom: 10px`.
- **Track:** `ol[data-list-track]`, position relative, flex column, gap 14.
- **Duty item:** text at 14.5px, line-height 1.55, `--ink`. 24px left padding holds a 12px `--line-strong` dash at `top: 0.78em`.
- **Achievement item:** a grid `46px | 1fr`.
  - The numeral is aria-hidden: display 640, stretch 118%, 26px, line-height 1, tracking −0.02em, `--app`.
  - A figure renders as `<b class="reading__figure"><span aria-hidden="true" data-figure="30">30%</span><span class="sr-only">30%</span></b>`, weight 600, `--app-ink`, tabular numerals.

**`ResumeJobPanel`.** Props: `{ job: JobView; total: number; copy: { workHeading; tasksLabel; achievementsLabel; presentLabel; timeline } }`.
- Root: `li.resume-panel.accent-<accent>`, `scroll-margin-top: var(--stuck-top)`.
- **Head:** a grid `minmax(0,1fr) 330px` with a 48px gap, padding `20px 28px` and a hairline bottom.
  - **Kicker:** `span.num-badge.hud-label[data-panel-badge]` holding `pad2(n)`, then `[data-panel-fade] > span.hud-label[data-panel-decode]` with "`workHeading` · 0n / 0total" in `--faint`.
  - **Role:** `h3[data-panel-role]`: display 620, stretch 118%, `clamp(1.625rem, min(2.3vw, 4.4svh), 2.125rem)`, line-height 1.05, tracking −0.03em, `--ink-strong`, max-width 30ch, margin-top 14.
  - **Company:** `p.hud-label[data-panel-fade] > span[data-panel-decode]`: 12px `--app-ink`, margin-top 10.
  - **Description:** optional `p[data-panel-desc]` at 14.5px, line-height 1.55, `--muted`, max-width 74ch, margin-top 10.
  - **Meta:** `dl.hud-label[data-panel-fade]`, aligned to the end, with a top hairline at 10.5px.
    - Rows are a grid `76px | minmax(0,1fr)` with a 12px gap, `padding: 6px 0` and a bottom hairline. `dt` is `--faint`; `dd` is `--ink` and **wraps** (never nowrap).
    - The `dt` texts are `timeline.meta.period`, `.location` and `.span`. The Period (`entry.period`) and Location values are `[data-panel-decode]`. Span is `dd[data-panel-months]` holding the duration.
- **Columns:** a grid `minmax(0,1.32fr) minmax(0,1fr) minmax(0,0.8fr)`. Each column has padding `16px 28px 0` and a right hairline; the last adds `var(--pin-safe-right)` to its right padding.
  - Duties.
  - Achievements.
  - Stack: `h4.hud-label` with `stackLabel` and the `pad2` count (aria-hidden), then `[data-chip-window] > [data-chip-track]` (flex-wrap, gap 6). It starts with the `Present` status chip when `current`, followed by `TechChip`s.

**`ResumeEducationPanel`.** It uses the same head hooks:
- the badge reads `04`;
- the kicker reads "`educationHeading` · `entries`";
- `h3` is `educationHeading`;
- the meta holds `meta.period` → `educationPeriod` and `meta.entries` → `pad2(3)`;
- the root is `li.resume-panel.accent-${EDUCATION_ACCENT}#resume-education`.

Then an `ol` of 3 `li[data-edu-card]`, in three columns with hairlines and padding `24px 28px`:
- **Top row:** the aria-hidden `pad2` index, the category status chip and the period chip.
- **Title:** `h4`, display 620, stretch 118%, 22px, line-height 1.18.
- **Institution:** `hud-label`, 10.5px, `--app-ink`.
- **Description:** body 14.5px, `--muted`.
- **Big numeral:** aria-hidden `pad2`, display 640, stretch 118%, `clamp(3.5rem, min(9vw, 13svh), 8.5rem)`, line-height 0.8, `color: transparent; -webkit-text-stroke: 1px var(--app)`, `margin-top: auto`.
- **Top bar:** a 3px `--app` bar in `::before` at `scaleX(0)`, origin left.

**`ResumeHud`** (aria-hidden):
- Height `--resume-hud-h: clamp(36px, 5svh, 44px)`, a hairline bottom, padding `0 calc(24px + var(--pin-safe-right)) 0 24px`, flex with space-between.
- Left: `<b>{sectionIndex('resume')}</b> {workHeading} · {educationHeading}`, with `<b>` in `--accent-ink` 700.
- Centre: `scale`, in `--faint`.
- Right: a 6px `--accent` square plus `scrollHint`, in `--faint`.
- Each text is a `[data-hud-decode]` span.

**`ResumeMiniRuler`** (aria-hidden): 40px tall inside `padding: 10px 24px 12px`.
- A 1px `--line-strong` baseline at top 14.
- 6px `--ink` year ticks.
- `yearLabels` in mono 9px `--faint` at top 22, centred.
- Four `[data-mini-range]` bars at top 11, 4px tall, in each range's accent (`--app`) at opacity 0.35. The education range runs from the first span's left to the widest right.
- `[data-current]` raises the bar to opacity 1, scale 1 × 1.5 and adds an `--accent` 1px tick at its left edge.

- [ ] **Step 3: Rewrite `ResumeSection.astro` (container) and the layouts**

Build `view = buildResumeView(profile, resume, monthOf(new Date()))`. Structure, in DOM and reading order:

```
<Section id="resume" …aside={`${workHeading} · ${educationHeading}`}>
  div.section-pad.resume-intro: h2.heading-xl[data-reveal] RichText(accent SECTION_ACCENTS.resume) · p.lead[data-reveal] subtitle
  div.resume[data-resume][data-pin-track][data-now][data-now-label][data-duration]
    div.resume__stage[data-pin-stage]
      ResumeHud · ResumeChart · ResumeMiniRuler
      ol.resume-panels[data-swipe-track][aria-label={resume.title}] > ResumeJobPanel ×3, ResumeEducationPanel
```

The heading block stays in flow above the track, so `#resume` lands on the heading and the pin starts one heading-height lower. An in-stage heading would leave about two list lines visible at 1280×700. `--assert-nav` checks this landing (Task 10).

Layouts are scoped styles. Every pinned-only rule sits under `:global([data-pinned])`.
- **Swipe (`max-width: 63.999rem`):**
  - HUD and chart are `display: none`.
  - The mini ruler is `position: sticky; top: var(--stuck-top); z-index: 2` on a `--bg` background with a hairline bottom.
  - The track is `display: flex; align-items: flex-start; gap: 12px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scroll-padding-inline: 24px; scrollbar-width: none; padding: 24px 24px 56px`.
  - Cards are `flex: 0 0 min(88%, 26rem); scroll-snap-align: start`, with a hairline border on `--bg-raised`.
  - Inside a card, the head, columns and education grid are one column. Columns get `padding: 16px 0` with a bottom hairline instead of a right one.
  - Text wraps everywhere except chips.
- **Static (`min-width: 64rem`, `.resume:not([data-pinned])`):**
  - The mini ruler is hidden. HUD and playhead are hidden.
  - The chart is in flow. Every span looks `done` (border `--app`, hatch 0.5, label `--ink`), work dimensions are visible and education dimensions are hidden.
  - Panels are stacked blocks, each with a top hairline. Lists are fully expanded at full opacity.
  - `.reading__current` is hidden and the chip window does not clip.
- **No JS:** the same CSS. The span buttons stay `disabled`.
- **Pinned (`:global([data-pinned])`):**
  - The stage is `display: flex; flex-direction: column`, which beats the zero-specificity `flow-root`.
  - HUD and playhead show. The chart and HUD are `flex: none`. The mini ruler is hidden.
  - Panels:
    - The list is `position: relative; flex: 1; min-height: 0`.
    - Each panel is `position: absolute; inset: 0; display: flex; flex-direction: column; opacity: 0; pointer-events: none`, and `[data-active]` sets `opacity: 1; pointer-events: auto`.
    - The head is `flex: none; height: var(--resume-head-h, auto)`; the columns are `flex: 1; min-height: 0`.
  - Reading lists and the stack:
    - `[data-list-window]` and `[data-chip-window]` are `flex: 1; min-height: 0; overflow: hidden`.
    - List windows add `mask-image: linear-gradient(to bottom, transparent 0, #000 16px, #000 calc(100% - 64px), transparent 100%)`, and the track gets `padding: 20px 0 76px`.
    - List items sit at opacity 0.3, `[data-state=past]` at 0.56 and `[data-state=current]` at 1, with a 0.45s `--ease-out` transition. A current item's dash turns `--app` at `scale(1.5, 2)`.
    - Achievement numerals are outlined (`color: transparent; -webkit-text-stroke: 1px var(--app-ink)`) and fill `--app` once past or current.
    - `.reading__current` shows.
  - Other layers:
    - Dimensions start at `opacity: 0`, spans in the idle look.
    - Education cards sit at opacity 0.36, past at 0.62 and current at 1, where the top bar is `scaleX(1)` (0.7s) and the numeral fills `--app` (0.5s).
  - `[data-pin-active]` adds `will-change: transform` to `[data-list-track]`, `[data-chip-track]` and `[data-playhead]`.

Set `resume-motion.ts` to `export function initResumeMotion(_: ResumeMotionOptions): Dispose { return noop; }` with `ResumeMotionOptions { ready: Promise<void>; lenis: Lenis | null }`. Delete the two replaced components.

- [ ] **Step 4: Create the QA script `$QA/qa.mjs`**

Copy `$SCRATCH/qa/skills/qa.mjs` and keep its CDP harness: launch, pointer flags, emulation, console and exception capture, and the exit code.
- **Retarget:** use section `#resume` and root `[data-resume]`. Drop the Skills-only options; later tasks re-add them in Resume form.
- **Keep:** `<width> <height> <name> [--locale=es] [--reduced] [--nojs] [--dark] [--full]`.
- **Add `--probe=overflow`:**
  - List every element of `#resume` that is outside `[data-swipe-track]` (or is the track itself) and whose `getBoundingClientRect().right > innerWidth + 0.5`.
  - Print their selectors and exit 1 if any.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Run: `rg -n "ExperienceRow|EducationCell|data-experience|data-education\b|SubBar" src/sections/resume` as its own command.
Expected: no output (exit 1 means pass).

Run (dev server up), each separately:
- `node $QA/qa.mjs 1440 900 t8-nojs-1440 --nojs --full`
- `node $QA/qa.mjs 1440 900 t8-reduced-1440 --reduced --full`
- `node $QA/qa.mjs 390 844 t8-nojs-390 --nojs --full`
- `node $QA/qa.mjs 320 700 t8-320 --probe=overflow`
- `node $QA/qa.mjs 390 844 t8-swipe-390 --locale=es`

Expected: exit 0 for each. Read the PNGs:
- **Desktop static:** the chart matches shot-a1's composition: ruler, gutter, three hatched work spans with their dimension lines, two education rows with a broken Systems span. Below it, four stacked panels with every line readable.
- **Mobile:** the mini ruler on top and the first job card snapped, with its full content.
- **No-JS:** the same content, with buttons rendered disabled.

---

### Task 9: Swipe and static controllers

**Files:**
- Create: `src/sections/resume/resume-lanes.ts`, `resume-lanes.test.ts`, `resume-swipe.ts`, `resume-swipe.test.ts`
- Modify: `src/sections/resume/resume-motion.ts`, `$QA/qa.mjs`

**Interfaces:**
- Consumes: `bindSwipeTrack` (`src/shared/lib/swipe-track.ts`); the Task 8 DOM contract; `MQ`, `fontsReady`, `requestRefresh`.
- Produces:
```ts
// resume-lanes.ts
export function bindSpanJumps(root: HTMLElement, onJump: (step: number) => void): Dispose; // enables [data-resume-lanes] [data-span], click → onJump(Number(dataset.step)); dispose re-disables and unbinds
// resume-swipe.ts
export function initResumeSwipe(root: HTMLElement): Dispose;  // marks [data-mini-range=<current card>] data-current; track tabindex=0 while bound
// resume-motion.ts
export const RESUME_STEP_VH = 100;
export interface ResumeMotionOptions { readonly ready: Promise<void>; readonly lenis: Lenis | null }
export function initResumeMotion(options: ResumeMotionOptions): Dispose;
```

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment happy-dom`)

`resume-lanes.test.ts`:
```ts
it('enables the span buttons and jumps to their step; dispose disables them again', () => {
  document.body.innerHTML = `<div data-resume><nav data-resume-lanes>
    <button data-span data-step="1" disabled></button><button data-span data-step="3" disabled></button></nav></div>`;
  const root = document.querySelector<HTMLElement>('[data-resume]')!;
  const onJump = vi.fn();
  const dispose = bindSpanJumps(root, onJump);
  const [first, last] = root.querySelectorAll<HTMLButtonElement>('[data-span]');
  expect([first.disabled, last.disabled]).toEqual([false, false]);
  last.click();
  expect(onJump).toHaveBeenCalledWith(3);
  dispose();
  expect([first.disabled, last.disabled]).toEqual([true, true]);
  first.click();
  expect(onJump).toHaveBeenCalledTimes(1);
});
```

`resume-swipe.test.ts` uses the layout stubs of `skills-swipe.test.ts`: card rects 300px apart, plus the track's `scrollWidth` and `clientWidth`.
- `it('marks the first range current and makes the track keyboard reachable')`: range 0 has `data-current`, the others do not, and the track has `tabindex="0"`.
- `it('follows the snapped card')`: set `scrollLeft` to card 2's offset, dispatch `scroll`, and flush the rAF. Range 2 is current and range 0 is not.
- `it('ends on the education card at the end of a wide track')`: card offsets tie at the end, so range 3 is current.
- `it('leaves no data-current or tabindex after dispose')`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/sections/resume/resume-lanes.test.ts src/sections/resume/resume-swipe.test.ts`. Expected: FAIL, because the modules are missing.

- [ ] **Step 3: Implement the two modules and the non-pinned branches of `initResumeMotion`**

Root query: `document.querySelector<HTMLElement>('[data-resume]')`, or `noop`.

Use `gsap.matchMedia().add({ swipe: '(max-width: 63.999rem)', wide: '(min-width: 64rem)', pinned: MQ.pinned }, …)`:
- **swipe:** `initResumeSwipe(root)`.
- **wide && !pinned:** ``bindSpanJumps(root, (step) => { const panel = root.querySelector(`[data-resume-panel="${step}"]`); if (!panel) return; lenis ? lenis.scrollTo(panel) : panel.scrollIntoView({ block: 'start' }); })``.

Return `combine([() => mm.revert()])`; Task 10 adds the pinned mount. Also call `void fontsReady().then(requestRefresh)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: the same command as Step 2. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs`:
- `--click=<step>` clicks `[data-resume-lanes] [data-span][data-step="<step>"]`, waits 1.5s, and prints `panel.top − stuckTop`. `stuckTop` is the `offsetHeight` of a temporary `div` styled `height: var(--stuck-top)`.
- `--card=<n>` scrolls the track to card n's snap offset with `track.scrollTo`, waits 1s, and prints the current `[data-mini-range][data-current]` index.

Run:
- `node $QA/qa.mjs 1440 900 t9-static-jump --reduced --click=1`
- `node $QA/qa.mjs 390 844 t9-card3 --card=3`
- `node $QA/qa.mjs 1000 800 t9-tablet-end --card=3`

Expected: exit 0.
- `--click=1` prints a panel offset within ±2px.
- Both `--card=3` runs print range 3 current; at 1000 wide this is the end-of-track tie.

---

### Task 10: Pinned chart, intro and mount

**Files:**
- Create: `src/sections/resume/resume-chart.ts`, `resume-chart.test.ts`, `resume-scene.ts`, `resume-scene.test.ts`
- Modify: `src/sections/resume/resume-motion.ts` (mount the pin), `$QA/qa.mjs`

**Interfaces:**
- Consumes: `detachedContext` (Task 7); `buildTimeline`, `axisX` (Task 3); `playheadFrame`, `spanView`, `activeDimension`, `crosshair`, `dodgeLabel`, `LABEL_GAP`, `resumeStepWeights`, `PlayheadFrame`, `SpanLane` (Task 4); `formatYearMonth` (Task 1); `bindSpanJumps` (Task 9); `mountPinnedSection`, `PinnedControls`, `PinnedScene`; `replayDecode`, `settleDecode`; `EASE`, `ScrollTrigger`.
- Produces:
```ts
// resume-chart.ts
export function readTimeline(root: HTMLElement): ResumeTimeline;   // data-now + the [data-span] ranges, through buildTimeline
export interface ResumeChart {
  measure(): void;                                   // axis width, span boxes, label widths, lane centres
  render(frame: PlayheadFrame): void;                // playhead, tag, NOW label, year, crosshair, spans, labels
  showDimension(target: { readonly lane: SpanLane; readonly index: number } | null): void;
  readonly dispose: Dispose;                         // clears what render wrote directly; the scene reverts ctx
}
export function createResumeChart(root: HTMLElement, ctx: gsap.Context, timeline: ResumeTimeline): ResumeChart;
// resume-scene.ts
export interface ResumeSceneOptions { readonly ready: Promise<void>; readonly timeline: ResumeTimeline; readonly weights: readonly number[] }
export function createResumeScene(root: HTMLElement, controls: PinnedControls, options: ResumeSceneOptions): PinnedScene;
```

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment happy-dom`)

Markup: the Task 8 contract trimmed to what the scene touches, with spans built from `fixtureTimeline()`. Stubs: the axis `clientWidth` is 1106; span `offsetTop` is 92 (work), 130 or 150 (education rows); `offsetHeight` is 26 or 14; label `offsetWidth` is 80.

`resume-chart.test.ts`:
- `readTimeline` rebuilds the fixture: `expect(readTimeline(root)).toEqual(fixtureTimeline())`.
- `it('moves the playhead and names the month it is entering')`:
  - render `{ date: 24288.5, job: 1, … }`;
  - the playhead transform contains `` `${(axisX(T, 24288.5) * 1106).toFixed(2)}px` `` (assert the number, not happy-dom's serialisation of the zero terms), and the tag reads `2024·01`;
  - at date 24323 the tag reads `Now`.
- `it('fills the active span and hatches the read ones')`: at `{ job: 1, date: 24278 }`, work 1 has `data-state="active"` and fill `scaleX(0.5000)`, work 0 has `data-state="done"`, and work 2 has no `data-state`.
- `it('moves only the labels on the crosshair row out of its way')`:
  - At the frame where `hx = box(work 1).x0 + 20`, the work 1 label's transform is `` `translateX(${dodgeLabel(box, 80, hx).x - LABEL_GAP.pad}px)` ``.
  - Every education label has no transform.
- `it('shows one dimension at a time')`: after `showDimension({lane:'work',index:1})` and settling its tweens, dim work 1 has opacity 1. After `showDimension({lane:'education',index:0})` and settling, work 1 has opacity 0 and education 0 has opacity 1.
- `it('leaves no inline style, state or changed text after dispose and ctx.revert')`:
  - every `[data-span-fill]`, `[data-span-label]`, `[data-playhead]`, `[data-playhead-cross]`, `[data-now-label]` and `[data-dim]` has no `style` attribute;
  - no element carries `data-state` or `data-on-fill`, and no year label has `.is-on`;
  - the tag reads `Now`, and the dim labels hold their server text.

`resume-scene.test.ts` (pattern of `skills-scene.test.ts`):
- `it('writes the intro start states at mount')`: the base is at `scaleX(0)`, the ticks at `scaleY(0)`, the spans at `clip-path: inset(0% 100% 0% 0%)`, and HUD, gutter and year label texts are empty.
- `it('waits for ready, then plays the intro when the section enters; hurries it once the pin has started')`.
- `it('shows no dimension before the intro’s live cue, then the active one')`.
- `it('jumps to a span’s step on click')`: the Mercadeo button calls `scrollToStep(1)`, and an education button calls `scrollToStep(3)`.
- `it('disposes to the static markup')`: the buttons are disabled again, there is no `style` on any intro target, and the decode texts are back.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/sections/resume/resume-chart.test.ts src/sections/resume/resume-scene.test.ts`. Expected: FAIL, because the modules are missing.

- [ ] **Step 3: Implement `createResumeChart`**

**`measure()`:**
- `W = axis.clientWidth`.
- Each span's box is `{ x0: left·W, x1: (left + width)·W }`.
- Each label's width is its `offsetWidth`.
- `centers = { work: centre of the first work span, education: [row 0 centre, row 1 centre] }`, where a centre is `offsetTop + offsetHeight / 2`.
- Then re-render the last frame.

**`render(frame)`** writes only on change:
1. `hx = axisX(timeline, frame.date) · W`. The playhead gets `translate3d(hx.toFixed(2)px, 0, 0)`.
2. The tag reads the now label when `date ≥ now + 1 − 0.02`, otherwise `formatYearMonth(⌊date − 1e-6⌋)`.
3. The NOW ruler label's opacity is `round2(clamp01((hx − 46) / 26))`.
4. The year label `⌊⌊date − 1e-6⌋ / 12⌋` gets `.is-on`.
5. The crosshair calls `crossY(crosshair(frame, timeline, centers).y)`, where `crossY = gsap.quickTo(cross, 'y', { duration: 0.55, ease: EASE.out })` is created inside `ctx`.
6. Spans:
   - each fill gets `scaleX(spanView(…).fill.toFixed(4))`;
   - `data-state` is set to the state, or removed when idle.
7. Labels:
   - Labels on the crosshair's lane and row get `x = dodgeLabel(box, width, hx).x`, `transform: translateX(${x − pad}px)` and `data-on-fill`.
   - Every other label goes back to `x = pad`, with no transform and no `data-on-fill`.

**`showDimension(target)`** returns early when the target is unchanged. All tweens are added to `ctx`:
- **Previous dimension:** `opacity → 0` over 0.22s, ease `none`, `overwrite: true`.
- **New dimension**, one timeline:
  - at 0, `set opacity 1`;
  - extension lines `scaleY 0 → 1` over 0.45s, `EASE.out`, stagger 0.06, at 0;
  - line `scaleX 0 → 1` over 0.75s, `EASE.inOut`, at 0.12;
  - arrows `scale 0 → 1` and `opacity 0 → 1` over 0.35s, `EASE.out`, at 0.72;
  - `replayDecode(label, undefined, { duration: 0.6, delay: 0.3 })`.

**`dispose`:**
- Remove the inline styles and attributes that `render` wrote.
- `settleDecode` and rewrite the dim labels' server text, which is read at creation.
- Set the tag back to the now label.

- [ ] **Step 4: Implement `createResumeScene` (chart part) and mount it**

**State.** `ctx = detachedContext(root)`, `chart = createResumeChart(root, ctx, timeline)`, `jumps = bindSpanJumps(root, (step) => controls.scrollToStep(step))`, and `live = false`.

**Intro.** Start states are written inside `ctx` at mount:
- base `scaleX 0`; ticks `scaleY 0`;
- spans `clipPath inset(0% 100% 0% 0%)`;
- playhead line `scaleY 0`; cross `scale 0, rotation −90` (origin 50% 50%); tag `clipPath inset(0% 100% 0% 0%)`;
- HUD, gutter and year label texts emptied. Record the texts first; `dispose` restores them.

Build a paused timeline:
- 0s: base to 1 over 1.1s, `EASE.inOut`.
- 0.2s: ticks to 1 over 0.5s, `EASE.out`, stagger 0.005.
- 0.25 + i·0.04s: replay each HUD, gutter and year text with duration `0.45 + min(0.5, length·0.014)`.
- 0.45s: spans to `inset(0%)` over 0.9s, `EASE.inOut`, stagger 0.08.
- 0.6s: playhead line to 1 over 0.8s, `EASE.inOut`.
- 0.8s: cross to `scale 1, rotation 0` over 0.9s, `EASE.out`.
- 0.85s: call `live = true` and redraw the last frame.
- 0.9s: tag to `inset(0%)` over 0.5s, `EASE.inOut`.

After `ready`, add `ScrollTrigger.create({ trigger: root, start: 'top 85%', once: true, onEnter: () => intro.play() })` to `ctx`.

**`render(progress, position)`:**
- `frame = playheadFrame(position, timeline, weights, EASE.inOut)`, then `chart.render(frame)`.
- If the intro is armed, not yet hurried, `progress > 0` and `intro.progress() < 1`, run `intro.timeScale(2.2).play()`.
- When `live`, call `chart.showDimension(activeDimension(frame))`.

**`measure`:** `chart.measure()`.

**`dispose`:**
- In this order: `alive = false`, `jumps()`, `chart.dispose()`, `ctx.revert()`, `intro.kill()`.
- Then `gsap.set(intro targets and dims, { clearProps: 'transform,clipPath,opacity' })` and restore the recorded texts.

**Mount**, in `initResumeMotion`, beside the Task 9 matchMedia and not inside it:
- `timeline = readTimeline(root)`.
- `weights = resumeStepWeights(<[data-list-item] per job panel>, <[data-edu-card] count>)`.
- `mountPinnedSection({ track: root, stage: root.querySelector(':scope > [data-pin-stage]'), weights, lenis, stepVh: RESUME_STEP_VH, scene: (controls) => createResumeScene(root, controls, { ready, timeline, weights }) })`.

Add a doc comment on `RESUME_STEP_VH`: the weights total 5.44, so the pin is about 544vh, close to the approved prototype's 532vh. Tune it by feel between 450 and 600vh.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test src/sections/resume`. Expected: PASS.

- [ ] **Step 6: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs`:
- **`--step=<n,…>`:** steps 0–3 click the step's span. `end` scrolls to the pin end: the track's document top minus stuckTop, plus `track.offsetHeight − stage.offsetHeight`. Each value waits 2.2s, then prints the tag text, the `[data-state=active]` span and the `[data-active]` panel. Name the shots `<name>-s<n>.png`.
- **`--at=<p,…>`:** scroll to pin progress p, wait 1.5s, and save `<name>-at<p>.png`.
- **`--assert-nav`:**
  - At steps 0, 2 and 3, `.site-nav a[aria-current="location"]` has the hash `#resume`.
  - Clicking the nav's Resume link lands the heading block at stuckTop ±2, and the track's top is less than one viewport below it.
- **`--probe=labels`:**
  - Wheel from the pin start to its end (`deltaY 120` every 16ms).
  - On every rAF, fail if the `[data-playhead-cross]` rect intersects any `[data-span-label]` rect by more than 0.5px.
  - Print the number of frames checked.

Run at 1440×900:
- `node $QA/qa.mjs 1440 900 t10 --step=0,1,2,3`
- `node $QA/qa.mjs 1440 900 t10-labels --probe=labels`
- `node $QA/qa.mjs 1440 900 t10-nav --assert-nav`

Expected: exit 0 with no console errors. The chart in `t10-s1` matches shot-a1:
- the Home Power span is hatched;
- Mercadeo is filling, with its "4 YRS" dimension above it;
- the blue tag reads `YYYY·MM`.

The panel area is still empty here; Task 11 fills it.

---

### Task 11: Pinned panels and reading

**Files:**
- Create: `src/sections/resume/resume-reader.ts`, `resume-reader.test.ts`, `resume-panels.ts`, `resume-panels.test.ts`
- Modify: `src/sections/resume/resume-scene.ts`

**Interfaces:**
- Consumes: `splitReading`, `listFrame`, `panOffset` (Task 5); `formatDuration` (Task 1); `countTo`, `formatPadded` (`src/shared/motion/count-to.ts`); `replayDecode`, `settleDecode`; `SplitText`, `EASE`; `PlayheadFrame` (Task 4); `DurationCopy` (type).
- Produces:
```ts
// resume-reader.ts
export interface JobReader { measure(): void; set(read: number): void; readonly dispose: Dispose }
export function createJobReader(panel: HTMLElement, ctx: gsap.Context): JobReader;
// resume-panels.ts
export interface ResumePanels {
  measure(): void;                    // fixed job-head height (--resume-head-h on the panels list), then every reader
  show(step: number): void;           // swap choreography; −1 hides all
  read(frame: PlayheadFrame): void;   // the job's lists, or the education cards' states
  readonly dispose: Dispose;
}
export function createResumePanels(root: HTMLElement, ctx: gsap.Context, labels: DurationCopy): ResumePanels;
```

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment happy-dom`)

`resume-reader.test.ts` uses a panel with 3 duties and 2 achievements; the second achievement holds `[data-figure="30"]`. Stubs: item `offsetTop` `[0, 60, 120]`, track `offsetHeight` 300, window `clientHeight` 200; chips track 260 inside a 200px window.
- `it('marks the current duty and counts it')`: after `set(0)`, duty 0 has `data-state="current"` and the duties counter reads `01`.
- `it('moves the duties track through its window')`:
  - After `set(0.5)`, duty 2 is current, duties 0 and 1 are past, and the track's transform contains `` `${-listFrame(splitReading(0.5, 3, 2).duties, metrics).offset}px` ``.
  - The chips track's transform contains `-30px` (`panOffset(0.5, 260, 200)`).
- `it('reads the achievements after the duties and counts a figure when its line becomes current')`: after `set(0)` then `set(1)`, every duty is past, achievement 1 is current and the counter reads `02`. The figure reads `0%` at once and `30%` once its count settles.
- `it('leaves no transform, state, counter or figure change after dispose and ctx.revert')`.

`resume-panels.test.ts` uses two job panels and the education panel, with head `offsetHeight` stubs of 180 and 200.
- `it('fixes every job head to the tallest one')`: after `measure()`, the list's `--resume-head-h` is `200px`.
- `it('shows one panel at a time')`: after `show(0)` and settling, panel 0 has `data-active` and opacity 1. After `show(1)` and settling, panel 1 has `data-active` and panel 0 does not.
- `it('counts the span up as a locale duration')`: settling `show(1)` leaves `[data-panel-months]` reading `formatDuration(48, EN)`.
- `it('lights the education cards in turn')`: `read({ job: -1, education: 1, … })` makes card 1 `current` and card 0 `past`.
- `it('restores the markup on dispose')`:
  - no `data-active` or `data-state`, and no `style` on the panels or their parts;
  - `--resume-head-h` is removed;
  - roles and descriptions contain no SplitText line wrappers and equal their original HTML;
  - decode texts and months are back.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/sections/resume/resume-reader.test.ts src/sections/resume/resume-panels.test.ts`. Expected: FAIL, because the modules are missing.

- [ ] **Step 3: Implement `createJobReader`**

**`measure`:**
- For each list: `tops` from item `offsetTop`, `track` from `offsetHeight`, `window` from `clientHeight`.
- For the stack: the chips content and window heights.

**`set(read)`:**
1. `{ duties, achievements } = splitReading(read, n1, n2)`.
2. For each list, `listFrame(u, metrics)` gives:
   - the track's `translate3d(0, −offset px, 0)`;
   - `data-state` on items: `current`, `past` (index below current), or none;
   - the counter text `formatPadded(2)(clamp(current + 1, 0, n))`.
3. When an achievement becomes the new current line (not on the first set), count each of its figures inside `ctx`: ``countTo(figure, value, { duration: 1, format: (v) => `${Math.round(v)}%` })``.
4. The chips track gets `translate3d(0, −panOffset(read, content, window) px, 0)`.

**`dispose`:** clear the transforms and states, write the counters back to `00`, and the figures to `${value}%`.

- [ ] **Step 4: Implement `createResumePanels`**

**At creation:**
- Split every `[data-panel-role]` and `[data-panel-desc]` with `SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'tm-line', aria: 'none', autoSplit: true })`. Read `split.lines` at each swap, because `autoSplit` replaces them.
- Create one reader per job panel.
- Record the decode and months texts.

**`measure`:**
- Remove `--resume-head-h`, then set it to the max of the job heads' `offsetHeight`.
- Then measure every reader.

**`show(step)`**, all inside `ctx`, from prototype A's `revealBody`/`hideBody`:
- **Setup:**
  - `dir = prev < 0 || step > prev ? 1 : −1`.
  - Kill the running swap timeline.
  - Every panel other than `prev` and `step` loses `data-active` and its inline opacity.
- **Exit `prev`**, at 0:
  - role lines: `yPercent −115·dir`, 0.42s, `EASE.in`, stagger 0.03;
  - description lines: the same with 0.38s, stagger 0.02, at 0.02;
  - badge: `clipPath inset(0% 0% 0% 100%)`, 0.32s, `EASE.in`;
  - `[data-panel-fade]`: `opacity 0`, 0.2s, ease `none`;
  - `[data-list-text]`: `y −20·dir, opacity 0`, 0.34s, `EASE.in`, stagger 0.01;
  - chips: `opacity 0`, 0.2s, stagger 0.004;
  - education cards: `clipPath inset(0% 0% 100% 0%)`, 0.45s, `EASE.in`, stagger 0.04.
  - Ending a chapter (to or from education): the panel fades `opacity 0` over 0.3s from 0.12. At its end, call `removeAttribute('data-active')` first, then `clearProps: 'opacity'`.
  - Otherwise do the same call-then-clear at 0.5.
- **Enter `step`**, at `inAt = prev ≥ 0 ? 0.16 : 0`:
  - set `data-active`; a chapter change fades the panel from 0 to 1 over 0.35s;
  - badge: `inset(0% 100% 0% 0%) → inset(0%)`, 0.55s, `EASE.inOut`, at +0.02;
  - role lines: `yPercent 115·dir → 0`, 1.0s, `EASE.out`, stagger 0.09;
  - description lines: the same with 0.95s, stagger 0.07, at +0.12;
  - fades: `0 → 1`, 0.45s, ease `none`, stagger 0.06, at +0.04;
  - decodes: `replayDecode(el, undefined, { duration: 0.45 + min(0.5, len·0.014), delay: inAt + 0.08 + i·0.05 })`;
  - `[data-list-text]`: `y 30·dir → 0, opacity 0 → 1`, 0.85s, `EASE.out`, stagger 0.035, at +0.14;
  - chips stamp in: `opacity 0 → 1, scale 1.5 → 1`, 0.38s, `EASE.out`, stagger 0.022, at +0.26;
  - months: `countTo(dd, months, { duration: 1.1, delay: inAt + 0.3, format: (v) => formatDuration(v, labels) })`;
  - education cards: `inset(100% 0% 0% 0%) → inset(0%)`, 1.0s, `EASE.inOut`, stagger 0.1, at +0.12.

**`read(frame)`:**
- When `frame.job ≥ 0`, call `readers[frame.job].set(frame.read)`.
- Education cards get `data-state` `current` (`k === frame.education`), `past` (`k < frame.education`) or none.

**`dispose`:**
- Kill the swap and revert every split.
- `settleDecode` each decode target and write back the recorded texts.
- Dispose the readers.
- `clearProps: 'transform,opacity,clipPath'` on every part.
- Remove `data-active`, `data-state` and `--resume-head-h`.

- [ ] **Step 5: Wire the panels into the scene**

- Read the labels: `labels = JSON.parse(root.dataset.duration)` as `DurationCopy`, then `panels = createResumePanels(root, ctx, labels)`.
- **`measure`:** `chart.measure()` then `panels.measure()`.
- **`render`**, when `live`:
  - if `position.step !== shown`, call `panels.show(position.step)` and remember it;
  - then `panels.read(frame)`.
- **`dispose`:** `panels.dispose()` before `ctx.revert()`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm test src/sections/resume`. Expected: PASS.

- [ ] **Step 7: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Run:
- `node $QA/qa.mjs 1440 900 t11 --step=0,1,2,3`
- `node $QA/qa.mjs 1440 900 t11-mid --at=0.35,0.47,0.9`
- `node $QA/qa.mjs 1280 700 t11-700 --at=0.1,0.3,0.45,0.6,0.75,0.95`
- `node $QA/qa.mjs 1280 700 t11-700-es --locale=es --at=0.1,0.3,0.45,0.6,0.75,0.95`

Expected: exit 0. Compare:
- **Mercadeo mid-read with shot-a1:** "05 / 09", one bright current line with an accent dash, past lines dimmer, outlined achievement numerals, and 22 chips.
- **The swap with shot-a2**, as composition only (the decode is mid-flight).
- **The education sweep with shot-a3:** the NestJS card current with a filled `02`, `01` past, and `03` dim.
- **At 1280×700, en and es:**
  - the head height is the same for all three jobs;
  - Mercadeo's description is whole, and the meta table wraps without clipping;
  - the lists reach their last line by the step's end;
  - the stack has panned to its last chip.

---

### Task 12: Full QA pass

**Files:**
- Modify: `$QA/qa.mjs` (probes). There are no source changes unless a check fails. A failure is fixed in the task that owns the code, and that task's verification is re-run.

**Interfaces:**
- Consumes: everything above. If the Skills `qa.mjs` has gained `enter`, `a11y` or `deeplink` probes by now, port them; otherwise implement them as below.

- [ ] **Step 1: Add the probes to `qa.mjs`**

**`--probe=modes`:**
1. Load at 1440×650, which is static with JS on. Snapshot every element under `[data-resume]` as `tag|class|style|data-state|data-active|data-on-fill|data-current|disabled`, plus the text of every leaf element. Before every snapshot, await `Promise.all(document.getAnimations().map((a) => a.finished))`: headless Chrome can leave CSS transitions running at `currentTime 0` past two rAFs.
2. Reload at 1440×900, run `--step=1`, wait 2s, then switch to 1440×650 and wait 1s.
3. Assert that the snapshot equals step 1's (same element count and order), and that there is no `[data-pinned]`, `--pin-length` or `--resume-head-h`.
4. Switch back to 1440×900 and wait 1.5s. Assert `[data-pinned]` is back and exactly one panel, number 1, is `[data-active]`.
5. Repeat steps 2–4 by toggling `prefers-reduced-motion: reduce` instead of the size.

**`--probe=jump`:** port it from Skills, with the Resume stage.
- Fail when any frame has `|ΔstageTop| > |ΔscrollY| + 1`.
- Print the frame-time p95 and max.

**`--probe=enter`:**
1. Load `/#projects`, wait, and wheel up until pin progress is about 0.3.
2. Assert:
   - exactly one `[data-resume-panel][data-active]`, with computed opacity 1;
   - `[data-playhead]` has a transform;
   - one `[data-dim]` has computed opacity 1;
   - the active job has one `[data-list-item][data-state=current]`.
3. Call `Page.reload`, wait, and assert the same.

**`--probe=a11y`** uses `Accessibility.getFullAXTree`:
- 6 enabled buttons are named `Go to Home Power Colombia`, …, `Go to Diploma in React.js and Next.js`.
- The headings include the 3 roles, `Education` and the 3 education titles.
- Every `[data-list-item]` (36 in all) and `[data-edu-card]` is in the tree. Neither they nor their ancestors are ignored, `aria-hidden`, `visibility: hidden` or `display: none`.
- The Mercadeo achievement's name contains `30%` exactly once.
- No node is `aria-live`.
- Tab focus reaches the span with `data-step="1"`. `Enter` then makes panel 1 `[data-active]` within 2.5s.

**`--probe=deeplink`:** Resume now adds about 5.4 viewports above Projects.
1. Load `/#project-<first slug>`, taking the slug from `[data-project-open]`.
2. Assert `html.sheet-open` within 5s.
3. After closing the sheet, assert `#projects` is in view.

- [ ] **Step 2: Run the matrix**

| Run | Expected |
|---|---|
| 1440×900 en: `--step=0,1,2,3`, `--probe=jump`, `--probe=labels`, `--probe=a11y`, `--assert-nav` | matches the prototype shots; no jump; labels clear; a11y ok; nav ok |
| 1280×800 en: `--step=1,3` | HUD hint, chart end and stack column clear of the 60px rail strip |
| 1280×700 en and es: `--at=0.1,0.3,0.45,0.6,0.75,0.95` | Review Focus 1: nothing clipped, every list completes |
| 1440×900 es: `--step=0,3`, `--assert-nav` | Spanish HUD, "1 año 7 meses", "Hoy"; the curtain and anchors work |
| 1440×900 en and es: `--probe=deeplink` | the project sheet opens from the hash |
| 1440×900 `--dark`: `--step=1,3`; 390×844 `--dark` | labels on fill read black, done labels sit on chips, dimension labels legible |
| 1440×900: `--probe=modes`, `--probe=enter` | Review Focus 2 and 3 |
| 1440×900 `--reduced --full`, `--nojs --full`; 390×844 en and es `--nojs --full` | static and swipe complete |
| 320×700 `--probe=overflow` en and es; 1000×800 `--card=3`; 390×844 `--card=3` | Review Focus 5 |

Expected: every run exits 0 with no console errors or exceptions. The jump-probe frame-time p95 is at most 20ms in headless Chrome; report the numbers.

- [ ] **Step 3: Verify the build gates and the dirty tree**

Run: `pnpm test && pnpm check`. Expected: green.

Run: `git -C $REPO status --short > $QA/git-status-after.txt && diff $QA/git-status-before.txt $QA/git-status-after.txt`

Expected, and only these differences:
- the resume, shared, i18n, `client.ts`, `pinned.css` and `skills-scene.ts` paths listed in this plan;
- the two deletions (`ExperienceRow.astro`, `EducationCell.astro`).

No pre-existing entry may disappear. `src/shared/ui/SubBar.astro` is now unused: leave it, and report it to the owner.
