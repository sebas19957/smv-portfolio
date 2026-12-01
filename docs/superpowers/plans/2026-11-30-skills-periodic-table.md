# Skills Periodic Table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 57-cell Skills grid with a periodic-table plate. On desktop it pins, and a scroll-driven camera visits each of the 7 categories while a side panel reads the active one. On mobile it becomes CSS swipe cards. Without JS or with reduced motion it is a static stacked layout. The work also builds the shared pinned-section infrastructure that Resume and Projects will reuse.

**Architecture:** Server-rendered Astro markup is complete on its own: CSS gives static desktop, swipe (<64rem) and no-JS modes. Pure, unit-tested TypeScript modules own the data model, sheet layout, camera math and step model. Thin DOM controllers using the Dispose pattern and `gsap.matchMedia()` add the pinned mode. In that mode the track gets `data-pinned` and a CSS height, the stage is `position: sticky`, and ScrollTrigger only reads scrubbed progress. Jumps go through Lenis `scrollTo`.

**Tech Stack:** Astro 7, TypeScript 6, GSAP 3.15 (ScrollTrigger, ScrambleText, CustomEase), Lenis 1.3 (on `gsap.ticker`), Vitest 5 (+ happy-dom per file), headless Chrome over CDP for QA.

**Spec:** `docs/superpowers/specs/2026-11-30-pinned-sections-redesign-design.md`. The sections that apply are "Shared architecture", "Skills: periodic table with a camera", "Resolved after builder review" items 1, 2, 3 and 5, and "Testing". The visual reference is prototype A in `.superpowers/brainstorm/188119-1796051069/content/skills.html` (throwaway: every value it needs is copied into this plan). Its screenshots are `$SCRATCH/proto/skills/shot-a_0.png` (overview), `shot-a_1.png` (Frontend stop), `shot-a_2_45.png` (mid-flight) and `shot-a_8.png` (final + legend).

Paths used below:
- `$REPO` = `/home/smosquera/Documentos/personal-projects/smv-portfolio-2`
- `$SCRATCH` = `/tmp/claude-1028801625/-home-smosquera-Documentos-personal-projects-smv-portfolio-2/62471972-d87f-4359-b5de-2000bf0e8a96/scratchpad`
- `$QA` = `$SCRATCH/qa/skills` (screenshots and the QA script)

## Global Constraints

- **Content:** do not summarize, shorten or drop any content. All 57 skills keep their full name and level, and the editor's note keeps its text (`skills.note`). New text is limited to HUD/UI labels.
- **Copy files:** every new label goes into `src/i18n/types.ts`, `en.ts` and `es.ts`. Code, comments, identifiers and English UI copy are in English. Spanish appears only in `es.ts`.
- **Visual language:** paper and ink, 1px hairlines, `.tick` crosshairs, mono HUD labels (`.hud-label`) that decode, numbers that count, one accent per item, no radius, no shadows. There are two carried-over exceptions: the meter needle glow from today's `SkillCell`, and the prototype's round registration marks.
- **Mode gates:**
  - Pinned only when `MQ.desktop` matches and the viewport is at least 1024×700, i.e. `MQ.pinned` = `MQ.desktop and (min-height: 43.75rem)`.
  - Desktop without the pin is static.
  - Under 64rem it is swipe, through CSS scroll-snap alone, with or without JS.
- **Pin mechanism:**
  - CSS `position: sticky`. Never use the ScrollTrigger `pin`, never snap, never change Lenis settings (`lerp: 0.12`).
  - ScrollTrigger only reads progress.
  - Jumps call Lenis `scrollTo` to a step's start. They never set timeline progress.
- **Performance:**
  - Animate only `transform`, `opacity` and `clip-path`.
  - `will-change` is set only while the section is active, and on the camera only while it flies.
  - Wait for `preloader.revealed` before motion, and `requestRefresh()` after fonts settle.
- **Lifecycle:** every controller returns a `Dispose` and uses `gsap.matchMedia()`. Mode switches must leave no inline styles, attributes or listeners behind.
- **Client bundle:**
  - Client modules never import `src/i18n/index.ts`, `content/*` or `profile.ts`. Those pull every string and fact into the bundle.
  - They import `src/i18n/template.ts`, the pure skills modules and types only.
  - Localized strings reach the client as `data-*` attributes.
- **Accessibility:**
  - All content stays in the DOM in reading order.
  - Inactive panel series are hidden with `opacity` only, never `visibility` or `display`, so they stay in the accessibility tree.
  - Decorative layers (sheet cells, rulers, viewfinder, readout, legend, spectrum) are `aria-hidden`.
  - There are no live regions.
  - Controls are real `<button>`s.
- **Tests:**
  - Strict TDD for pure logic: write the failing test, watch it fail, then implement.
  - `pnpm test` (Vitest) and `pnpm check` (astro check) must stay green.
  - DOM and visual work is verified with QA screenshots in `$QA`.
- **No commits, no pushes:** the owner has not asked for any. Every task ends with a verification step instead.
- **Dirty tree:** the working tree holds uncommitted motion work. Never revert, reformat or restage unrelated files, and never run a formatter over the repo.
- **Shell:** use `rg`/`fd`/`eza` in commands. `bat` and `sd` are not installed, so read files with the Read tool. Never use `cat`/`grep`/`find`/`ls`/`sed`.
- **Dev server:** it already runs at `http://localhost:4322`. Check it with `pnpm astro dev status` and never start another one.

## Review Focus

1. **Short desktop heights and long Spanish strings** (1024–1440 × 700–760, `/es/`). Frontend and Backend have 15 rows each. "DevOps & Testing" and "Herramientas" are long titles, and the Spanish note sits in its 726×128 box. All of this must fit the stage with nothing clipped or overlapping. Pinned by: Task 6 `panelFit` tests, and the Task 13 QA at 1280×700 in en and es.
2. **Mode switches mid-pin.** The window drops under 700px tall or 64rem wide, or reduced motion toggles while inside the pinned range. The page should fall back to static or swipe with no leftover transforms, opacities, `data-pinned` or extra height, and come back to the right state. Pinned by: the Task 13 `--probe=modes` check.
3. **Entering mid-pin.** This covers a reload with restored scroll, a nav click from `#resume` back up, and back/forward. Camera, panel, bar and intro must match the scroll position: no invisible cells, no closed panel at a category stop. Pinned by: the Task 13 `--probe=enter` check.
4. **Keyboard and screen readers.** The accessibility tree exposes exactly 57 meters named with full names, and no short name such as "RTL". The bar buttons are reachable with Tab, and Enter jumps to the stop. Focus never lands on an invisible element. Pinned by: the Task 13 `--probe=a11y` check.
5. **Dark theme and the scroll rail at 1280px wide.** Cell tints, caption ink, the readout and the viewfinder tag must keep their contrast in dark mode. The panel, readout and the bar's last segment must not sit under the fixed 60px rail or its frosted pools (`--skills-safe-right`). Pinned by: Task 9 CSS plus the Task 13 dark and 1280×800 screenshots.

---

## File structure

| File | Responsibility |
|---|---|
| `src/i18n/template.ts` (+test) | `fillTemplate`: `{name}` placeholder filling, client-safe |
| `src/i18n/types.ts`, `content/en.ts`, `content/es.ts`, `content/profile.ts` | `SkillsCopy.plate` labels, drop `allLabel`, `SkillFact.short` |
| `src/shared/motion/pinned/step-model.ts` (+test) | Pure: progress + weights → `{ step, localProgress }`, step scroll y, pin length |
| `src/shared/motion/pinned/step-focus.ts` (+test) | `focusin` target → step index (`[data-pin-step]`) |
| `src/shared/motion/pinned/pinned-section.ts` | Sticky pinned-mode controller (gating, height, scrubbed progress, jumps, focus) |
| `src/shared/motion/pinned/pinned.css` | Global sticky/height rules for `[data-pin-track]` / `[data-pin-stage]` |
| `src/shared/motion/gsap.ts` | Adds `MQ.pinned` |
| `src/shared/motion/count-to.ts` (+test) | Shared count-up tween with padded formatting |
| `src/shared/lib/swipe-track.ts` (+test) | Swipe track index tracking and `scrollTo` (reused by Resume and Projects) |
| `src/features/text-motion/text-motion.ts` (+test) | Adds `replayDecode` / `settleDecode` |
| `src/sections/skills/skills-model.ts` (+test) | Series order and accents, names, grouping, stats, spectrum |
| `src/sections/skills/sheet-layout.ts` (+test) | Sheet geometry constants, placement, block bounds, captions, furniture, rulers |
| `src/sections/skills/camera.ts` (+test) | Step weights, stop framing, fit, Van Wijk flight, hold/flight legs |
| `src/sections/skills/stage-geometry.ts` (+test) | Lenses, panel width and row fit, CAM readout, bar progress, viewfinder lerp |
| `src/sections/skills/*.astro` | `SkillsSection` (container); `SkillElement`, `LevelMeter` (atoms); `SkillsKey`, `SkillsLegend`, `SkillSeries`, `SkillsCategoryBar`, `SkillsHud` (molecules); `SkillsSheet` (organism) |
| `src/sections/skills/level-meter.ts`, `category-bar.ts`, `skills-swipe.ts`, `skills-camera.ts`, `skills-panel.ts`, `skills-scene.ts`, `skills-motion.ts` | DOM controllers |
| Delete: `SkillCell.astro`, `skill-meters.ts`, `skill-meters.test.ts` | Replaced |

---

### Task 1: Template helper and Skills plate copy

**Files:**
- Create: `src/i18n/template.ts`, `src/i18n/template.test.ts`
- Modify: `src/i18n/index.ts` (re-export), `src/i18n/types.ts:231-240` (`SkillsCopy`), `src/i18n/content/en.ts:69-90`, `src/i18n/content/es.ts:69-90`
- Test: `src/i18n/sections.test.ts` (append a `describe`)

**Interfaces:**
- Produces: `fillTemplate(template: string, values: Readonly<Record<string, string | number>>): string`. It is exported from `src/i18n/template.ts` and re-exported from `src/i18n/index.ts`.
- Produces: `SkillsCopy.plate: SkillsPlateCopy`, shaped as below. `SkillsCopy.allLabel` stays until Task 9, which removes it together with the filter that renders it.

```ts
export interface SkillsPlateCopy {
  readonly label: string; readonly scrollHint: string; readonly meta: string;
  readonly key: { readonly label: string; readonly level: string; readonly levelNote: string; readonly mark: string; readonly markNote: string; readonly name: string; readonly bar: string; readonly barNote: string };
  readonly legend: string; readonly series: string;
  readonly stats: { readonly count: string; readonly mean: string; readonly peak: string };
  readonly spectrum: { readonly label: string; readonly lines: string };
  readonly viewfinder: { readonly overview: string; readonly target: string; readonly all: string };
  readonly range: string; readonly rangeRow: string; readonly rulerCorner: string; readonly readout: string;
  readonly barLabel: string; readonly countLabel: string;
}
```

- [ ] **Step 0: Snapshot the dirty tree** (used by Task 13 to prove nothing unrelated changed)

Run: `mkdir -p $QA && git -C $REPO status --short > $QA/git-status-before.txt`
Expected: file written. No output.

- [ ] **Step 1: Write the failing tests**

`src/i18n/template.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { fillTemplate } from './template';

describe('fillTemplate', () => {
  it('replaces every occurrence of each placeholder', () => {
    expect(fillTemplate('{n} / {total} · {n}', { n: '01', total: 7 })).toBe('01 / 7 · 01');
  });
  it('leaves unknown placeholders untouched', () => {
    expect(fillTemplate('Series {n} / {total}', { n: '02' })).toBe('Series 02 / {total}');
  });
  it('returns the template unchanged without values', () => {
    expect(fillTemplate('CAM', {})).toBe('CAM');
  });
});
```

Append to `src/i18n/sections.test.ts`:
```ts
describe('skills plate copy', () => {
  const leaves = (value: unknown, path = ''): Array<[string, string]> =>
    typeof value === 'string' ? [[path, value]] : Object.entries(value as object).flatMap(([k, v]) => leaves(v, `${path}.${k}`));
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  const PLACEHOLDERS: Record<string, string[]> = {
    '.meta': ['{count}', '{series}'], '.legend': ['{mean}', '{series}'], '.series': ['{n}', '{total}'],
    '.spectrum.lines': ['{lines}', '{low}', '{peak}'], '.viewfinder.overview': ['{count}', '{series}'],
    '.viewfinder.target': ['{range}', '{series}'], '.viewfinder.all': ['{count}'],
    '.range': ['{c0}', '{c1}', '{r0}', '{r1}'], '.readout': ['{x}', '{y}', '{zoom}'], '.countLabel': ['{count}'],
  };

  it('fills every label in every locale with the same keys', () => {
    const [first, ...rest] = LOCALES.map((locale) => leaves(getContent(locale).copy.skills.plate));
    for (const list of rest) expect(list.map(([path]) => path)).toEqual(first.map(([path]) => path));
    for (const locale of LOCALES) for (const [path, text] of leaves(getContent(locale).copy.skills.plate)) expect(text.trim(), `${locale}${path}`).not.toBe('');
  });

  it('keeps the agreed placeholders in every template', () => {
    for (const locale of LOCALES) {
      const plate = Object.fromEntries(leaves(getContent(locale).copy.skills.plate));
      for (const [path, expected] of Object.entries(PLACEHOLDERS)) expect(holes(plate[path]), `${locale}${path}`).toEqual(expected);
    }
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/i18n/template.test.ts src/i18n/sections.test.ts`
Expected: FAIL. `./template` cannot be resolved, and `skills.plate` is undefined.

- [ ] **Step 3: Implement `fillTemplate` in `src/i18n/template.ts`, and add `SkillsPlateCopy` and `plate` to `types.ts`, `en.ts` and `es.ts`**

`fillTemplate` replaces only keys present in `values` (a `replaceAll` per key). The copy is exact:

| key | en | es |
|---|---|---|
| label | `Periodic table of skills` | `Tabla periódica de habilidades` |
| scrollHint | `Scroll to inspect each series ↓` | `Desplázate para inspeccionar cada serie ↓` |
| meta | `{count} elements · {series} series · level 0–100` | `{count} elementos · {series} series · nivel 0–100` |
| key.label / level / levelNote | `Key · how to read a cell` / `Level` / `0–100, the atomic number` | `Clave · cómo leer una celda` / `Nivel` / `0–100, el número atómico` |
| key.mark / markNote / name | `Mark` / `official logo` / `Name` | `Marca` / `logo oficial` / `Nombre` |
| key.bar / barNote | `Level bar` / `ticks at 25%` | `Barra de nivel` / `marcas cada 25%` |
| legend | `Legend · {series} series · mean level {mean}%` | `Leyenda · {series} series · nivel medio {mean}%` |
| series | `Series {n} / {total}` | `Serie {n} / {total}` |
| stats.count / mean / peak | `elements` / `mean` / `peak` | `elementos` / `media` / `pico` |
| spectrum.label / lines | `Spectrum` / `{lines} lines · {low}–{peak}` | `Espectro` / `{lines} líneas · {low}–{peak}` |
| viewfinder.overview | `Plate · {count} elements · {series} series` | `Lámina · {count} elementos · {series} series` |
| viewfinder.target / all | `Tgt · {series} · {range}` / `Plate · all {count} elements` | `Obj · {series} · {range}` / `Lámina · los {count} elementos` |
| range / rangeRow / rulerCorner | `C{c0}–{c1} · R{r0}–{r1}` / `Row *` / `C/R` | `C{c0}–{c1} · F{r0}–{r1}` / `Fila *` / `C/F` |
| readout | `CAM  X {x}  Y {y}  ZOOM {zoom}×` | `CAM  X {x}  Y {y}  ZOOM {zoom}×` |
| barLabel / countLabel | `Skill categories` / `{count} skills` | `Categorías de habilidades` / `{count} habilidades` |

Also re-export `fillTemplate` from `src/i18n/index.ts`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test src/i18n/template.test.ts src/i18n/sections.test.ts`
Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`
Expected: all tests pass. astro check reports 0 errors. (Warnings that existed before are fine. No new ones.)

---

### Task 2: Shared step model

**Files:**
- Create: `src/shared/motion/pinned/step-model.ts`, `src/shared/motion/pinned/step-model.test.ts`

**Interfaces:**
- Produces:
```ts
export interface StepPosition { readonly step: number; readonly localProgress: number }
export interface StepModel {
  readonly count: number;
  readonly total: number;                 // Σ weights
  readonly starts: readonly number[];     // progress (0–1) where each step starts; starts[0] === 0
  locate(progress: number): StepPosition;
}
export function createStepModel(weights: readonly number[]): StepModel;
export function stepScrollY(model: StepModel, step: number, start: number, end: number): number;
export function pinLength(model: StepModel, stepVh: number): string;   // CSS length, e.g. '136.00vh'
```

- [ ] **Step 1: Write the failing test** (`step-model.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { createStepModel, pinLength, stepScrollY } from './step-model';

describe('createStepModel', () => {
  it('splits equal weights evenly', () => {
    const m = createStepModel([1, 1, 1, 1]);
    expect(m.starts).toEqual([0, 0.25, 0.5, 0.75]);
    expect(m.locate(0)).toEqual({ step: 0, localProgress: 0 });
    expect(m.locate(0.3).step).toBe(1);
    expect(m.locate(0.3).localProgress).toBeCloseTo(0.2, 9);
    expect(m.locate(0.5)).toEqual({ step: 2, localProgress: 0 }); // a boundary belongs to the later step
    expect(m.locate(1)).toEqual({ step: 3, localProgress: 1 });
  });
  it('weights the distance per step', () => {
    const m = createStepModel([1, 3]);
    expect(m.total).toBe(4);
    expect(m.locate(0.25)).toEqual({ step: 1, localProgress: 0 });
    expect(m.locate(0.625)).toEqual({ step: 1, localProgress: 0.5 });
  });
  it('clamps out-of-range and non-finite progress', () => {
    const m = createStepModel([1, 1]);
    expect(m.locate(-0.2)).toEqual({ step: 0, localProgress: 0 });
    expect(m.locate(1.7)).toEqual({ step: 1, localProgress: 1 });
    expect(m.locate(Number.NaN)).toEqual({ step: 0, localProgress: 0 });
  });
  it.each([[[]], [[1, 0]], [[1, -2]], [[1, Infinity]]])('rejects weights %j', (weights) => {
    expect(() => createStepModel(weights)).toThrow(RangeError);
  });
});

describe('stepScrollY', () => {
  it('maps a step start to a document y inside the pin', () => {
    const m = createStepModel([1, 1, 1, 1]);
    expect(stepScrollY(m, 0, 1000, 3000)).toBe(1000);
    expect(stepScrollY(m, 2, 1000, 3000)).toBe(2000);
    expect(stepScrollY(m, -1, 1000, 3000)).toBe(1000);
    expect(stepScrollY(m, 99, 1000, 3000)).toBe(2500);
  });
  it('always lands inside the requested step, whatever the rounding', () => {
    const m = createStepModel([0.6, 1.1, 1.1, 0.9, 0.94, 0.9, 0.88, 0.92, 0.6]);
    const [start, end] = [1234.5, 5678.9];
    for (let k = 0; k < m.count; k++) expect(m.locate((stepScrollY(m, k, start, end) - start) / (end - start)).step).toBe(k);
  });
});

describe('pinLength', () => {
  it('turns the weight total into a vh length', () => {
    expect(pinLength(createStepModel([0.6, 1.1]), 80)).toBe('136.00vh');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/shared/motion/pinned/step-model.test.ts`
Expected: FAIL, because `./step-model` cannot be resolved.

- [ ] **Step 3: Implement `step-model.ts`**

- Steps are half-open intervals `[start, next)`, except that the last step includes 1.
- `stepScrollY` clamps the step to `0…count-1` and returns `Math.ceil(start + starts[step] * (end - start))`.
- `pinLength` returns `` `${(model.total * stepVh).toFixed(2)}vh` ``.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/shared/motion/pinned/step-model.test.ts`
Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 3: Skills data model and short names

**Files:**
- Create: `src/sections/skills/skills-model.ts`, `src/sections/skills/skills-model.test.ts`
- Modify: `src/i18n/types.ts:69-76` (`SkillFact.short`), `src/i18n/content/profile.ts:51-112`

**Interfaces:**
- Consumes: `SkillFact`, `SkillCategory`, `AccentKey`, `Locale` (type imports only), and `BrandIconRef`.
- Produces:
```ts
// SkillFact gains:  readonly short?: string | Readonly<Record<'en' | 'es', string>>;  // cell label for long names
export interface SkillSeriesDef { readonly category: SkillCategory; readonly accent: AccentKey }
export const SKILL_SERIES: readonly SkillSeriesDef[];   // display order + accent of the 7 series
export const SHORT_NAME_MAX = 11;
export function skillName(skill: Pick<SkillFact, 'name'>, locale: Locale): string;
export function skillShortName(skill: Pick<SkillFact, 'name' | 'short'>, locale: Locale): string;
export interface SkillEntry { readonly index: number; readonly name: string; readonly short: string; readonly level: number; readonly icon: BrandIconRef }
export interface SeriesStats { readonly count: number; readonly mean: number; readonly peak: number; readonly low: number; readonly distinct: number }
export interface SkillSeries extends SkillSeriesDef { readonly number: number; readonly skills: readonly SkillEntry[]; readonly stats: SeriesStats }
export function groupSkills(skills: readonly SkillFact[], locale: Locale): SkillSeries[];
export function seriesStats(levels: readonly number[]): SeriesStats;
export interface SpectrumLine { readonly level: number; readonly count: number }
export function spectrumLines(levels: readonly number[]): SpectrumLine[];
```

- [ ] **Step 1: Write the failing test** (`skills-model.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { profile } from '../../i18n/content/profile';
import { LOCALES } from '../../i18n/locales';
import { SHORT_NAME_MAX, SKILL_SERIES, groupSkills, seriesStats, skillName, skillShortName, spectrumLines } from './skills-model';

const icon = { set: 'logos', name: 'react' } as const;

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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/skills/skills-model.test.ts`
Expected: FAIL, because `./skills-model` cannot be resolved.

- [ ] **Step 3: Implement**

Add `short?` to `SkillFact`, with a doc comment: "Cell label for long names; the full name stays in the side panel and as the accessible name". Add these `short` values in `profile.ts`:

| name | short |
|---|---|
| Redux Toolkit | `Redux TK` |
| SASS/SCSS | `Sass` |
| Tailwind CSS | `Tailwind` |
| styled-components | `styled-c.` |
| Apollo GraphQL | `Apollo` |
| React Native | `React Nat.` |
| React Testing Library | `RTL` |
| GitHub Actions | `GH Actions` |
| Visual Studio | `Visual St.` |
| Android Studio | `Android St.` |
| Prompt Engineering | `Prompting` |
| LLM Integration | `LLM Integr.` |
| AI Assistants | `Assistants` |
| AI Agents | `{ en: 'AI Agents', es: 'Agentes IA' }` |

Implementation notes for `skills-model.ts`:
- It uses type-only imports, so client modules can import it.
- `SKILL_SERIES` holds the accents in the order the test fixes.
- `index` is the 1-based position in the input array.
- `mean` is `Math.round(sum / count)`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/skills/skills-model.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 4: Sheet layout

**Files:**
- Create: `src/sections/skills/sheet-layout.ts`, `src/sections/skills/sheet-layout.test.ts`

**Interfaces:**
- Consumes: `SkillCategory` (type).
- Produces:
```ts
export interface Point { readonly x: number; readonly y: number }
export interface Rect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
export const CELL: { readonly width: 112; readonly height: 128 };   // pitch; cells draw 113×129 so neighbours share a hairline
export const SHEET: { readonly width: 1736; readonly height: 830 };
export function columnX(column: number): number;   // 1–15
export function rowY(row: number): number;         // 1–5; 6 = AI row
export const AI_STRIP_X: number;                   // 302
export const PLACEMENT: Readonly<Record<SkillCategory, ReadonlyArray<readonly [column: number, row: number]>>>;
export function cellPosition(category: SkillCategory, slot: number): Point;
export function blockBounds(category: SkillCategory): Rect;
export interface GridRange { readonly c0: number; readonly c1: number; readonly r0: number; readonly r1: number }
export function seriesRange(category: SkillCategory): GridRange | null;   // null for ai ("Row *")
export const CAPTIONS: Readonly<Record<SkillCategory, { readonly x: number; readonly y: number; readonly stacked?: true; readonly width?: number; readonly alignEnd?: true }>>;
export const FURNITURE: { intro, key, legend, note, aiLead, registration };     // sheet-px boxes, values in Step 3
export interface RulerMark { readonly label: string; readonly at: number; readonly index: number }
export function rulerMarks(): { columns: RulerMark[]; columnEdges: number[]; rows: RulerMark[]; rowEdges: number[] };
```

- [ ] **Step 1: Write the failing test** (`sheet-layout.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { profile } from '../../i18n/content/profile';
import { SKILL_SERIES } from './skills-model';
import { AI_STRIP_X, PLACEMENT, SHEET, blockBounds, cellPosition, columnX, rowY, rulerMarks, seriesRange } from './sheet-layout';

describe('grid', () => {
  it('places columns with the block gutters and the AI row below', () => {
    expect([1, 2, 3, 7, 8, 12, 13, 15].map(columnX)).toEqual([0, 112, 246, 694, 818, 1266, 1400, 1624]);
    expect([1, 5, 6].map(rowY)).toEqual([0, 512, 702]);
    expect(SHEET).toEqual({ width: columnX(15) + 112, height: rowY(6) + 128 });
    expect(AI_STRIP_X).toBe(302);
  });
});

describe('PLACEMENT', () => {
  it('has exactly one slot per profile skill in every series', () => {
    for (const { category } of SKILL_SERIES) expect(PLACEMENT[category].length, category).toBe(profile.skills.filter((s) => s.category === category).length);
  });
  it('never puts two cells on the same spot', () => {
    const spots = SKILL_SERIES.flatMap(({ category }) => PLACEMENT[category].map((_, i) => { const p = cellPosition(category, i); return `${p.x},${p.y}`; }));
    expect(new Set(spots).size).toBe(57);
  });
  it('fills series blocks row by row', () => {
    expect(cellPosition('frontend', 5)).toEqual({ x: 246, y: 384 });
    expect(cellPosition('devops', 0)).toEqual({ x: 1624, y: 0 });
    expect(cellPosition('ai', 0)).toEqual({ x: 302, y: 702 });
  });
});

describe('blockBounds', () => {
  it.each([
    ['frontend', { x0: 246, y0: 256, x1: 806, y1: 640 }], ['backend', { x0: 818, y0: 256, x1: 1378, y1: 640 }],
    ['mobile', { x0: 0, y0: 0, x1: 224, y1: 384 }], ['tools', { x0: 0, y0: 384, x1: 224, y1: 640 }],
    ['devops', { x0: 1400, y0: 0, x1: 1736, y1: 384 }], ['cloud', { x0: 1400, y0: 384, x1: 1736, y1: 640 }],
    ['ai', { x0: 302, y0: 702, x1: 974, y1: 830 }],
  ] as const)('%s', (category, rect) => expect(blockBounds(category)).toEqual(rect));
});

describe('seriesRange', () => {
  it('reads columns and rows from the placement', () => {
    expect(seriesRange('frontend')).toEqual({ c0: 3, c1: 7, r0: 3, r1: 5 });
    expect(seriesRange('devops')).toEqual({ c0: 13, c1: 15, r0: 1, r1: 3 });
    expect(seriesRange('ai')).toBeNull();
  });
});

describe('rulerMarks', () => {
  it('labels 15 columns and 6 rows at their centres, with edge ticks', () => {
    const marks = rulerMarks();
    expect(marks.columns.map((m) => m.label)).toEqual(Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0')));
    expect([marks.columns[0].at, marks.columns[14].at]).toEqual([56, 1680]);
    expect(marks.columnEdges).toHaveLength(19);
    expect(marks.columnEdges).toEqual(expect.arrayContaining([224, 806, 1378, 1736]));
    expect(marks.rows.map((m) => [m.label, m.at])).toEqual([['1', 64], ['2', 192], ['3', 320], ['4', 448], ['5', 576], ['*', 766]]);
    expect(marks.rowEdges).toEqual([0, 128, 256, 384, 512, 640, 702, 830]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/skills/sheet-layout.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `sheet-layout.ts`** (pure constants; prototype A geometry)

- **Columns:** `columnX` starts at 0 and steps 112. After columns 2 and 12 add +22, after column 7 add +12.
- **Rows:** `rowY(r) = r <= 5 ? (r-1)*128 : 5*128 + 62`.
- **`PLACEMENT`** (`[column, row]`, row-major):
  - frontend `grid(3..7, 3..5)`, backend `grid(8..12, 3..5)`
  - mobile `[[1,1],[1,2],[2,2],[1,3],[2,3]]`, tools `grid(1..2, 4..5)`
  - devops `[[15,1],[13,2],[14,2],[15,2],[13,3],[14,3],[15,3]]`
  - cloud `[[13,4],[14,4],[15,4],[13,5],[14,5]]`
  - ai `[[0,6]…[5,6]]`
  - `cellPosition` maps ai slot `i` to `{ x: AI_STRIP_X + i*112, y: rowY(6) }`, and every other slot to `{ x: columnX(c), y: rowY(r) }`.
- **`blockBounds`** is the union of the series' cells (each 112×128).
- **`CAPTIONS`:**
  - frontend `{246, 235}`, backend `{818, 235}`
  - mobile `{122, 84, stacked}`, devops `{1400, 107}`
  - tools `{0, 652}`, cloud `{1400, 652}`
  - ai `{0, 760, width 258, alignEnd}`
- **`FURNITURE`:**
  - `intro {x 246, y -4, w 589}`
  - `key {x 869, y 0, w 509, h 236}`
  - `legend {x 869, y 2, w 509}`
  - `note {x 1010, y 702, w 726, h 128}`
  - `aiLead {x 268, y 766, w 26}`
  - `registration [[-40,-40],[1776,-40],[-40,870],[1776,870]]`
- **`rulerMarks`:**
  - Column edges are each column start plus the right edges of columns 2, 7, 12 and 15, in column order.
  - Row edges are `[0,128,256,384,512,640,702,830]`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/skills/sheet-layout.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 5: Camera math

**Files:**
- Create: `src/sections/skills/camera.ts`, `src/sections/skills/camera.test.ts`

**Interfaces:**
- Consumes: `Rect`, `blockBounds`, `SHEET` (Task 4); `SKILL_SERIES` (Task 3); `StepPosition` (Task 2).
- Produces:
```ts
export interface Pose { readonly s: number; readonly tx: number; readonly ty: number }   // screen = (tx + s·x, ty + s·y)
export interface Size { readonly width: number; readonly height: number }
export const STOP_COUNT = 9;          // 0 overview · 1–7 series (SKILL_SERIES order) · 8 final zoom-out
export const CAMERA_HOLD = 0.4;       // share of each step held at its stop before flying to the next
export function skillsStepWeights(counts: readonly number[]): number[];   // [0.6, …0.8 + 0.02·n, 0.6]
export function stopRect(stop: number): Rect;      // what the camera frames
export function stopTarget(stop: number): Rect;    // what the viewfinder locks onto
export function fitPose(rect: Rect, lens: Rect, pad: number, maxScale: number): Pose;
export function stopPoses(lenses: { readonly full: Rect; readonly series: Rect }): Pose[];
export function flyPath(from: Pose, to: Pose, stage: Size, rho?: number): (t: number) => Pose;
export interface CameraLeg { readonly from: number; readonly to: number; readonly t: number }
export function cameraLeg(position: StepPosition, stepCount: number, hold?: number): CameraLeg;
export function displayedStop(leg: CameraLeg): number;
export function toScreen(rect: Rect, pose: Pose): Rect;
```

- [ ] **Step 1: Write the failing test** (`camera.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { blockBounds } from './sheet-layout';
import { SKILL_SERIES } from './skills-model';
import { cameraLeg, displayedStop, fitPose, flyPath, skillsStepWeights, stopPoses, toScreen } from './camera';

const LENSES = { full: { x0: 48, y0: 82, x1: 1422, y1: 743 }, series: { x0: 56, y0: 88, x1: 985, y1: 735 } };
const STAGE = { width: 1440, height: 809 };
const inside = (r: { x0: number; y0: number; x1: number; y1: number }, l: typeof r) =>
  r.x0 >= l.x0 - 0.5 && r.y0 >= l.y0 - 0.5 && r.x1 <= l.x1 + 0.5 && r.y1 <= l.y1 + 0.5;

describe('skillsStepWeights', () => {
  it('weights series stops by item count between the overview and the final zoom-out', () => {
    const w = skillsStepWeights([15, 15, 5, 7, 5, 4, 6]);
    expect(w.map((x) => +x.toFixed(2))).toEqual([0.6, 1.1, 1.1, 0.9, 0.94, 0.9, 0.88, 0.92, 0.6]);
  });
});

describe('fitPose', () => {
  it('centres the rect in the lens, capped by maxScale', () => {
    expect(fitPose({ x0: 0, y0: 0, x1: 100, y1: 50 }, { x0: 0, y0: 0, x1: 400, y1: 400 }, 1, 9)).toEqual({ s: 4, tx: 0, ty: 100 });
    expect(fitPose({ x0: 0, y0: 0, x1: 100, y1: 50 }, { x0: 0, y0: 0, x1: 400, y1: 400 }, 1, 2)).toEqual({ s: 2, tx: 100, ty: 150 });
  });
});

describe('stopPoses', () => {
  const poses = stopPoses(LENSES);
  it('frames the whole table at both ends', () => {
    expect(poses).toHaveLength(9);
    expect(poses[8]).toEqual(poses[0]);
    expect(poses[0].s).toBeCloseTo(0.7615, 3);
  });
  it('frames each series block inside the series lens, never above 1.85×', () => {
    expect(poses[1].s).toBeCloseTo(1.3698, 3);
    SKILL_SERIES.forEach(({ category }, i) => {
      expect(poses[i + 1].s).toBeLessThanOrEqual(1.85);
      expect(inside(toScreen(blockBounds(category), poses[i + 1]), LENSES.series), category).toBe(true);
    });
  });
});

describe('flyPath', () => {
  const poses = stopPoses(LENSES);
  it('starts and ends exactly on the stops', () => {
    const fly = flyPath(poses[1], poses[4], STAGE);
    for (const key of ['s', 'tx', 'ty'] as const) {
      expect(fly(0)[key]).toBeCloseTo(poses[1][key], 6);
      expect(fly(1)[key]).toBeCloseTo(poses[4][key], 6);
    }
  });
  it('pulls back mid-flight on a long move', () => {
    expect(flyPath(poses[1], poses[4], STAGE)(0.5).s).toBeLessThan(Math.min(poses[1].s, poses[4].s));
  });
  it('zooms geometrically when the centre does not move', () => {
    const stage = { width: 1440, height: 800 };
    expect(flyPath({ s: 1, tx: 0, ty: 0 }, { s: 2, tx: -720, ty: -400 }, stage)(0.5).s).toBeCloseTo(Math.SQRT2, 6);
  });
});

describe('cameraLeg', () => {
  it.each([
    [{ step: 0, localProgress: 0.2 }, { from: 0, to: 0, t: 0 }],
    [{ step: 3, localProgress: 0.4 }, { from: 3, to: 3, t: 0 }],
    [{ step: 1, localProgress: 0.7 }, { from: 1, to: 2, t: 0.5 }],
    [{ step: 3, localProgress: 1 }, { from: 3, to: 4, t: 1 }],
    [{ step: 8, localProgress: 0.9 }, { from: 8, to: 8, t: 0 }],
  ])('%j → %j', (position, leg) => {
    const got = cameraLeg(position, 9);
    expect(got.from).toBe(leg.from); expect(got.to).toBe(leg.to); expect(got.t).toBeCloseTo(leg.t, 9);
  });
  it('switches the displayed stop at mid-flight', () => {
    expect(displayedStop({ from: 1, to: 2, t: 0.49 })).toBe(1);
    expect(displayedStop({ from: 1, to: 2, t: 0.5 })).toBe(2);
  });
});

describe('toScreen', () => {
  it('applies scale then translation', () => {
    expect(toScreen({ x0: 10, y0: 20, x1: 30, y1: 40 }, { s: 2, tx: 5, ty: -5 })).toEqual({ x0: 25, y0: 35, x1: 65, y1: 75 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/skills/camera.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `camera.ts`**

- **`stopRect`:**
  - Stops 0 and 8 frame `{-26, -30, SHEET.width+26, SHEET.height+8}`.
  - Series stops frame `blockBounds ± (18, 30)`.
  - The ai stop frames `{x0-200, y0-34, x1+18, y1+34}`, so its right-aligned caption shows.
- **`stopTarget`:** the table `{0, 0, SHEET.width, SHEET.height}` for stops 0 and 8, otherwise `blockBounds`.
- **`fitPose`:** `s = min(lw·pad/rw, lh·pad/rh, maxScale)`; `tx = lensCx − s·rectCx`; `ty` likewise.
- **`stopPoses`:** the full lens with pad 1 and max 9 for stops 0 and 8; the series lens with pad 0.94 and max 1.85 for the others.
- **`flyPath`:** this is the Van Wijk & Nuij smooth zoom (d3 `interpolateZoom`), with `rho = 1.25`.
  - Convert each pose to `[ux, uy, w]`, the stage-centre point in sheet coordinates plus the visible width: `ux = (W/2 − tx)/s`, `uy = (H/2 − ty)/s`, `w = W/s`.
  - Interpolate, then convert back: `s = W/w`, `tx = W/2 − ux·s`, `ty = H/2 − uy·s`.
  - When the squared distance is under `1e-6`, use the pure-zoom branch `w0·exp(ρ·t·S)` with `S = ln(w1/w0)/ρ`.
  - Return the exact endpoint for `t ≤ 0` and `t ≥ 1`.
- **`cameraLeg`:**
  - The last step, or `localProgress ≤ hold`, gives `{from: step, to: step, t: 0}`.
  - Otherwise it gives `{from: step, to: step+1, t: (local − hold)/(1 − hold)}`.
- **`displayedStop`:** `t < 0.5 ? from : to`. The flight ease (`smv.inOut`) is symmetric, so linear t gives the same answer.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/skills/camera.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 6: Stage geometry

**Files:**
- Create: `src/sections/skills/stage-geometry.ts`, `src/sections/skills/stage-geometry.test.ts`

**Interfaces:**
- Consumes: `Rect`, `SHEET` (Task 4); `Pose`, `Size` (Task 5).
- Produces:
```ts
export interface StageChrome { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number } // HUD bar + x-ruler, category bar, y-ruler width, rail safe inset
export interface Lenses { readonly full: Rect; readonly series: Rect }
export function panelWidth(stageWidth: number, right?: number): number;
export function cameraLenses(stage: Size, chrome: StageChrome, panel: number): Lenses;
export const PANEL_ROW: { readonly min: 22; readonly comfort: 26; readonly max: 42 };
export const SPECTRUM_HEIGHT = 100;
export interface PanelFit { readonly rowHeight: number; readonly spectrum: boolean }
export function panelFit(available: number, header: number, count: number): PanelFit;
export function camReadout(pose: Pose, lens: Rect, overviewScale: number): { readonly x: string; readonly y: string; readonly zoom: string };
export function barProgress(position: number): number;     // continuous stop 0–8 → 0–1
export function viewfinderRect(from: Rect, to: Rect, t: number): Rect;
```

- [ ] **Step 1: Write the failing test** (`stage-geometry.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { barProgress, camReadout, cameraLenses, panelFit, panelWidth, viewfinderRect } from './stage-geometry';

describe('panelWidth', () => {
  it('is 28% of the free width, clamped to 360–420', () => {
    expect([1440, 1280, 1920, 1024].map((w) => panelWidth(w))).toEqual([403, 360, 420, 360]);
    expect(panelWidth(1440, 60)).toBe(386);
  });
});

describe('cameraLenses', () => {
  const stage = { width: 1440, height: 809 };
  it('keeps the full lens inside the rulers and bars, and the series lens left of the panel', () => {
    expect(cameraLenses(stage, { top: 68, bottom: 54, left: 30, right: 0 }, 403)).toEqual({
      full: { x0: 48, y0: 82, x1: 1422, y1: 743 }, series: { x0: 56, y0: 88, x1: 985, y1: 735 },
    });
  });
  it('clears the scroll rail on the right', () => {
    const lenses = cameraLenses(stage, { top: 68, bottom: 54, left: 30, right: 60 }, 386);
    expect([lenses.full.x1, lenses.series.x1]).toEqual([1362, 942]);
  });
});

describe('panelFit', () => {
  it('keeps the spectrum while rows stay comfortable, capped at 42px', () => {
    expect(panelFit(700, 120, 5)).toEqual({ rowHeight: 42, spectrum: true });
  });
  it('drops the spectrum before squeezing rows under 26px', () => {
    expect(panelFit(600, 120, 15)).toEqual({ rowHeight: 32, spectrum: false });
  });
  it('never goes under 22px rows', () => {
    expect(panelFit(400, 110, 15)).toEqual({ rowHeight: 22, spectrum: false });
  });
  it('handles an empty series', () => {
    expect(panelFit(400, 110, 0)).toEqual({ rowHeight: 42, spectrum: true });
  });
});

describe('camReadout', () => {
  it('reads the lens centre in column/row units and the zoom against the overview', () => {
    expect(camReadout({ s: 1, tx: 0, ty: 0 }, { x0: 0, y0: 0, x1: 1736, y1: 830 }, 0.5)).toEqual({ x: '08.0', y: '03.5', zoom: '2.00' });
  });
});

describe('barProgress', () => {
  it('runs from 0 at the overview through series centres to 1 at the end', () => {
    expect([0, 1, 4, 7, 8].map(barProgress)).toEqual([0, 1 / 14, 0.5, 13 / 14, 1]);
    expect(barProgress(0.5)).toBeCloseTo(1 / 28, 9);
    expect(barProgress(7.5)).toBeCloseTo(27 / 28, 9);
  });
});

describe('viewfinderRect', () => {
  const a = { x0: 0, y0: 0, x1: 100, y1: 100 }; const b = { x0: 200, y0: 200, x1: 300, y1: 300 };
  it('holds, then eases between targets in the middle 70% of a flight', () => {
    expect(viewfinderRect(a, b, 0.1)).toEqual(a);
    expect(viewfinderRect(a, b, 0.9)).toEqual(b);
    expect(viewfinderRect(a, b, 0.5)).toEqual({ x0: 100, y0: 100, x1: 200, y1: 200 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/skills/stage-geometry.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `stage-geometry.ts`**

- **`panelWidth(w, right = 0)`:** `Math.round(clamp(0.28·(w − right), 360, 420))`.
- **`cameraLenses`:**
  - full = `{ left+18, top+14, w − right − 18, h − bottom − 12 }`
  - series = `{ left+26, top+20, w − right − 18 − panel − 34, h − bottom − 20 }`
- **`panelFit`:**
  - `space = available − header`.
  - `withSpectrum = floor((space − SPECTRUM_HEIGHT) / count)`.
  - If `withSpectrum ≥ comfort`, return `{ min(max, withSpectrum), true }`. Otherwise return `{ clamp(floor(space / count), min, max), false }`.
  - `count === 0` returns `{ max, true }`.
- **`camReadout`:**
  - The lens centre in sheet coordinates is `wx = (cx − tx)/s`.
  - `x = (wx / (SHEET.width/15) + 0.5).toFixed(1).padStart(4, '0')`; `y` uses `SHEET.height/6`.
  - `zoom = (s / overviewScale).toFixed(2)`.
- **`barProgress`:**
  - Stop positions are `pos(0) = 0`, `pos(8) = 1` and `pos(k) = (k − 0.5)/7`.
  - Interpolate linearly between `floor` and `floor + 1`.
- **`viewfinderRect`:** `m = smoothstep(clamp01((t − 0.15)/0.7))` with `smoothstep(x) = x²(3 − 2x)`, then lerp each edge.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/skills/stage-geometry.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 7: Shared motion helpers (count, decode replay, swipe track)

**Files:**
- Create: `src/shared/motion/count-to.ts`, `src/shared/motion/count-to.test.ts`, `src/shared/lib/swipe-track.ts`, `src/shared/lib/swipe-track.test.ts`, `src/features/text-motion/text-motion.test.ts`
- Modify: `src/features/text-motion/text-motion.ts` (append two exports)

**Interfaces:**
- Consumes: `gsap`, `EASE` (`src/shared/motion/gsap.ts`); `DECODE_CHARS`; `prefersReducedMotion` (`src/shared/lib/motion.ts`).
- Produces:
```ts
// count-to.ts
export interface CountOptions { readonly from?: number; readonly duration?: number; readonly delay?: number; readonly format?: (value: number) => string }
export function formatPadded(width: number): (value: number) => string;            // formatPadded(3)(87.4) === '087'
export function countTo(el: HTMLElement, to: number, options?: CountOptions): gsap.core.Tween; // default 1.1s, EASE.out, format String(round); a new count on el kills the previous
// text-motion.ts
export function replayDecode(el: HTMLElement, text?: string, options?: { readonly duration?: number; readonly delay?: number }): gsap.core.Tween; // decodes `text` (default: el's first-seen text) from blank
export function settleDecode(el: HTMLElement): void;   // completes a running replay: el shows its last target text
// swipe-track.ts
export function nearestIndex(position: number, offsets: readonly number[]): number;   // -1 when empty
export interface SwipeTrack { scrollTo(index: number): void; readonly dispose: Dispose }
export function bindSwipeTrack(track: HTMLElement, items: readonly HTMLElement[], onChange: (index: number) => void): SwipeTrack;
```

- [ ] **Step 1: Write the failing tests**

`count-to.test.ts` (with `// @vitest-environment happy-dom`):
```ts
it('pads values', () => expect(formatPadded(3)(87.4)).toBe('087'));
it('writes the start value at once and the target at the end', () => {
  const el = document.createElement('b');
  const tween = countTo(el, 95, { format: formatPadded(3) });
  expect(el.textContent).toBe('000');
  tween.progress(1);
  expect(el.textContent).toBe('095');
});
it('kills the previous count on the same element', () => {
  const el = document.createElement('b');
  const first = countTo(el, 50); countTo(el, 10).progress(1);
  expect(first.isActive()).toBe(false);
  expect(el.textContent).toBe('10');
});
```

`text-motion.test.ts` (with `// @vitest-environment happy-dom`):
```ts
it('settles a replay on the original text', () => {
  const el = document.createElement('h3'); el.textContent = 'Frontend';
  replayDecode(el); settleDecode(el);
  expect(el.textContent).toBe('Frontend');
});
it('restarts from the original text even mid-scramble', () => {
  const el = document.createElement('h3'); el.textContent = 'Backend';
  replayDecode(el).progress(0.3); replayDecode(el); settleDecode(el);
  expect(el.textContent).toBe('Backend');
});
it('decodes to an explicit new text', () => {
  const el = document.createElement('span'); el.textContent = 'Plate';
  replayDecode(el, 'Tgt · Cloud'); settleDecode(el);
  expect(el.textContent).toBe('Tgt · Cloud');
});
```

`swipe-track.test.ts`:
```ts
it.each([[0, 0], [140, 0], [160, 1], [10_000, 2], [-50, 0]])('position %d → card %d', (position, index) => {
  expect(nearestIndex(position, [0, 300, 600])).toBe(index);
});
it('is -1 without items', () => expect(nearestIndex(10, [])).toBe(-1));
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/shared/motion/count-to.test.ts src/features/text-motion/text-motion.test.ts src/shared/lib/swipe-track.test.ts`
Expected: FAIL, because modules or exports are missing.

- [ ] **Step 3: Implement**

- **`countTo`:** keep a `WeakMap<HTMLElement, Tween>`. Tween a `{ v }` proxy and write `format(v)` on update. Write `format(from)` immediately.
- **`replayDecode`:**
  - Keep a `WeakMap` of each element's first-seen text and its last target.
  - Kill the element's tweens, set `textContent = ''`, then `gsap.to(el, { duration: options.duration ?? 0.6, delay, ease: 'none', scrambleText: { text: target, chars: DECODE_CHARS, speed: 0.6, revealDelay: 0.12 } })`.
- **`settleDecode`:** kill the element's tweens and write its last target.
- **`bindSwipeTrack`:**
  - Measure offsets as `item.offsetLeft − track.offsetLeft`, on bind and on `ResizeObserver(track)`.
  - Handle `scroll` with a passive listener, throttled by rAF, and call `onChange` only when the index changes.
  - `scrollTo(i)` calls `track.scrollTo({ left: offsets[i], behavior: prefersReducedMotion() ? 'auto' : 'smooth' })`.
  - `dispose` removes the listener and the observer.

- [ ] **Step 4: Run the tests to verify they pass**

Run: the same command as Step 2. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 8: Shared pinned-section controller

**Files:**
- Create: `src/shared/motion/pinned/step-focus.ts`, `src/shared/motion/pinned/step-focus.test.ts`, `src/shared/motion/pinned/pinned-section.ts`, `src/shared/motion/pinned/pinned.css`
- Modify: `src/shared/motion/gsap.ts:51-59` (`MQ.pinned`), `src/styles/global.css` (import `pinned.css` after `system.css`)

**Interfaces:**
- Consumes: `createStepModel`, `stepScrollY`, `pinLength`, `StepModel`, `StepPosition` (Task 2); `requestRefresh`, `MQ`, `ScrollTrigger` (gsap.ts); `Dispose`.
- Produces (Resume and Projects will reuse all of these):
```ts
// gsap.ts — MQ.pinned = MQ.desktop + ' and (min-height: 43.75rem)'
// step-focus.ts
export function stepOfTarget(target: EventTarget | null, root: Element): number;   // nearest [data-pin-step] inside root, else -1
// pinned-section.ts
export const PIN_STEP_VH = 80;        // scroll distance of one weight unit (spec: start at 80–100vh, tune by feel)
export const PIN_SCRUB = 0.5;
export const PIN_JUMP_DURATION = 1.2;
export interface PinnedControls {
  readonly model: StepModel;
  scrollToStep(step: number, options?: { readonly immediate?: boolean }): void;
}
export interface PinnedScene {
  render(progress: number, position: StepPosition): void;  // every scrubbed frame
  measure?(): void;                                         // after each ScrollTrigger refresh
  readonly dispose: Dispose;                                // must clear every inline style it wrote
}
export interface PinnedSectionOptions {
  readonly track: HTMLElement;   // [data-pin-track]: gets data-pinned, --pin-length, data-pin-active
  readonly stage: HTMLElement;   // [data-pin-stage]: direct child of track, sticky via pinned.css
  readonly weights: readonly number[];
  readonly lenis: Lenis | null;
  readonly stepVh?: number;
  readonly query?: string;       // default MQ.pinned
  readonly scene: (controls: PinnedControls) => PinnedScene;
}
export function mountPinnedSection(options: PinnedSectionOptions): Dispose;
```
- DOM contract: `[data-pin-track]` > `[data-pin-stage]`. Steps that can hold focus carry `data-pin-step="<index>"`.

- [ ] **Step 1: Write the failing test** (`step-focus.test.ts`, `// @vitest-environment happy-dom`)

```ts
document.body.innerHTML = `<div id="root"><div data-pin-step="2"><a id="deep" href="#"><span id="inner">x</span></a></div><p id="loose">y</p></div><p id="out" data-pin-step="5">z</p>`;
const root = document.getElementById('root')!;
it('finds the nearest step inside the root', () => expect(stepOfTarget(document.getElementById('inner'), root)).toBe(2));
it('is -1 outside any step', () => expect(stepOfTarget(document.getElementById('loose'), root)).toBe(-1));
it('ignores steps outside the root', () => expect(stepOfTarget(document.getElementById('out'), root)).toBe(-1));
it('ignores non-elements', () => { expect(stepOfTarget(null, root)).toBe(-1); expect(stepOfTarget(window, root)).toBe(-1); });
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/shared/motion/pinned/step-focus.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `step-focus.ts`, `MQ.pinned` and `pinned.css`**

`pinned.css`:
```css
[data-pin-track][data-pinned] { position: relative; height: calc(100svh - var(--stuck-top) + var(--pin-length, 0px)); }
[data-pin-track][data-pinned] > [data-pin-stage] { position: sticky; top: var(--stuck-top); height: calc(100svh - var(--stuck-top)); overflow: hidden; }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/shared/motion/pinned/step-focus.test.ts`. Expected: PASS.

- [ ] **Step 5: Implement `mountPinnedSection` in `pinned-section.ts`**

Inside `gsap.matchMedia().add(query ?? MQ.pinned, () => { … return cleanup })`:
1. Set `track.dataset.pinned = ''` and `track.style.setProperty('--pin-length', pinLength(model, stepVh ?? PIN_STEP_VH))`.
2. Build the scene: `const scene = options.scene(controls)`.
3. Create the scrubbed proxy:
   - `gsap.to(proxy, { p: 1, ease: 'none', onUpdate: draw, scrollTrigger: { … } })`, where `draw = () => scene.render(proxy.p, model.locate(proxy.p))`.
   - `trigger: track`.
   - `start: () => \`top ${parseFloat(getComputedStyle(stage).top) || 0}px\``.
   - `end: () => \`+=${Math.max(1, track.offsetHeight - stage.offsetHeight)}\``.
   - `scrub: PIN_SCRUB`, `invalidateOnRefresh: true`.
   - `onRefresh: () => { scene.measure?.(); draw(); }`.
   - `onToggle: (self) => track.toggleAttribute('data-pin-active', self.isActive)`.
4. Define `scrollToStep(step, { immediate })`. Compute `y = stepScrollY(model, step, trigger.start, trigger.end)`, then call `lenis ? lenis.scrollTo(y, { duration: PIN_JUMP_DURATION, immediate: !!immediate }) : window.scrollTo({ top: y })`.
5. Listen for `focusin` on the track. Take `step = stepOfTarget(event.target, track)`. If `step ≥ 0` and `model.locate(trigger.progress).step !== step`, call `scrollToStep(step, { immediate: true })`. This uses the raw trigger progress, not the scrubbed proxy.
6. Call `scene.measure?.()`, then `draw()`, then `requestRefresh()`.
7. Cleanup: remove the listener and call `scene.dispose()`. Delete `data-pinned` and `data-pin-active`, remove `--pin-length`, then `requestRefresh()`.

`gsap.matchMedia` reverts the tween and ScrollTrigger. The returned `Dispose` is `() => mm.revert()`.

- [ ] **Step 6: Verify**

Run: `pnpm test && pnpm check`
Expected: green. `rg -n "pinned.css" src/styles/global.css` prints the new import line.

---

### Task 9: Static markup and layouts (no-JS, reduced motion, swipe)

**Files:**
- Create: `src/sections/skills/LevelMeter.astro`, `SkillElement.astro`, `SkillsKey.astro`, `SkillsLegend.astro`, `SkillsSheet.astro`, `SkillSeries.astro`, `SkillsCategoryBar.astro`, `SkillsHud.astro`; `$QA/qa.mjs`
- Rewrite: `src/sections/skills/SkillsSection.astro`, `src/sections/skills/skills-motion.ts` (temporary no-op body)
- Modify: `src/app/client.ts:52` (pass `lenis: smooth.lenis`); `src/i18n/types.ts`, `content/en.ts`, `content/es.ts` (remove `SkillsCopy.allLabel`, which no longer renders)
- Delete: `src/sections/skills/SkillCell.astro`, `src/sections/skills/skill-meters.ts`, `src/sections/skills/skill-meters.test.ts`

**Interfaces:**
- Consumes: `groupSkills`, `SKILL_SERIES`, `seriesStats`, `spectrumLines` (Task 3); `cellPosition`, `blockBounds`, `CAPTIONS`, `FURNITURE`, `rulerMarks`, `seriesRange`, `CELL`, `SHEET` (Task 4); `fillTemplate` and `copy.skills.plate` (Task 1); `BrandLogo`, `resolveBrandIcon`, `RichText`, `Section`, `SECTION_ACCENTS`, `sectionIndex`, `pad2`.
- Produces, as the DOM contract the controllers rely on:

| Selector | Where / meaning |
|---|---|
| `[data-skills][data-pin-track]` > `[data-pin-stage]` | track and stage (direct child) |
| `[data-skills-hud]` (aria-hidden) | HUD: `[data-skills-readout][data-template]`, `[data-skills-hint]`, `[data-ruler-x]` / `[data-ruler-y]` holding `[data-ruler-label][data-col\|data-row]`, `[data-ruler-tick][data-at]`, `[data-ruler-hl]`; `[data-vf]` holding `[data-vf-corner=tl\|tr\|bl\|br]`, `[data-vf-tag]` (inside `[data-vf-tag-anchor]`), `[data-vf-scan]`, plus attributes `data-overview` and `data-all` (filled viewfinder texts) |
| `[data-skills-lens]` > `[data-skills-cam]` | camera viewport and camera layer |
| `[data-dimmable]` | intro, note, key, AI lead (they dim during series stops) |
| `[data-skills-sheet]` | sheet; `[data-block][data-category][data-series]` blocks of `[data-cell="<index>"][data-level]` with `[data-cell-z]` and `[data-cell-fill]`; `[data-caption][data-category]`; `[data-skills-key]`; `[data-skills-legend]` (aria-hidden) with `[data-legend-row]` |
| `[data-skills-bar]` | `nav` with `[data-bar-progress]` and `button[data-series-button="0..6"][aria-controls]` |
| `[data-skills-panel]` > `ol[data-swipe-track]` | panel/track; `li[data-series="0..6"][data-category][data-pin-step="1..7"][data-vf-tag]` with `[data-series-index]`, `[data-series-range]`, `[data-series-title]`, `[data-stat=count\|mean\|peak]`, `[data-series-cells]`, `li[data-row="<index>"]`, `[data-spectrum]` holding `[data-spectrum-label]` and `[data-spectrum-line]` |
| `[data-meter="<level>"]` | meter root (`style="--p:<level/100>"`) with `[data-meter-lit]`, `[data-meter-fill]`, `[data-meter-track]`, `[data-meter-readout]` |

- [ ] **Step 1: Write `LevelMeter.astro` (atom)**

Props: `{ level: number; label?: string; decorative?: boolean; class?: string }`.
- Unless `decorative`, set `role="meter"` with `aria-valuemin 0`, `aria-valuemax 100`, `aria-valuenow`, and `aria-label = label`.
- Layout is a flex row aligned to the end, with a 10px gap.
- **Scale:** 12px tall, with a 1px `--line` baseline.
- **Ticks:**
  - The tick colour is `color-mix(in srgb, var(--ink) 24%, transparent)`.
  - Ticks are 4px every 5% and 8px every 25%, plus a 1px end tick 8px tall.
  - The lit copy uses 86% ink and is clipped by `clip-path: inset(0 calc((1 - var(--p)) * 100%) 0 0)`.
- **Fill:** 3px of `--app`, `transform-origin: 0 50%`, `transform: scaleX(var(--p))`.
- **Track:** `transform: translateX(calc(var(--p) * 100%))`. It holds the needle: 2px × 16px of `--app` with `box-shadow: 0 0 6px var(--app)`, at `left: -1px`.
- **Readout chip:** aria-hidden, `--app` background, `#000` text, mono 700 12px, padding 4px 6px, min-width 46px, tabular numerals, text `pad3(level)` followed by `%`.

Everything renders at its level with no JS.

- [ ] **Step 2: Write `SkillElement.astro` (atom, always aria-hidden by its container)**

Props: `{ index: number; short: string; level: number; icon: BrandIconRef; accent: AccentKey; at?: Point; class?: string }`.
- Width `calc(113 * var(--u))` and height `calc(129 * var(--u))`. When `at` is set, `position: absolute` with `left: calc(var(--x) * var(--u))`, where the inline `--x` and `--y` come from `at`.
- Padding `calc(10u) calc(10u) calc(11u)`. A 1px `--line-solid` border. Background `color-mix(in srgb, var(--app) 8%, var(--bg-raised))`. A 3px `--app` top strip (`::before`, `left/right: -1px`).
- **Top row** (space-between):
  - `[data-cell-z]` level: mono 650 `22u`, `--app-ink`, tracking −0.03em, tabular.
  - Index `pad2(index)`: mono 500 `10u`, `--faint`, tracking 0.08em.
- **Logo:** `BrandLogo` at font-size `29u`, centred, margin-top `9u`.
- **Name:** the short name, `.font-display`, stretch 106%, weight 620, `13u`, line-height 1.1, centred, nowrap and ellipsis, margin-top auto.
- **Bar:** `6u` tall, a `--line-strong` baseline, 5u ticks every 25%. `[data-cell-fill]` is a 3px `--app` fill at `scaleX(level/100)`.
- `.is-hot`: `outline: 2px solid var(--accent); outline-offset: -1px; z-index: 2`.

Here `Nu` means `calc(N * var(--u))`.

- [ ] **Step 3: Write `SkillsKey.astro`, `SkillsLegend.astro` and `SkillsSheet.astro`**

**`SkillsSheet`.** Props: `{ series: readonly SkillSeries[]; plate: SkillsPlateCopy; captionLabels: Record<SkillCategory, string>; meanAll: number }`.
- Root `.skills-sheet[data-skills-sheet]` with width `1736u`, height `830u` and `position: relative`.
- Children:
  - The grid paper, aria-hidden, at `inset: -420u`, with `--ink` 5% lines on a 56u × 64u grid.
  - One aria-hidden `[data-block]` per series, positioned at `blockBounds` (inline `--x --y --w --h`). Its cells use `at = cellPosition − block origin`.
  - The captions, aria-hidden, mono 600 `11u` with 0.14em tracking, uppercase, `--app-ink`: a 9u `--app` swatch, then the `--faint` number, then `{label} · {pad2(count)}`.
    - Mobile is the stacked variant on two lines.
    - AI is right-aligned in a 258u box, with the `[data-dimmable]` AI lead: a 1px `--app` line 26u long with a 7u arrowhead.
  - Four aria-hidden registration marks: a 26u crosshair in `--line-strong` with an inner circle at 6u inset.
  - `<SkillsKey>` at `FURNITURE.key`.
  - `<SkillsLegend>` at `FURNITURE.legend`.

**`SkillsKey`** is a `figure[data-skills-key][data-dimmable]`.
- `figcaption`: `.hud-label` in `--faint`, text `plate.key.label`.
- The sample `SkillElement` (first skill, Frontend accent) is aria-hidden at `top: 26u`, with `transform: scale(1.42)` and origin 0 0.
- The notes box sits at `left 178u, top 26u`, 330u × 184u. It holds four notes at tops 8, 62, 124 and 154 with leader widths 58, 52, 44 and 44:
  - Each note is mono 500 `11u` uppercase, with an optional `<em>` in body type at `12.5u`, `--faint`.
  - Each leader is a 1px `--accent` line plus a 5u `--accent` square at its end.
  - The texts are `level`/`levelNote`, `mark`/`markNote`, `name`, and `bar`/`barNote`.

**`SkillsLegend`** is aria-hidden. It is `display: none` outside the pinned mode and `visibility: hidden` inside it until the scene reveals it at the final stop.
- Label: `.hud-label` in `--accent-ink`, `fillTemplate(plate.legend, { series: 7, mean: meanAll })`.
- Seven rows, 27u tall, on the grid `12u | 1fr | 34u | 210u`, with hairline rules: a swatch, the name (display 600 `15u`), the `pad2(count)` count in mono, and a decorative `LevelMeter` at the series mean.

- [ ] **Step 4: Write `SkillSeries.astro`, `SkillsCategoryBar.astro` and `SkillsHud.astro`**

**`SkillSeries`.** Props: `{ series: SkillSeries; plate: SkillsPlateCopy; label: string }`. Names are already localized by `groupSkills`. It renders `li#skills-series-<category>` with `accent-<accent>`, `data-series`, `data-category`, `data-pin-step={number}`, `data-vf-tag`, and `scroll-margin-top: var(--stuck-top)`.
- **Header:**
  - A `.hud-label` line with space-between: `fillTemplate(plate.series, { n: pad2(number), total: '07' })` on the left, and on the right `[data-series-range]`, which is `range`/`rangeRow` filled with `c0`/`c1` as `pad2` and is visible only when pinned.
  - `h3[data-series-title]`: `.font-display` 40px, line-height 1, tracking −0.035em, `--app-ink`, wrapping allowed.
  - Stats: `.hud-label` in `--muted`, reading `<b data-stat=count>{pad2}</b> {stats.count} · {stats.mean} <b data-stat=mean>{pad3}</b>% · {stats.peak} <b data-stat=peak>{pad3}</b>%`. The `<b>` elements are `--ink-strong`.
- `[data-series-cells]`: aria-hidden mini grid of flow `SkillElement`s. It shows only in swipe mode.
- **Rows:** `ol` of `li[data-row]`.
  - Grid `26px | 1fr | minmax(96px, 42%)` with a 10px column gap.
  - Height `var(--row-h, auto)`, min-height 38px outside the pinned mode.
  - Hairline top and bottom.
  - Contents: logo at 17px; the full name in `.font-display` stretch 108%, weight 580, 14px, line-height 1.12; then `<LevelMeter level label={name}>`.
- **Spectrum:** aria-hidden, hidden in swipe.
  - Label row: `plate.spectrum.label` and `[data-spectrum-label]` = `lines` filled with `distinct`, `low` and `peak`.
  - 54px plot with a `--line-strong` baseline, 7px ticks every 25% and 4px `--line` ticks every 5%.
  - One `i[data-spectrum-line]` per `spectrumLines` entry: 3px wide in `--app`, at `left: level%`, height `8 + 8·count` px, `transform-origin: 50% 100%`, labelled `<b>×n</b>` in mono 600 9px `--app-ink` when `n > 1`.
  - Axis labels `0 25 50 75 100` in mono 9px.

**`SkillsCategoryBar`.** A `nav[data-skills-bar][aria-label=plate.barLabel]`.
- `[data-bar-progress]`: aria-hidden, 2px `--accent` at top −1px, `transform: scaleX(0)`.
- Seven `button[data-series-button][aria-controls=skills-series-<category>]`, each holding:
  - an 8px `--app` swatch at opacity 0.35 (aria-hidden);
  - `pad2(n)` in mono 10px (aria-hidden);
  - the name in display 600 13px with ellipsis;
  - the count in mono 10px pushed right with `margin-left: auto` (aria-hidden);
  - an `.sr-only` `countLabel`.
- Buttons have a hairline left border.
- `[aria-current='step']`: `--ink-strong` on `--bg-raised`, the swatch at opacity 1 and `scale(1.25)`, and a 2px `--app` bottom line.
- Hover: `--bg-sunken`.

**`SkillsHud`** (aria-hidden).
- **Top bar:** 3 columns (`1fr auto 1fr`), hairline bottom, `--bg` background.
  - Left: `plate.label`.
  - Centre: `[data-skills-hint]` `scrollHint` in `--faint`.
  - Right: `[data-skills-readout]` in `--accent-ink`, tabular, `white-space: pre`, with `data-template=plate.readout`.
- **Ruler corner:** 30×24, `rulerCorner` in mono 9px.
- **X ruler:** 24px tall, starting 30px from the left. It holds the 15 `[data-ruler-label][data-col]` from `rulerMarks().columns`, the 19 ticks (1×6px, `--line-strong`) and the `[data-ruler-hl]` highlight (2px `--accent`).
- **Y ruler:** 30px wide. It holds the 6 labels from `rulerMarks().rows` ('*' for AI), the 8 ticks and its own highlight.
- Ruler labels are mono 10px `--faint`; `.is-on` makes them `--accent-ink` 700.
- **Viewfinder `[data-vf]`:**
  - `data-overview` is `viewfinder.overview` filled with count 57 and series 7. `data-all` is `viewfinder.all`.
  - 4 corners, 18×18 with 2px `--accent` arms.
  - The tag: `--accent` background, `#000` text, mono 600 10px, 0.14em tracking, padding 4px 7px, anchored by its right edge.
  - The scan line: 1px `--accent`, opacity 0.
- Every HUD element sits at `transform: translate3d(...)` positions written by JS. The whole HUD is `display: none` unless `[data-pinned]`.

- [ ] **Step 5: Rewrite `SkillsSection.astro` (container) and the layouts**

Build `series = groupSkills(profile.skills, locale)` and `meanAll = seriesStats(all levels).mean`, then fill the templates. Each series' `data-vf-tag` is `viewfinder.target` filled with `{ series: label, range }`. The structure, in DOM and reading order:

```
<Section id="skills" …aside={skills.subtitle}>
  div.skills[data-skills][data-pin-track] > div.skills__stage[data-pin-stage]
    SkillsHud
    div.skills__lens[data-skills-lens] > div.skills__cam[data-skills-cam]
      div.skills-intro[data-dimmable] (style --x --y --w from FURNITURE.intro):
        p.hud-label "{sectionIndex} — {ui.nav.skills}" · h2.heading-xl[data-reveal] RichText(accent indigo) · p.lead[data-reveal] description · p.hud-label meta
      aside.skills-note.accent-indigo[data-dimmable] (FURNITURE.note) — existing label/text, keep aria-labelledby
      SkillsSheet
    SkillsCategoryBar
    div.skills-panel[data-skills-panel] > ol.skills-panel__list[data-swipe-track][aria-label={skills.title}] > SkillSeries ×7
```

Layouts are scoped styles. Pinned-only rules use `:global([data-pinned])` selectors.
- **Swipe (`max-width: 63.999rem`):**
  - Intro and note flow inside `.section-pad`. The sheet, HUD and spectrum are `display: none`.
  - The bar is `position: sticky; top: var(--stuck-top)` on a `--bg` background, 44px tall, as a 7-column grid. Names are visually hidden but kept in the accessible name.
  - The track is `display: flex; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none`, with 24px inline padding and matching `scroll-padding-inline`.
  - Cards are `flex: 0 0 min(88%, 26rem); scroll-snap-align: start`, with a hairline border on `--bg-raised` and 20px 16px padding.
  - The mini grid wraps cells at `--u: 0.72px` and overlaps hairlines with −1px margins.
  - The range is hidden.
- **Static (`min-width: 64rem`, not pinned):**
  - `.skills__cam` is a grid: intro (≤36rem) and note (≤27rem) with `space-between` in the first row, and the sheet spanning the second row.
  - `.skills__lens { container-type: inline-size; overflow: clip }` sets `--u: calc(100cqi / 1736)`, so the sheet scales to the frame.
  - The bar sits in flow above the series grid, which is `repeat(auto-fill, minmax(17rem, 1fr))` with a 32px 28px gap.
  - Mini grid, range, legend and HUD are hidden.
- **No JS:** `html:not(.js-motion) [data-skills-bar] { display: none }`.
- **Pinned (`:global([data-pinned])`):**
  - `.skills__lens` is absolutely positioned at `inset: 0` with overflow hidden.
  - `.skills__cam` is absolute at 0,0, 1736×830px, `transform-origin: 0 0`, with `--u: 1px`.
  - Intro and note are `position: absolute` at `calc(var(--x) * 1px)` and friends. Overrides: h2 64px / 0.98 / −0.04em with no max-width; lead 15.5px / 1.5, max-width 520px; meta in `--accent-ink`; note padding 12px 16px 12px 18px, text 14px / 1.5, `min-height: 128px`.
  - The bar is absolute at the bottom, `--skills-bar-h: clamp(44px, 6svh, 54px)`, as a 7-column grid with a `--bg` background.
  - The panel is absolute:
    - `top: calc(var(--skills-hud-h) + 24px + 14px)`, `bottom: calc(var(--skills-bar-h) + 14px)`, `right: calc(18px + var(--skills-safe-right))`.
    - Width set by JS. `--bg-raised`, a hairline border without a bottom border, `.tick` corners, initial `clip-path: inset(0% 0% 0px 100%)`.
    - Series are stacked absolutely at `inset: 20px 22px auto`, `opacity: 0` and `pointer-events: none`, except `[data-active]`.
  - `--skills-hud-h: clamp(36px, 5svh, 44px)`.
- **`--skills-safe-right`:** register it with `@property` (`syntax: '<length>'`, `inherits: true`, `initial-value: 0px`). Under `html[data-ruler='on']`, set it to `max(0px, calc(var(--rail-pool-w, 60px) - max(0px, (100vw - var(--frame-max)) / 2)))`. The bar and the HUD readout also pad right by it.

Set `skills-motion.ts` to `export function initSkillsMotion(_: SkillsMotionOptions): Dispose { return noop; }`, with `SkillsMotionOptions { ready: Promise<void>; lenis: Lenis | null }`. Pass `lenis: smooth.lenis` in `client.ts`. Delete the three replaced files.

- [ ] **Step 6: Create the QA script `$QA/qa.mjs`**

Follow the CDP pattern of `$SCRATCH/proto-build/shoot.mjs`: spawn `google-chrome --headless=new` with a temp profile under `$SCRATCH`, talk over WebSocket, and capture `Runtime.exceptionThrown`, `consoleAPICalled` and `Log.entryAdded` errors.
- **CLI:** `node $QA/qa.mjs <width> <height> <name> [--locale=es] [--reduced] [--nojs] [--dark] [--full]`.
- **Emulation:**
  - `Emulation.setDeviceMetricsOverride`, mobile when width is under 1024.
  - `--reduced` and `--dark` go through `Emulation.setEmulatedMedia`.
  - `--nojs` uses `Emulation.setScriptExecutionDisabled` before navigating.
- **Load:** navigate to `http://localhost:4322/` (or `/es/`). Wait until `!document.documentElement.classList.contains('preloading')`, plus 1.5s (just 1.5s with `--nojs`).
- **Capture:** scroll `#skills` to the top with `window.scrollTo`, wait 1.8s, and save `$QA/<name>.png`. `--full` captures the section's full height with `captureBeyondViewport` and a clip at the section rect.
- **Report:** print the errors and exit 1 if there are any.

- [ ] **Step 7: Verify**

Run: `pnpm test && pnpm check && rg -n "SkillCell|skill-meters|initSkillMeters|data-skill-cell|allLabel" src`
Expected: tests and check green. The `rg` prints nothing.

Run: `pnpm astro dev status`, then:
- `node $QA/qa.mjs 1440 900 t9-nojs-1440 --nojs --full`
- `node $QA/qa.mjs 390 844 t9-nojs-390 --nojs --full`
- `node $QA/qa.mjs 1440 900 t9-reduced-1440 --reduced --full`
- `node $QA/qa.mjs 390 844 t9-swipe-390`

Expected: exit 0 for each.

Read the PNGs and check:
- Desktop static: intro and note, the scaled table with its key in the top gap matching `shot-a_0.png` composition (blocks, captions, colours, cell anatomy), and seven readable series lists with meters at their levels.
- Mobile: horizontal cards, each with a mini cell grid and full meters, with the first card snapped.
- No-JS: the bar is hidden.

---

### Task 10: Swipe and static controllers

**Files:**
- Create: `src/sections/skills/level-meter.ts`, `src/sections/skills/category-bar.ts`, `src/sections/skills/skills-swipe.ts`
- Modify: `src/sections/skills/skills-motion.ts`

**Interfaces:**
- Consumes: `bindSwipeTrack` (Task 7); `countTo`, `formatPadded` (Task 7); the Task 9 DOM contract; `MQ`, `EASE`, `ScrollTrigger`.
- Produces:
```ts
// level-meter.ts — needle sweep (transform/clip-path only) + readout count-up
export function sweepMeter(meter: HTMLElement, options?: { readonly delay?: number; readonly duration?: number }): gsap.core.Timeline; // default 1.15s, EASE.out
export function zeroMeter(meter: HTMLElement): void;
export function restoreMeter(meter: HTMLElement): void;   // writes pad3(level) back to the readout (gsap revert does not restore text)
// category-bar.ts
export interface CategoryBar { setActive(series: number): void; setProgress(value: number): void; readonly dispose: Dispose } // -1 = none; aria-current="step"
export function bindCategoryBar(bar: HTMLElement, onSelect: (series: number) => void): CategoryBar;
// skills-swipe.ts
export function initSkillsSwipe(root: HTMLElement, options: { readonly motion: boolean; readonly ready: Promise<void> }): Dispose;
// skills-motion.ts
export interface SkillsMotionOptions { readonly ready: Promise<void>; readonly lenis: Lenis | null }
export function initSkillsMotion(options: SkillsMotionOptions): Dispose;
```

- [ ] **Step 1: Implement `level-meter.ts` and `category-bar.ts`**

`sweepMeter` runs all of these over the same duration:
- fill `scaleX` from 0 to p;
- track `xPercent` from 0 to `p·100`;
- lit ticks `clipPath` from `inset(0% 100% 0% 0%)` to `inset(0% ${100 − p·100}% 0% 0%)`;
- `countTo(readout, level, { format: formatPadded(3) })`.

`zeroMeter` sets the start states and writes `000`. Callers undo it in two parts. `gsap.matchMedia` revert brings back the CSS levels. `restoreMeter` writes the readout text back, because a revert never restores text.

`bindCategoryBar`:
- wires button clicks to `onSelect(Number(dataset.seriesButton))`;
- `setActive` toggles `aria-current="step"`;
- `setProgress` writes `transform: scaleX(v)` on `[data-bar-progress]`;
- `dispose` removes the listeners and clears `aria-current` and the transform.

- [ ] **Step 2: Implement `initSkillsSwipe`**

1. Bind the track with `bindSwipeTrack(track, cards, onChange)`. `onChange(i)` calls `bar.setActive(i)`; when `motion`, it also sweeps the meters of card `i` the first time it is seen, with stagger 0.034s.
2. Set the bar's `onSelect(i)` to `swipe.scrollTo(i)`.
3. While in swipe mode, give the track `tabindex="0"`, so the scrollable region is keyboard reachable, and remove it on dispose.
4. Start with `bar.setActive(0)`.
5. When `motion`, zero every meter in one batch of writes at once. After `ready`, sweep card 0 once the track's ScrollTrigger reaches `top 85%` (`once: true`).
6. Dispose calls `restoreMeter` on every meter it zeroed.

- [ ] **Step 3: Rewrite `initSkillsMotion` (non-pinned branches)**

Use `gsap.matchMedia().add({ swipe: '(max-width: 63.999rem)', wide: '(min-width: 64rem)', pinned: MQ.pinned, motion: MQ.motion }, (ctx) => …)`:
- **`swipe`:** return `initSkillsSwipe(root, { motion, ready })`.
- **`wide && !pinned`:** `bindCategoryBar(bar, (i) => …)` scrolls to that series. Use `lenis.scrollTo(seriesEl, { offset: -stuckTop })` when Lenis exists, otherwise `seriesEl.scrollIntoView({ block: 'start' })`. Read `stuckTop` from `--stuck-top` through `getComputedStyle(document.documentElement)`.

Return `() => mm.revert()`. Task 11 adds the pinned mount.

- [ ] **Step 4: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs` with `--click=<series>`. In `--full` mode, this clicks `[data-series-button="<n>"]` through `Runtime.evaluate` and waits 1.5s before the shot.

Run:
- `node $QA/qa.mjs 390 844 t10-swipe-card4 --click=3`
- `node $QA/qa.mjs 1440 900 t10-reduced-jump --reduced --click=4`

Expected: exit 0.
- Mobile: the track shows card 4 (DevOps & Testing), and bar segment 04 has the underline.
- Reduced: the DevOps & Testing series sits right under the stuck eyebrow.

---

### Task 11: Pinned camera, HUD and intro

**Files:**
- Create: `src/sections/skills/skills-camera.ts`, `src/sections/skills/skills-scene.ts`
- Modify: `src/sections/skills/skills-motion.ts` (mount the pin)

**Interfaces:**
- Consumes: `mountPinnedSection`, `PinnedControls`, `PinnedScene` (Task 8); `stopPoses`, `flyPath`, `cameraLeg`, `displayedStop`, `stopTarget`, `toScreen`, `skillsStepWeights`, `STOP_COUNT` (Task 5); `cameraLenses`, `panelWidth`, `camReadout`, `barProgress`, `viewfinderRect` (Task 6); `rulerMarks`, `seriesRange` (Task 4); `bindCategoryBar` (Task 10); `replayDecode`, `settleDecode`, `countTo` (Task 7); `fillTemplate` (Task 1); `EASE`.
- Produces:
```ts
export interface CameraFrame { readonly stop: number; readonly position: number; readonly target: Rect } // displayed stop, continuous stop (from + (to−from)·eased), viewfinder rect in stage px
export interface SkillsCamera { measure(): void; render(position: StepPosition): CameraFrame; readonly scan: { p: number; a: number }; redraw(): void; readonly dispose: Dispose }
export function createSkillsCamera(root: HTMLElement): SkillsCamera;
export function createSkillsScene(root: HTMLElement, controls: PinnedControls, options: { readonly ready: Promise<void> }): PinnedScene;
```

- [ ] **Step 1: Implement `createSkillsCamera`**

**`measure()`:**
1. Read the stage `clientWidth` and `clientHeight`.
2. Read the chrome:
   - `top` = HUD bar height + x-ruler height;
   - `bottom` = bar height;
   - `left` = y-ruler width;
   - `right` = `parseFloat(getComputedStyle(stage).getPropertyValue('--skills-safe-right'))`.
3. Set the panel width with `panelWidth`.
4. Compute `lenses`, `poses = stopPoses(lenses)` and `flights[k] = flyPath(poses[k], poses[k+1], stage)`.
5. Then `redraw()`.

**`render(position)`:**
- **Camera:**
  - `leg = cameraLeg(position, STOP_COUNT)`.
  - Eased `e = EASE.inOut(leg.t)`.
  - The pose is `poses[from]` at rest and `flights[from](e)` in flight.
  - At rest, write `translate(tx px, ty px) scale(s)` with `will-change: auto`. In flight, write `translate3d(…) scale(s)` with `will-change: transform`. This keeps text crisp at rest.
- **Viewfinder:**
  - `R = viewfinderRect(toScreen(stopTarget(from), pose), toScreen(stopTarget(to), pose), leg.t)`.
  - Corners: pad 10, arm 18. tl at `(x0−10, y0−10)`, tr at `(x1+10−18, y0−10)`, bl at `(x0−10, y1+10−18)`, br at `(x1+10−18, y1+10−18)`.
  - The tag anchor sits at `(x1+10, y0−10−24)`.
  - The scan, when `scan.a > 0.001`: `translate3d(lerp(x0, x1, scan.p), y0) scale(2, y1−y0)` with `opacity: scan.a`.
- **Rulers:** labels and ticks translate along their axis to `t + s·at`. The highlights cover R: `scaleX(x1−x0)` and `scaleY(y1−y0)`.
- **Readout:** `fillTemplate(template, camReadout(pose, stop 1–7 ? lenses.series : lenses.full, poses[0].s))`, written only when it changes.

Return `{ stop: displayedStop(leg), position: from + (to − from)·e, target: R }`.

`dispose` removes every inline `transform`, `opacity` and `will-change` it wrote, and empties the readout.

- [ ] **Step 2: Implement `createSkillsScene` (camera part)**

**State.** Use `const bar = bindCategoryBar(barEl, (i) => controls.scrollToStep(i + 1))` and `let active = -1`.

**`render`:** draw the frame, call `bar.setProgress(barProgress(frame.position))`, and call `activate(frame.stop)` when the stop changes.

**`activate(stop)`:**
- For series stops 1–7 (index `k = stop − 1`), tween over 0.6s with `EASE.out` and `overwrite: 'auto'`:
  - `[data-block]` opacity: 1 for the active block, 0.13 for the others;
  - `[data-caption]`: 1 / 0.22;
  - `[data-dimmable]`: 0.14, or 0.4 when the active series is AI.
- At stops 0 and 8, everything returns to 1.
- **Ruler highlight:** labels within `seriesRange` get `.is-on`. For AI, only row 6 does.
- **Viewfinder tag:** `replayDecode(tag, text, { duration: 0.6 })` with `data-overview`, the series' `data-vf-tag`, or `data-all`.
- **Bar:** `bar.setActive(k or −1)`.
- **Hint:** `[data-skills-hint]` opacity 1 only at stop 0, 0.3s.

**Intro.** Write the start states at mount:
- lens `scale: 1.06`;
- cells `opacity: 0, y: 12`;
- captions, `[data-dimmable]`, ruler labels and ticks, viewfinder corners and tag at `opacity: 0`.

Build a paused timeline:
- 0s: lens to scale 1 over 1.8s, `EASE.out`.
- 0.1s: cells to `opacity 1, y 0` over 0.7s, `EASE.out`. Each cell's stagger is `(x/1736)·0.55 + (y/830)·0.35`. At the same delay, `countTo(z, level)` and the fill `scaleX` 0 → level over 0.9s.
- 0.2s: rulers fade over 0.4s, stagger 0.02.
- 0.45s: captions and dimmables fade over 0.6s, stagger 0.04.
- 0.8s: viewfinder corners and tag fade over 0.3s, stagger 0.05. The tag also decodes over 0.8s.

After `ready`, start it with `ScrollTrigger.create({ trigger: track, start: 'top 78%', once: true, onEnter: () => intro.play() })`. If `render` sees the pin start while the intro is still under progress 1, use `intro.timeScale(2.2).play()`.

**`measure` / `dispose`:**
- `measure` calls `camera.measure()`.
- `dispose`: `camera.dispose()`, `bar.dispose()`, `settleDecode(tag)`, kill the intro, and write every `[data-cell-z]` text back to its `data-level`. Everything set through `gsap.set` inside the matchMedia context reverts automatically, but counted text does not.

**Performance.** Ruler and viewfinder elements get `will-change: transform` only under `[data-pin-active]`, through CSS from Task 9.

- [ ] **Step 3: Mount the pin in `initSkillsMotion`**

Add `mountPinnedSection({ track, stage, weights: skillsStepWeights(series rows per card), lenis, stepVh: SKILLS_STEP_VH, scene: (controls) => createSkillsScene(root, controls, { ready }) })`. Define `export const SKILLS_STEP_VH = 48;` in the skills pinned module. That brings the total pinned length to about 380vh, the scroll length of the prototype the owner approved; the shared default of 80vh would make it about 635vh, which works against the goal of a shorter section. Tune it by feel during QA, keeping the total between 350 and 450vh. to the returned `combine([...])`. Also call `void fontsReady().then(requestRefresh)`.

- [ ] **Step 4: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs`:
- `--step=<n>`: `n = 0` scrolls to the track top minus `--stuck-top`. Otherwise it clicks `[data-series-button="<n−1>"]`, or for `n = 8` scrolls to the track bottom minus the viewport, then waits 2.2s.

Run each at 1440×900:
- `node $QA/qa.mjs 1440 900 t11-s0 --step=0`
- `node $QA/qa.mjs 1440 900 t11-s1 --step=1`
- `node $QA/qa.mjs 1440 900 t11-s4 --step=4`
- `node $QA/qa.mjs 1440 900 t11-s7 --step=7`
- `node $QA/qa.mjs 1440 900 t11-s8 --step=8`

Expected: exit 0, no console errors. Compare:
- `t11-s0` with `shot-a_0.png`: the whole table, rulers 01–15 and 1–5 plus `*`, the tag "Plate · 57 elements · 7 series", and `ZOOM 1.00×`.
- `t11-s1` with `shot-a_1.png`, camera framing only (the panel is Task 12): Frontend framed left of the panel area, the others dimmed, rulers 03–07 and 3–5 highlighted, `ZOOM` about 1.80×, bar segment 01 on.

Then check that the nav still marks Skills: at steps 0, 4 and 8, `document.querySelector('.site-nav a[aria-current="location"]')?.hash === '#skills'`. Add this as `--assert-nav` and print `nav ok`.

---

### Task 12: Pinned side panel, legend and sheet re-plot

**Files:**
- Create: `src/sections/skills/skills-panel.ts`
- Modify: `src/sections/skills/skills-scene.ts`

**Interfaces:**
- Consumes: `panelFit`, `SPECTRUM_HEIGHT` (Task 6); `sweepMeter`, `zeroMeter` (Task 10); `replayDecode`, `settleDecode`, `countTo`, `formatPadded` (Task 7); `SkillsCamera.scan` / `redraw` (Task 11).
- Produces:
```ts
export interface SkillsPanel { measure(): void; show(series: number): number; readonly dispose: Dispose } // -1 closes; returns d0, the delay its row animations start at
export function createSkillsPanel(root: HTMLElement): SkillsPanel;
```

- [ ] **Step 1: Implement `createSkillsPanel`**

**`measure()`.** For each series, compute:
- `available` = panel height − 20 (top) − 18 (bottom);
- `header` = header `offsetHeight` + 18;
- `{ rowHeight, spectrum } = panelFit(available, header, rows)`.

Then write `--row-h` on the series and show or hide its spectrum (`display`). Store `B[k]` = panel height − (20 + header + rows·rowHeight + (spectrum ? SPECTRUM_HEIGHT + 18 : 0)), floored at 0, and re-apply the active clip.

**`show(k)`:**
- **Opening** (from closed): tween `clipPath` from `inset(0% 0% B px 100%)` to `inset(0% 0% B px 0%)` over 0.85s, `EASE.inOut`. Here `d0 = 0.32`.
- **Switching:** tween `clipPath` to the new B over 0.7s, `EASE.inOut`. Here `d0 = 0.14`.
- **Closing** (`k = −1`): tween to `inset(0% 0% B px 100%)` over 0.6s, `EASE.inOut`.
- **Outgoing series:** opacity 0, y −10 over 0.26s, `EASE.in`. Drop its `data-active`.
- **Incoming series** (opacity 1, y 0, `data-active`):
  - `replayDecode` the series index and range over 0.5s, the title over 0.75s, and the spectrum label over 0.6s.
  - Counts: `countTo` the count with `formatPadded(2)` over 0.6s, and mean and peak with `formatPadded(3)` over 1s.
  - Rows `clipPath` from `inset(0% 100% 0% 0%)` to `inset(0% 0% 0% 0%)` over 0.62s, `EASE.inOut`, stagger 0.034, delay d0.
  - `sweepMeter(row meter, { delay: d0 + 0.18 + i·0.034 })`.
  - Spectrum lines `scaleY` from 0 to 1 over 0.8s, `EASE.out`, stagger 0.05, delay d0 + 0.3.

The panel never gets `aria-live`. **`dispose`:**
- `settleDecode` every decoded element.
- Write the `[data-stat]` texts back to the values read at mount.
- `restoreMeter` every swept meter.
- Clear the inline `clip-path`, `opacity`, `transform` and `--row-h`.

- [ ] **Step 2: Wire the panel into the scene**

**`activate(stop)`:**
- Call `d0 = panel.show(stop 1–7 ? stop − 1 : −1)`.
- **Series stops:**
  - Re-plot the active block's cells: `countTo([data-cell-z], level)` and fill `scaleX` 0 → level, both over 1.1s with delay `d0 + 0.18 + i·0.034`.
  - Run the scan timeline (`onUpdate: camera.redraw`):
    - `scan.a` → 0.9 over 0.15s at d0 + 0.1;
    - `scan.p` 0 → 1 over 1.0s, `EASE.inOut`, at d0 + 0.1;
    - `scan.a` → 0 over 0.3s at d0 + 0.9.
- **Entering stop 8:**
  - The key fades out (`autoAlpha 0`, 0.35s, `EASE.in`) and the legend shows.
  - Legend rows `clipPath` from `inset(0% 100% 0% 0%)` to `inset(0% 0% 0% 0%)` over 0.7s, `EASE.inOut`, stagger 0.05, delay 0.25.
  - Legend meters sweep with delay `0.45 + i·0.05`.
- **Leaving stop 8:** the legend fades (0.3s, `EASE.in`) and the key fades in (0.5s, `EASE.out`, delay 0.15).
- **Row hover:** hovering a panel row (`mouseenter` / `mouseleave`) toggles `.is-hot` on the row and on its `[data-cell="<index>"]`.
- `measure` also calls `panel.measure()`.

- [ ] **Step 3: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Run at 1440×900: `--step=1` (as `t12-s1`), `--step=4` (`t12-s4`) and `--step=8` (`t12-s8`). Run at 1280×800: `--step=0` (`t12-1280-s0`) and `--step=1` (`t12-1280-s1`). Expected: exit 0.

Compare:
- `t12-s1` with `shot-a_1.png`:
  - The panel reads "Series 01 / 07 · C03–07 · R3–5", then "Frontend", then "15 elements · mean 087% · peak 095%".
  - 15 rows with full names ("Redux Toolkit", "styled-components") and meters.
  - The spectrum shows "5 lines · 75–95".
- `t12-s8` with `shot-a_8.png`: the legend replaces the key and reads "mean level 79%".
- At 1280: neither the panel nor the readout sits under the rail (60px strip, right edge).

---

### Task 13: Full QA pass

**Files:**
- Modify: `$QA/qa.mjs` (probes). There are no source changes unless a check fails. A failure is fixed in the task that owns the code, followed by a re-run of that task's verification.

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Add the probes to `qa.mjs`**

**`--probe=jump`:**
1. Start one viewport above the pin.
2. Dispatch `Input.dispatchMouseEvent` `mouseWheel` events (`deltaY: 120`, every 16ms) until one viewport past the pin end.
3. In the page, log `scrollY`, `stage.getBoundingClientRect().top` and `performance.now()` on every rAF.
4. Fail on any frame where `|ΔstageTop| > |ΔscrollY| + 1`.
5. Print the frame-time p95 and max.

**`--probe=modes`:**
1. At step 4, switch to 1440×650, wait 1s, and assert:
   - there is no `[data-pinned]`;
   - `[data-skills-cam]` and every `[data-series]` have an empty `style.transform` and `style.opacity`;
   - `--pin-length` is unset.
2. Switch back to 1440×900, wait 1.5s, and assert that `[data-pinned]` is back and the bar's `aria-current` button matches the scroll position.
3. Repeat the round trip with `prefers-reduced-motion: reduce` toggled.

**`--probe=enter`:**
1. Load `/#resume` and wait.
2. Wheel up until the pin's middle and assert:
   - every `[data-cell]` has computed opacity > 0.1 inside the active block;
   - `[data-skills-panel]`'s `clip-path` does not end in `100%)`.
3. Call `Page.reload`, wait, and assert the same.

**`--probe=a11y`:** use `Accessibility.getFullAXTree`.
- Exactly 57 nodes have role `meter`, and the set of their names equals the 57 full names. "Redux Toolkit" is present; "RTL" and "Redux TK" are absent.
- No node is `aria-live`.
- Tab focus reaches `[data-series-button="2"]`. `Enter` then makes stop 3 active within 2s.

**`--assert-nav`** (from Task 11) also checks the language switch: clicking the nav's Skills link lands with `stage.top` within ±2px of `--stuck-top` and the readout at `ZOOM 1.00×`.

**`--probe=deeplink`:** Skills now adds about 6 viewports of height above Projects, so project deep links must be rechecked.
1. Load `/#project-<first slug>`, taking the slug from `[data-project-open]` on the page.
2. Assert `html.sheet-open` within 5s.
3. After closing the sheet, assert the Projects section is in view.

- [ ] **Step 2: Run the matrix**

| Run | Expected |
|---|---|
| 1440×900 en: `--step=0,1,4,7,8`, `--probe=jump`, `--probe=a11y`, `--assert-nav` | matches the prototype shots; no jump; 57 meters; nav ok |
| 1280×800 en: `--step=0,1` | clear of the rail |
| 1280×700 en and es: `--step=1,2,4,6` | every row visible, no clipped name or title, the Spanish note inside its box (Review Focus 1) |
| 1440×900 es: `--step=0,8`, `--assert-nav` | Spanish HUD labels; the curtain and anchors work |
| 1440×900 en and es: `--probe=deeplink` | the project sheet opens from the hash |
| 1440×900 `--dark`: `--step=1`; 390×844 `--dark` | contrast holds (Review Focus 5) |
| 1440×900: `--probe=modes`, `--probe=enter` | Review Focus 2 and 3 pass |
| 1440×900 `--reduced --full`, `--nojs --full`; 390×844 en and es, `--nojs` | static and swipe complete |

Expected: every run exits 0, with no console errors or exceptions. Jump-probe frame time p95 ≤ 20ms (headless; report the numbers).

- [ ] **Step 3: Verify the build gates and the dirty tree**

Run: `pnpm test && pnpm check`. Expected: green.

Run: `git -C $REPO status --short > $QA/git-status-after.txt && diff $QA/git-status-before.txt $QA/git-status-after.txt`
Expected: only these lines differ:
- the skills, shared, i18n, `client.ts` and `global.css` paths listed in this plan;
- the three deletions (`SkillCell.astro`, `skill-meters.ts`, `skill-meters.test.ts`);
- the new `docs/superpowers/plans` file.

No pre-existing entry has disappeared.
