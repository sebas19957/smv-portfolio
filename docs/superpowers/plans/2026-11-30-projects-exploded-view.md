# Featured Projects Exploded View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 22-card Projects grid with 11 product steps. On desktop the section pins: each product assembles as an axonometric exploded view (plates drop in stacked, then separate along Z with leader lines and decoded callouts) while a left column reads the product and its selected part. On mobile it becomes CSS swipe cards. Without JS, with reduced motion or on short desktop heights it is a static list of products with all their parts.

**Architecture:** Server-rendered Astro markup is complete on its own, and CSS alone gives the static, swipe and no-JS layouts. Pure, unit-tested modules own the grouping, the step weights, the deep-link lookup, the plate list, the axonometric geometry and the assemble schedule. A server-only view model joins data, copy and media. Thin DOM controllers (Dispose pattern, `gsap.matchMedia()`) add tabs, the rail, swipe tracking and the pinned scene through the shared `mountPinnedSection`. Every tween created after mount belongs to one detached `gsap.context` per pinned scene. Localized strings reach the client only as `data-*` attributes.

**Tech Stack:** Astro 7 (`astro:assets` `Picture`/`getImage`), TypeScript 6, GSAP 3.15 (ScrollTrigger, ScrambleText, SplitText, CustomEase), Lenis 1.3 (on `gsap.ticker`), Vitest 5 (+ happy-dom per file), headless Chrome over CDP for QA.

**Spec:** `docs/superpowers/specs/2026-11-30-pinned-sections-redesign-design.md`. The sections that apply are "Shared architecture", "Featured Projects: exploded view", "Resolved after builder review" items 1, 2, 3, 4 and 6, and "Testing". The visual reference is prototype A in `.superpowers/brainstorm/188119-1796051069/content/projects.html` (`buildA`, CSS block "A — EXPLODED VIEW"), with assets `projects-*`. It is throwaway, and every value it contributes is copied into this plan. Its screenshots are `$SCRATCH/proto/projects/shot-a1-worktracesearch-1440.png` (a 3-part product exploded), `shot-a2-explode-transition-1440.png` (product handoff), `shot-a3-payremember-api-selected-1440.png` (4 parts, part 3 selected) and `shot-a5-synthkeys-1280.png` (single-part product with extra plates). Where the spec states a rule, the spec wins: the assemble takes at most 1.2s (the prototype's takes about 2.5s), part order is data order (the prototype re-sorts parts by layer), and nothing is dropped (the prototype caps chips at 5).

Paths used below:
- `$REPO` = `/home/smosquera/Documentos/personal-projects/smv-portfolio-2`
- `$SCRATCH` = `/tmp/claude-1028801625/-home-smosquera-Documentos-personal-projects-smv-portfolio-2/62471972-d87f-4359-b5de-2000bf0e8a96/scratchpad`
- `$QA` = `$SCRATCH/qa/projects` (screenshots, patches, hashes and the QA script)

**Depends on the Resume unit** (it runs first): `src/shared/motion/detached-context.ts` exports `detachedContext(scope)` and `ownIn(ctx)`, which returns `own: (build: () => void) => void` (`ctx.ignore(() => ctx.add(build))`); `pinned.css` defines `--pin-safe-right`; `sections.test.ts` has module-scope `leaves`/`holes` helpers; a shared `lerp`/`clamp` module exists (find it with `rg -n "export (const|function) (lerp|clamp)\b" src/shared`); swipe layout stubs for happy-dom live in a shared test-utils file (find it with `fd test-utils src`). Never add a local copy of any of these.

## Global Constraints

- **Content:** do not summarize, shorten or drop any content. All 22 parts keep their title, summary, team note, card chips (`cardChips`), "View details" sheet (`data-project-open=<slug>`) and every link (`live` → Demo, `site` → Website, `repo` → Code). The intro and confidentiality copy stay. New text is limited to HUD/UI labels.
- **Copy files:** every new label goes into `src/i18n/types.ts`, `content/en.ts` and `content/es.ts`. Code, comments, identifiers and English UI copy are in English. Spanish appears only in `es.ts`. `projects.ts` (data) does not change.
- **Product and part names:** the product name is its lead part's `title` (data order), base and accent word on two lines. A tab shows `pad2(k+1)` and `detail.parts[part]`, plus the part's full title as `.sr-only` text, so repeated labels (Pay Remember has two "Backend" parts) stay distinct for screen readers. Each part panel shows its full title in an `h4`. Accent words use `.accent-word` (`--app-ink`), which already passes 3:1 in both themes.
- **Visual language:** paper and ink, 1px hairlines, crosshair ticks, mono HUD labels that decode, numbers that roll, one accent per part, no radius, no shadows. Plate edges use `color-mix(in srgb, var(--ink) 9%/19%, var(--bg))`, never the prototype's hard-coded greys, so dark mode works.
- **Mode gates:**
  - Pinned only when `MQ.pinned` matches (desktop, motion allowed, at least 1024×700).
  - Desktop without the pin is static: every part listed, no tabs.
  - Under 64rem it is swipe, through CSS scroll-snap alone, with or without JS. With JS the cards get part tabs.
- **Pin mechanism:** reuse `mountPinnedSection` and `pinned.css` unchanged. Never use the ScrollTrigger `pin`, never snap, never change Lenis settings. Rail ticks, the Next button and deep links go through `controls.scrollToStep`, behind the scene's jump gate. They never set progress.
- **Assemble:** at most `ASSEMBLE_MAX = 1.2` seconds from the step change to the last callout settled, the handoff delay included, for every plate count. It is time-based, not scrubbed. A further step change interrupts it: the timeline is killed and the exit starts from the current values.
- **Lifecycle:**
  - Every controller returns a `Dispose` and uses `gsap.matchMedia()`.
  - Each pinned scene owns ONE `detachedContext(root)`, created outside the matchMedia context, and `own = ownIn(ctx)`. Every tween, SplitText and ScrollTrigger created at mount or later (ScrollTrigger callbacks, clicks, `tl.call`) is built inside `own(…)`.
  - `dispose` kills the ticker callback and listeners, reverts the context, `clearProps` every element it touched, removes every attribute, class and custom property it wrote, removes plate image `src`/`srcset`, and writes back every text it changed (meta, callouts, footer, odometer, angle readout).
  - A mode switch leaves the section's markup identical to a clean static load. The Task 10 dispose test and the Task 12 `--probe=modes` assert this.
- **Decode targets:** each holds a single text node. `replayDecode(el, text, …)` always gets an explicit `text`. Never tween anything else on a decode target: fade its wrapper instead.
- **GSAP gotchas carried over:**
  - Use `overwrite: true` wherever the last change must win: plate re-layout, origin, tab indicator, odometer, part swap, callout highlight. `overwrite: 'auto'` does not kill a tween still in its delay.
  - Each plate has separate proxies for `z` and opacity, and the scene has separate proxies for the origin and the annotation fade, so `overwrite: true` on one family never kills another.
  - `ctx.add(fn)` calls `fn(ctx)`: wrap functions that take an optional parameter in an arrow function.
  - Never tween transforms on an element that is `display: none` in the current mode.
- **3D:** `transform-style: preserve-3d` is set only on `[data-xv-axo]` and `[data-xv-plate]`. Plate opacity is written on the plate's face and edges, never on `[data-xv-plate]`, the axo or anything between them (opacity flattens a 3D context). The per-frame render reads no layout and writes a property only when its string changed.
- **Client bundle:**
  - Client modules never import `src/i18n/index.ts`, `content/*`, `projects.ts` or `project-media.ts`.
  - They import `src/i18n/template.ts`, type-only `src/i18n/types.ts`, the pure projects modules (`projects-model.ts`, `plates.ts`, `exploded-geometry.ts`, `assemble.ts`) and shared motion only.
  - Strings reach the client as `data-*` attributes.
- **DOM hooks:** every new hook is `data-xv-*`. The global scroll rail owns `data-rail*` and the sheet owns `data-sheet-*`/`data-detail-*`; never reuse them. Queries are scoped to the root or to a product, for example `[data-xv-product="2"] [data-xv-tab]`.
- **Accessibility:**
  - All content stays in the DOM in reading order: heading block, rail, products (name, tabs, panels).
  - Inactive products are hidden with `opacity` only (plus `pointer-events: none`), never `visibility` or `display`. Their decorative scene layer may be `visibility: hidden` while idle.
  - Inside a bound tablist the unselected part panels are `visibility: hidden` (the WAI-ARIA tabs pattern). Static and no-JS show every panel and no tablist.
  - Plates, leader lines, callouts, floor, gizmo, HUD, odometer and the footer readouts are `aria-hidden`. Plates and callouts are not buttons; clicking them is a pointer shortcut for the tab.
  - Tabs, rail ticks, Next, "View details" and links are real `<button>`s/`<a>`s. Rail ticks and Next are `disabled` in the server HTML and enabled by JS, which owns their enabled state in one place.
  - There are no live regions.
- **Performance:** animate only `transform`, `opacity` and `clip-path`. The accent change on part selection is an instant class swap. `will-change` applies only under `[data-pin-active]` and only to the shown products. Plate images load per step (current plus next); flat covers use native `loading="lazy"`.
- **`--stuck-top` is a `calc()` string:** never `parseFloat` it. Lenis `scrollTo(el)` and `scrollIntoView` already honour `scroll-margin-top: var(--stuck-top)`.
- **Tests:**
  - Strict TDD for pure logic: write the failing test, watch it fail, then implement.
  - Never assert exact equality on a derived float: use `toBeCloseTo`.
  - `pnpm test` and `pnpm check` must stay green.
  - DOM and visual work is verified by happy-dom tests and QA in `$QA`.
- **No commits, no pushes, no staging:** the owner has not asked for any. Every task ends with a verification step.
- **Dirty tree:** the working tree holds uncommitted work. Never revert, reformat or restage unrelated files, and never run a formatter over the repo. Before deleting or rewriting a dirty or untracked file, save it to `$QA/pre/` and its diff to `$QA/pre-projects.patch`.
- **Shell:** use `rg`/`fd`/`eza` in commands. `bat` and `sd` are not installed, so read files with the Read tool. Never use `cat`/`grep`/`find`/`ls`/`sed`. `rg` exits 1 on no match: run "expect no output" checks as their own command.
- **Dev server:** it runs at `http://localhost:4322`. Check it with `pnpm astro dev status`. If it is down, start it with `pnpm astro dev --background`, and never start a second one.
- **Viewports to check:** 1440×900, 1280×800, 1280×700 (pinned); 1440×650 (static with JS); 1000×800, 390×844, 320×700 (swipe); reduced motion and no-JS.

## Review Focus

1. **Short desktop heights in Spanish, on the busiest product** (1280×700, `/es/`, Pay Remember: 4 tabs including "App móvil", the longest summaries, 6 chips, View details plus a Website link). The tab strip wraps instead of overflowing, the indicator follows the wrapped row, and nothing in the info column is clipped or sits under the odometer. Pinned by: the Task 10 and Task 12 `--probe=fit` runs at 1280×700 in en and es.
2. **Fast scrolling and long rail jumps across products.** A wheel burst through five products, or a rail jump from 01 to 11, must end with exactly one active product, fully assembled within 1.2s of the last change, with no plate left sunk or transparent and no intermediate product flashing during a jump. Pinned by: Task 9 `interrupts the assemble` test, Task 10 `holds the shown product during a jump` test, and Task 10 `--probe=rapid` and `--probe=assemble`.
3. **Deep links in every mode, and bad hashes.** `#project-pay-remember-admin-api` in pinned, static, swipe and reduced motion, in both locales, lands on that product with part 4 selected, then opens the sheet; closing it keeps the scroll and the selection. A malformed hash (`#project-%E0%A4%A`) or an unknown slug never throws or blocks the boot. Pinned by: Task 11 `deep-link.test.ts` and `project-sheet.test.ts` additions, and Task 11 `--probe=deeplink` and `--probe=sheet`.
4. **Mode switches mid-pin.** The window drops under 700px tall or 64rem wide, or reduced motion toggles, at product 3 with part 2 selected. The page falls back with no leftover transform, opacity, clip-path, `data-xv-active`, `data-xv-shown`, swapped accent class, split line, plate `src`, `--xv-pw` or enabled Next button, and comes back with one product shown. Pinned by: the Task 10 dispose test (with the outer matchMedia revert) and Task 12 `--probe=modes`.
5. **Keyboard focus into hidden products and parts.** Tab from product 1's last link reaches product 2's selected tab, and the page jumps to that step; arrow keys move between tabs and select; focus never lands on an invisible element; closing a sheet returns focus to its "View details" button without moving the page. Pinned by: Task 8 `part-tabs` keyboard tests and Task 12 `--probe=a11y` and `--probe=sheet`.

---

## File structure

| File | Responsibility |
|---|---|
| `src/i18n/types.ts`, `content/en.ts`, `content/es.ts` | `ProjectsCopy.exploded` labels; `ProjectsCopy.filters` removed (Task 7) |
| `src/sections/projects/projects-model.ts` (+test) | Pure, client-safe: grouping, step weights, slug lookup, jump gate, image steps, tab keys |
| `src/sections/projects/plates.ts` (+test) | Pure, client-safe: plate kinds per part, single-part extras, key tech, plate ↔ part |
| `src/sections/projects/exploded-geometry.ts` (+test) | Pure: plate size, collapsed/exploded Z, origin, projection, leader lines, callouts, tilt |
| `src/sections/projects/assemble.ts` (+test) | Pure: every enter/exit/select timing and `assembleSchedule` (≤ 1.2s) |
| `src/sections/projects/projects-view.ts` (+test) | Pure, server-only: entries + copy + media → `ProductView[]` |
| `src/sections/projects/*.astro` | `ProjectsSection` (container); `PartMedia`, `ProductName` (atoms); `PartTabs`, `PartPanel`, `ProjectsRail`, `ProjectsHud`, `ProjectsFooter`, `ProjectsOdometer`, `ExplodedFloor`, `ExplodedPlate` (molecules); `ExplodedScene`, `ProductCard` (organisms) |
| `src/sections/projects/projects.fixture.ts` | Test support: trimmed markup builder and layout stubs (Tasks 8–10) |
| `src/sections/projects/part-tabs.ts`, `projects-rail.ts`, `projects-swipe.ts`, `plate-images.ts`, `product-stage.ts`, `projects-scene.ts`, `projects-motion.ts` (+tests) | DOM controllers |
| `src/features/project-sheet/deep-link.ts` (+test) | Pure: `#project-<slug>` parsing shared by the sheet and the section |
| `src/shared/lib/swipe-track.ts` (+test) | Adds `scrollTo(index, { immediate })` |
| `src/sections/projects/ProjectStackCover.astro` | Centred grid inset; dead `.project:hover` rules removed |
| Delete: `ProjectCard.astro`, `src/features/collection-filter/` (3 files) | Replaced; nothing else uses the filter |

---

### Task 1: Exploded-view copy

**Files:**
- Modify: `src/i18n/types.ts` (`ProjectsCopy` ~302), `src/i18n/content/en.ts` and `es.ts` (`projects` ~224)
- Test: `src/i18n/sections.test.ts` (append one `describe`)

**Interfaces:**
- Produces:
```ts
export interface ProjectsExplodedCopy {
  readonly hud: { readonly view: string; readonly angle: string; readonly hint: string };
  readonly footer: { readonly hint: string; readonly next: string; readonly nextLabel: string; readonly end: string };
  readonly counter: string;                                         // label under "/ 11"
  readonly parts: { readonly one: string; readonly many: string };  // product meta count
  readonly partsLabel: string;                                      // tablist aria-label
  readonly railLabel: string;                                       // rail nav aria-label
  readonly plates: { readonly stack: string; readonly spec: string; readonly base: string; readonly logos: string; readonly screens: string };
  readonly spec: { readonly kind: string; readonly part: string; readonly category: string; readonly links: string };
}
// ProjectsCopy gains: readonly exploded: ProjectsExplodedCopy;
```

- [ ] **Step 0: Snapshot the dirty tree with content hashes** (Task 12 compares against them)

Run, each separately:
- `mkdir -p $QA/pre`
- `git -C $REPO status --short > $QA/git-status-before.txt`
- `git -C $REPO diff --stat > $QA/git-diffstat-before.txt`
- `fd -t f . $REPO/src -X sha1sum | sort -k2 > $QA/hashes-before.txt`

Expected: three files written and nothing printed.

- [ ] **Step 1: Write the failing test** (append to `sections.test.ts`)

```ts
describe('projects exploded copy', () => {
  const PLACEHOLDERS: Record<string, string[]> = {
    '.hud.angle': ['{ax}', '{az}'], '.footer.nextLabel': ['{name}'], '.parts.one': ['{count}'], '.parts.many': ['{count}'],
    '.partsLabel': ['{name}'], '.plates.logos': ['{count}'], '.plates.screens': ['{count}'],
  };
  it('fills every label in every locale with the same keys', () => {
    const [first, ...rest] = LOCALES.map((locale) => leaves(getContent(locale).copy.projects.exploded));
    for (const list of rest) expect(list.map(([path]) => path)).toEqual(first.map(([path]) => path));
    for (const locale of LOCALES) for (const [path, text] of leaves(getContent(locale).copy.projects.exploded)) expect(text.trim(), `${locale}${path}`).not.toBe('');
  });
  it('keeps the agreed placeholders', () => {
    for (const locale of LOCALES) {
      const copy = Object.fromEntries(leaves(getContent(locale).copy.projects.exploded));
      for (const [path, expected] of Object.entries(PLACEHOLDERS)) expect(holes(copy[path]), `${locale}${path}`).toEqual(expected);
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/i18n/sections.test.ts`. Expected: FAIL, because `projects.exploded` is undefined.

- [ ] **Step 3: Add the type and the copy**

| key | en | es |
|---|---|---|
| hud.view / angle / hint | `Exploded view` / `AXO {ax}° / {az}°` / `Scroll ↓ next product` | `Vista explosionada` / `AXO {ax}° / {az}°` / `Desplázate ↓ siguiente producto` |
| footer.hint / next | `Tabs or plates switch part` / `Next` | `Pestañas o capas cambian la parte` / `Siguiente` |
| footer.nextLabel / end | `Next: {name}` / `End of section` | `Siguiente: {name}` / `Fin de la sección` |
| counter | `Products` | `Productos` |
| parts.one / many | `{count} part` / `{count} parts` | `{count} parte` / `{count} partes` |
| partsLabel / railLabel | `Parts of {name}` / `Products` | `Partes de {name}` / `Productos` |
| plates.stack / spec / base | `Stack` / `Spec` / `Base` | `Stack` / `Ficha` / `Base` |
| plates.logos / screens | `{count} logos` / `{count} screens` | `{count} logos` / `{count} pantallas` |
| spec.kind / part / category / links | `Kind` / `Part` / `Category` / `Links` | `Tipo` / `Parte` / `Categoría` / `Enlaces` |

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/i18n/sections.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: all green; astro check reports 0 errors (existing warnings only).

---

### Task 2: Projects model

**Files:**
- Create: `src/sections/projects/projects-model.ts`, `src/sections/projects/projects-model.test.ts`

**Interfaces:**
- Produces (no runtime imports; client-safe):
```ts
export function groupByProduct<T extends { readonly product: string }>(entries: readonly T[]): T[][]; // first-appearance order, data order inside
export const PART_WEIGHT = { base: 1, perExtraPart: 0.15 } as const;
export function projectStepWeights(partCounts: readonly number[]): number[];   // RangeError on [] or a count < 1
export interface PartLocation { readonly product: number; readonly part: number }
export function locateSlug(slugs: readonly (readonly string[])[], slug: string): PartLocation | null;
export interface GatedStep { readonly step: number; readonly pending: number | null }
export function gatedStep(located: number, shown: number, pending: number | null): GatedStep;  // holds `shown` until a jump reaches `pending`
export function stepsToLoad(step: number, direction: 1 | -1, count: number): number[];       // [step, step + direction] inside 0…count−1
export function tabKeyTarget(key: string, index: number, count: number): number | null;       // horizontal tablist keys
```

- [ ] **Step 1: Write the failing test** (`projects-model.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { PROJECTS } from '../../i18n/content/projects';
import { gatedStep, groupByProduct, locateSlug, projectStepWeights, stepsToLoad, tabKeyTarget } from './projects-model';

const GROUPS = groupByProduct(PROJECTS);
const SLUGS = GROUPS.map((group) => group.map((entry) => entry.slug));

describe('groupByProduct', () => {
  it('groups the 22 entries into 11 products, in first-appearance and data order', () => {
    expect(GROUPS.map((group) => group[0].product)).toEqual([
      'worktracesearch', 'vaultypass', 'pay-remember', 'daylo', 'synthkeys', 'mundial',
      'media-center', 'web-remember', 'informporcinos', 'aldental-orders', 'monthly-reports',
    ]);
    expect(GROUPS.map((group) => group.length)).toEqual([3, 2, 4, 2, 1, 2, 2, 2, 1, 2, 1]);
    expect(SLUGS[2]).toEqual(['pay-remember', 'pay-remember-api', 'pay-remember-admin', 'pay-remember-admin-api']);
  });
  it('keeps interleaved entries with their product', () => {
    const rows = [{ product: 'a', id: 1 }, { product: 'b', id: 2 }, { product: 'a', id: 3 }];
    expect(groupByProduct(rows).map((group) => group.map((row) => row.id))).toEqual([[1, 3], [2]]);
    expect(groupByProduct([])).toEqual([]);
  });
});

describe('projectStepWeights', () => {
  it('gives each extra part a little more scroll', () => {
    expect(projectStepWeights([3, 2, 4, 2, 1, 2, 2, 2, 1, 2, 1]).map((w) => +w.toFixed(2))).toEqual([1.3, 1.15, 1.45, 1.15, 1, 1.15, 1.15, 1.15, 1, 1.15, 1]);
  });
  it.each([[[]], [[2, 0]], [[1, -1]]])('rejects %j', (counts) => expect(() => projectStepWeights(counts)).toThrow(RangeError));
});

describe('locateSlug', () => {
  it.each([
    ['worktracesearch', { product: 0, part: 0 }], ['worktracesearch-workers', { product: 0, part: 2 }],
    ['pay-remember-admin-api', { product: 2, part: 3 }], ['monthly-reports-api', { product: 10, part: 0 }],
  ])('%s', (slug, location) => expect(locateSlug(SLUGS, slug)).toEqual(location));
  it.each(['nope', '', 'project-daylo'])('returns null for %j', (slug) => expect(locateSlug(SLUGS, slug)).toBeNull());
});

describe('gatedStep', () => {
  it('follows the scroll without a jump', () => expect(gatedStep(3, 1, null)).toEqual({ step: 3, pending: null }));
  it('holds the shown product until the jump target is reached', () => {
    expect(gatedStep(3, 1, 6)).toEqual({ step: 1, pending: 6 });
    expect(gatedStep(6, 1, 6)).toEqual({ step: 6, pending: null });
    expect(gatedStep(2, -1, 4)).toEqual({ step: -1, pending: 4 });
  });
});

describe('stepsToLoad', () => {
  it.each([[0, 1, [0, 1]], [10, 1, [10]], [5, -1, [5, 4]], [0, -1, [0]]] as const)('step %i dir %i', (step, dir, expected) => {
    expect(stepsToLoad(step, dir, 11)).toEqual(expected);
  });
});

describe('tabKeyTarget', () => {
  it.each([
    ['ArrowRight', 0, 1], ['ArrowRight', 3, 0], ['ArrowLeft', 0, 3], ['ArrowLeft', 2, 1], ['Home', 2, 0], ['End', 0, 3],
    ['ArrowDown', 1, null], ['Enter', 1, null],
  ] as const)('%s from %i', (key, index, expected) => expect(tabKeyTarget(key, index, 4)).toBe(expected));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/projects/projects-model.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `projects-model.ts`**

- `groupByProduct`: one `Map<string, T[]>` in insertion order.
- `projectStepWeights`: `base + perExtraPart · (n − 1)`; reject non-integer or < 1 counts too.
- `gatedStep`: `pending === null || located === pending` → `{ step: located, pending: null }`; otherwise `{ step: shown, pending }`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/projects/projects-model.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 3: Plates

**Files:**
- Create: `src/sections/projects/plates.ts`, `src/sections/projects/plates.test.ts`

**Interfaces:**
- Consumes: types `ProjectKind`, `TechChip`, `TechId`.
- Produces (type-only imports; client-safe):
```ts
export type PlateKind = 'cover' | 'phones' | 'stack' | 'placeholder' | 'spec' | 'base';
export interface PartFacts { readonly kind: ProjectKind; readonly hasCover: boolean }
export interface PlateSpec { readonly kind: PlateKind; readonly part: number; readonly extra: boolean }  // extras belong to part 0
export const PHONE_SCREENS_MAX = 3;
export const LANGUAGE_TECHS: ReadonlySet<TechId>;   // typescript javascript python dart kotlin php html css nodejs
export function partPlateKind(part: PartFacts): PlateKind;
export function platesOf(parts: readonly PartFacts[]): PlateSpec[];   // RangeError on []
export function keyTech(chips: readonly TechChip[]): string;        // callout sub line
export function plateForPart(plateParts: readonly number[], part: number): number;   // first plate of the part
```

- [ ] **Step 1: Write the failing test** (`plates.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { keyTech, partPlateKind, plateForPart, platesOf } from './plates';

const web = { kind: 'web', hasCover: true } as const;
const api = { kind: 'backend', hasCover: true } as const;
const app = { kind: 'mobile', hasCover: true } as const;
const shape = (plates: ReturnType<typeof platesOf>) => plates.map((p) => `${p.kind}:${p.part}${p.extra ? '+' : ''}`);

describe('partPlateKind', () => {
  it.each([
    [api, 'stack'], [{ kind: 'backend', hasCover: false }, 'stack'], [web, 'cover'], [{ kind: 'web', hasCover: false }, 'placeholder'],
    [app, 'phones'], [{ kind: 'mobile', hasCover: false }, 'placeholder'],
  ] as const)('%j → %s', (part, kind) => expect(partPlateKind(part)).toBe(kind));
});

describe('platesOf', () => {
  it('gives every part one plate, in part order', () => {
    expect(shape(platesOf([app, api, web, api]))).toEqual(['phones:0', 'stack:1', 'cover:2', 'stack:3']);
  });
  it('fills a single web part out with a stack and a spec plate', () => {
    expect(shape(platesOf([web]))).toEqual(['cover:0', 'stack:0+', 'spec:0+']);
  });
  it('fills a single backend part out with a spec and a base plate', () => {
    expect(shape(platesOf([api]))).toEqual(['stack:0', 'spec:0+', 'base:0+']);
  });
  it('rejects a product without parts', () => expect(() => platesOf([])).toThrow(RangeError));
});

describe('keyTech', () => {
  it('names the first chip that is not a language', () => {
    expect(keyTech([{ label: 'TypeScript', tech: 'typescript' }, { label: 'Next.js 16', tech: 'nextjs' }])).toBe('Next.js 16');
    expect(keyTech([{ label: 'Python 3.14', tech: 'python' }, { label: 'Custom lib' }])).toBe('Custom lib');
  });
  it('falls back to the first chip, then to nothing', () => {
    expect(keyTech([{ label: 'Dart', tech: 'dart' }, { label: 'Kotlin', tech: 'kotlin' }])).toBe('Dart');
    expect(keyTech([])).toBe('');
  });
});

describe('plateForPart', () => {
  it('finds the plate of a part; extras never shadow part 0', () => {
    expect(plateForPart([0, 1, 2, 3], 2)).toBe(2);
    expect(plateForPart([0, 0, 0], 0)).toBe(0);
    expect(plateForPart([0, 1], 5)).toBe(-1);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/projects/plates.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `plates.ts`** (prototype `platesOf`)

- `partPlateKind`: backend → `stack`; no cover → `placeholder`; mobile → `phones`; otherwise `cover`.
- `platesOf`: one plate per part. With exactly one part: add `stack` (extra) unless the part's plate is already `stack`, then `spec` (extra), then `base` (extra) while there are fewer than 3 plates.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/projects/plates.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 4: Exploded geometry

**Files:**
- Create: `src/sections/projects/exploded-geometry.ts`, `src/sections/projects/exploded-geometry.test.ts`

**Interfaces:**
- Produces (prototype A values; angles in radians at runtime, degrees in the constants):
```ts
export const AXO = { tilt: 56, turn: -36, thickness: 8, ratio: 0.625 } as const;          // rotateX, rotateZ (deg); plate depth / width
export const FIT = { side: 230, vertical: 250, min: 260, max: 470 } as const;             // plate width fit to the stage (px)
export const SPREAD = { margin: 96, clear: 30, gap: 165, minGap: 40, maxGap: 125, shift: 92, collapse: 3 } as const;
export const TILT = { scroll: 12, pointerTurn: 5, pointerTilt: 4, rate: 3.2, floorRate: 7, maxDt: 0.064 } as const;
export interface Size { readonly width: number; readonly height: number }
export interface Point { readonly x: number; readonly y: number }
export interface Angles { readonly tilt: number; readonly turn: number }                   // radians
export const REST: Angles;                                                                  // AXO in radians
export interface PlateSize { readonly width: number; readonly height: number; readonly rise: number }  // rise: on-screen depth of the footprint
export function plateSize(stage: Size): PlateSize;
export function collapsedZ(count: number): number[];                                        // top plate first
export function explodedZ(count: number, selected: number, stageHeight: number, rise: number): number[];
export function sceneOrigin(zs: readonly number[], stage: Size): Point;
export interface PlateOutline { readonly left: Point; readonly front: Point; readonly right: Point }   // footprint corners at z 0, from the plate centre
export function plateOutline(plate: Pick<PlateSize, 'width' | 'height'>, angles: Angles): PlateOutline;
export interface Segment { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }
export function leaderLines(zs: readonly number[], outline: PlateOutline, origin: Point, tilt: number): Segment[];   // per gap: left, front, right
export interface Callout { readonly dot: Point; readonly line: Segment; readonly box: Point }
export function callouts(zs: readonly number[], outline: PlateOutline, origin: Point, tilt: number): Callout[];
export function tiltTarget(progress: number, pointer: Point | null): Angles;               // pointer normalised 0–1
export function approach(current: number, target: number, dt: number, rate: number): number;
export function angleReadout(angles: Angles): { readonly ax: number; readonly az: number };   // whole degrees, az positive
```

- [ ] **Step 1: Write the failing test** (`exploded-geometry.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import {
  REST, angleReadout, approach, callouts, collapsedZ, explodedZ, leaderLines, plateOutline, plateSize, sceneOrigin, tiltTarget,
} from './exploded-geometry';

const STAGE = { width: 760, height: 620 };
const PLATE = plateSize(STAGE);
const DEG = Math.PI / 180;
const close = (got: readonly number[], want: readonly number[]) => {
  expect(got).toHaveLength(want.length);
  got.forEach((v, i) => expect(v, `#${i}`).toBeCloseTo(want[i], 1));
};

describe('plateSize', () => {
  it('fits a 0.625 plate to the stage, clamped to 260–470px', () => {
    expect([PLATE.width, PLATE.height]).toEqual([303, 189]);
    expect(PLATE.rise).toBeCloseTo(185.26, 1);
    expect([plateSize({ width: 1600, height: 1200 }).width, plateSize({ width: 1600, height: 1200 }).height]).toEqual([470, 294]);
    expect([plateSize({ width: 500, height: 400 }).width, plateSize({ width: 500, height: 400 }).height]).toEqual([260, 163]);
  });
});

describe('collapsedZ / explodedZ', () => {
  it('stacks the plates 11px apart, top plate first', () => {
    expect(collapsedZ(3)).toEqual([22, 11, 0]);
    expect(collapsedZ(1)).toEqual([0]);
  });
  it('spreads evenly, capped at 165px, when the top plate is selected', () => {
    close(explodedZ(3, 0, 620, PLATE.rise), [330, 165, 0]);
    close(explodedZ(4, 0, 620, PLATE.rise), [400.59, 267.06, 133.53, 0]);
    close(explodedZ(2, 0, 620, PLATE.rise), [165, 0]);
    close(explodedZ(1, 0, 620, PLATE.rise), [0]);
  });
  it('opens the gap above a selected plate so all of it shows', () => {
    close(explodedZ(3, 1, 620, PLATE.rise), [392.66, 125, 0]);
    close(explodedZ(3, 2, 620, PLATE.rise), [392.66, 267.66, 0]);
    close(explodedZ(4, 2, 620, PLATE.rise), [400.59, 334.12, 66.47, 0]);
    close(explodedZ(2, 1, 620, PLATE.rise), [267.66, 0]);
  });
});

describe('sceneOrigin', () => {
  it('centres the stack vertically, shifted left for the callouts', () => {
    const o = sceneOrigin([330, 165, 0], STAGE);
    expect(o.x).toBeCloseTo(288, 6);
    expect(o.y).toBeCloseTo(443.48, 1);
  });
});

describe('plateOutline / leaderLines / callouts', () => {
  const outline = plateOutline(PLATE, REST);
  const origin = sceneOrigin([330, 165, 0], STAGE);
  it('projects the footprint corners', () => {
    close([outline.left.x, outline.left.y, outline.front.x, outline.front.y, outline.right.x, outline.right.y], [-178.11, 7.04, -67.02, 92.55, 178.11, -7.04]);
  });
  it('draws three vertical leaders per gap, from the lower plate to the underside of the upper one', () => {
    const lines = leaderLines([330, 165, 0], outline, origin, REST.tilt);
    expect(lines).toHaveLength(6);
    for (const l of lines) expect(l.x1).toBeCloseTo(l.x2, 9);
    close([lines[0].x1, lines[0].y1, lines[0].y2], [109.89, 313.73, 183.57]);
  });
  it('anchors each callout at the right corner of its plate', () => {
    const [top] = callouts([330, 165, 0], outline, origin, REST.tilt);
    close([top.dot.x, top.dot.y, top.line.x1, top.line.x2, top.box.x, top.box.y], [466.11, 162.85, 469.11, 496.11, 496.11, 147.85]);
  });
});

describe('tilt', () => {
  const deg = (a: { tilt: number; turn: number }) => [a.tilt / DEG, a.turn / DEG];
  it('turns ±6° with the scroll and follows the pointer', () => {
    close(deg(tiltTarget(0.5, null)), [56, -36]);
    close(deg(tiltTarget(0, null)), [56, -42]);
    close(deg(tiltTarget(1, { x: 1, y: 0 })), [58, -27.5]);
  });
  it('approaches its target exponentially, with frame time capped', () => {
    expect(approach(0, 1, 1 / 60, 3.2)).toBeCloseTo(0.0519, 4);
    expect(approach(0, 1, 1, 3.2)).toBeCloseTo(0.1852, 4);
  });
  it('reads the angles back in whole degrees', () => {
    expect(angleReadout(REST)).toEqual({ ax: 56, az: 36 });
    expect(angleReadout({ tilt: 58.4 * DEG, turn: -27.6 * DEG })).toEqual({ ax: 58, az: 28 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/projects/exploded-geometry.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `exploded-geometry.ts`** (prototype `layout`, `zLayout`, `center`, `renderScene`)

With `sx = sin(tilt)`, `cx = cos(tilt)`, `sz = sin(turn)`, `cz = cos(turn)` and `T = AXO.thickness`:
- **`plateSize`** (rest angles, `a = |turn|`): `kW = cos a + ratio·sin a`, `kH = (sin a + ratio·cos a)·cos(tilt)`. `width = round(clamp(min((W − side)/kW, (H − vertical)/(2·kH)), min, max))`, `height = round(width·ratio)`, `rise = width·kH`.
- **`collapsedZ(n)[k]`** = `(n − 1 − k)·(T + collapse)`.
- **`explodedZ`**:
  - `span = max(0, (H − margin − rise)/sx − T)` and `need = (rise + clear)/sx + T`.
  - `selected ≤ 0`: every gap is `min(gap, span/(n − 1))`.
  - Otherwise the gap above the selected plate is `need`, and every other gap is `clamp((span − need)/(n − 2), minGap, maxGap)` (none when `n = 2`).
  - `z[n−1] = 0` and `z[k−1] = z[k] + gaps[k]`. One plate gives `[0]`.
- **`sceneOrigin`**: `x = W/2 − shift`, `y = H/2 + ((z[0] + z[n−1] − T)·sx)/2`.
- **Projection** of a footprint point `(px, py)` at height `z`: `x = px·cz − py·sz`, `y = (px·sz + py·cz)·cx − z·sx`. `plateOutline` takes the four corners `(±w/2, ±h/2)`: `left` has the smallest x, `right` the largest x, `front` the largest y.
- **`leaderLines`**: for each gap `i`, at `left`, `front`, `right`: `x = origin.x + c.x`, `y1 = origin.y + c.y − z[i+1]·sx`, `y2 = origin.y + c.y − (z[i] − T)·sx`.
- **`callouts`**: `dot = (origin.x + right.x, origin.y + right.y − z·sx)`, `line` from `dot.x + 3` to `dot.x + 30` at `dot.y`, `box = (dot.x + 30, dot.y − 15)`.
- **`tiltTarget`**: `turn = REST.turn + (progress − 0.5)·scroll° + (pointer ? (x − 0.5)·pointerTurn° : 0)`, `tilt = REST.tilt + (pointer ? (y − 0.5)·(−pointerTilt°) : 0)`.
- **`approach`**: `current + (target − current)·(1 − exp(−min(dt, maxDt)·rate))`.
- Use the shared `clamp` (see "Depends on").

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/projects/exploded-geometry.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 5: Assemble schedule

**Files:**
- Create: `src/sections/projects/assemble.ts`, `src/sections/projects/assemble.test.ts`

**Interfaces:**
- Produces (seconds; every timing the scene and the stage use lives here):
```ts
export const ASSEMBLE_MAX = 1.2;
export const HANDOFF = 0.12;                                                   // enter delay while the previous product leaves
export const DROP = { lift: 640, duration: 0.45, stagger: 0.04, fade: 0.18 } as const;   // z from collapsed + dir·lift; EASE.out
export const GATHER = 0.35;                                                    // origin to the collapsed stack; EASE.out
export const EXPLODE = { at: 0.3, duration: 0.55 } as const;                   // starts at + (n−1)·DROP.stagger; EASE.inOut
export const CORNERS = { delay: 0.15, duration: 0.35, spread: 0.06 } as const; // after explode start; rotation 90→0, scale 0→1, EASE.out
export const ANNOTATE = { delay: 0.2, duration: 0.25 } as const;               // leaders and callouts fade in; ease none
export const CALLOUTS = { delay: 0.2, stagger: 0.03, tag: 0.3, subDelay: 0.05, sub: 0.3 } as const;   // decodes
export const INFO = {
  meta: { at: 0.04, duration: 0.45 }, name: { at: 0.06, duration: 0.6, spread: 0.08 }, tabs: { at: 0.16, duration: 0.45, spread: 0.12 },
  indicator: { at: 0.5, duration: 0.25 }, summary: { at: 0.22, duration: 0.6, spread: 0.2 }, chips: { at: 0.34, duration: 0.4, spread: 0.15 },
  actions: { at: 0.4, duration: 0.45 }, odometer: { at: 0, duration: 0.7, digit: 0.07 }, footer: { at: 0.05, duration: 0.45 },
} as const;
export const EXIT = { annotate: 0.15, collapse: 0.3, sinkAt: 0.22, sink: 0.32, sinkLift: 680, sinkStagger: 0.02, fadeAt: 0.5, fade: 0.12, infoAt: 0.04, info: 0.2, lines: 0.3 } as const;
export const SELECT = { duration: 0.7 } as const;                              // plate re-layout and origin; EASE.inOut
export const SWAP = { out: 0.3, at: 0.3, in: 0.6, spread: 0.2, chipsAt: 0.38, chips: 0.4 } as const;  // part panel crossfade
export interface AssembleSchedule {
  readonly start: number;                  // 0, or HANDOFF
  readonly drops: readonly number[];       // per plate, top plate first
  readonly explodeAt: number;
  readonly calloutAt: readonly number[];   // per plate
  readonly end: number;                    // last write of the plates, the callouts and the info column
}
export function assembleSchedule(plates: number, direction: 1 | -1, handoff: boolean): AssembleSchedule;  // RangeError if plates < 1
```

- [ ] **Step 1: Write the failing test** (`assemble.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { ASSEMBLE_MAX, assembleSchedule } from './assemble';

const close = (got: readonly number[], want: readonly number[]) => got.forEach((v, i) => expect(v, `#${i}`).toBeCloseTo(want[i], 9));

describe('assembleSchedule', () => {
  it('drops the bottom plate first when scrolling down, the top one first when scrolling up', () => {
    close(assembleSchedule(3, 1, false).drops, [0.08, 0.04, 0]);
    close(assembleSchedule(3, -1, true).drops, [0.12, 0.16, 0.2]);
  });
  it('explodes after the last drop starts, then decodes the callouts top to bottom', () => {
    const s = assembleSchedule(4, 1, true);
    expect(s.explodeAt).toBeCloseTo(0.54, 9);
    close(s.calloutAt, [0.74, 0.77, 0.8, 0.83]);
    expect(s.end).toBeCloseTo(1.18, 9);
  });
  it('is bound by the info column for small stacks', () => {
    expect(assembleSchedule(3, 1, false).end).toBeCloseTo(1.02, 9);
    expect(assembleSchedule(3, -1, true).end).toBeCloseTo(1.14, 9);
  });
  it.each([1, 2, 3, 4])('never takes longer than 1.2s with %i plates, handoff included', (plates) => {
    for (const direction of [1, -1] as const) for (const handoff of [false, true]) {
      expect(assembleSchedule(plates, direction, handoff).end).toBeLessThanOrEqual(ASSEMBLE_MAX + 1e-9);
    }
  });
  it('rejects an empty stack', () => expect(() => assembleSchedule(0, 1, false)).toThrow(RangeError));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/projects/assemble.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `assembleSchedule`**

- `drops[i] = start + (direction > 0 ? n − 1 − i : i)·DROP.stagger`.
- `explodeAt = start + EXPLODE.at + (n − 1)·DROP.stagger`; `calloutAt[j] = explodeAt + CALLOUTS.delay + j·CALLOUTS.stagger`.
- `end = max(explodeAt + EXPLODE.duration, explodeAt + CORNERS.delay + CORNERS.duration + CORNERS.spread, explodeAt + ANNOTATE.delay + ANNOTATE.duration, calloutAt[n−1] + CALLOUTS.subDelay + CALLOUTS.sub, start + max over INFO of at + duration + (spread ?? digit ?? 0))`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/projects/assemble.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 6: Projects view model

**Files:**
- Create: `src/sections/projects/projects-view.ts`, `src/sections/projects/projects-view.test.ts`

**Interfaces:**
- Consumes: `groupByProduct` (Task 2); `platesOf`, `partPlateKind`, `keyTech`, `PHONE_SCREENS_MAX`, `PlateSpec` (Task 3); `cardChips`, `stackLogos` (`project-stack.ts`); `projectMedia`, `detailShots`, `ProjectMedia`, `ProjectShot` (`project-media.ts`); `fillTemplate`; `PortfolioContent`, `ProjectEntry` and related types.
- Produces (server-only; imported by Astro components, never by client code):
```ts
export interface PartLink { readonly href: string; readonly label: string }
export interface PartView {
  readonly slug: string; readonly number: number;            // 1-based inside the product
  readonly accent: AccentKey; readonly kind: ProjectKind; readonly label: string;   // detail.parts[part]
  readonly title: ProjectText['title']; readonly titleText: string;               // soft hyphens stripped
  readonly summary: string; readonly team: string | null;
  readonly chips: readonly TechChip[]; readonly links: readonly PartLink[];      // live → demo, site → site, repo → code
  readonly media: ProjectMedia; readonly coverAlt: string;                         // `${titleText} — ${caption}` or titleText
  readonly coverBackdrop?: string;
  readonly logos: readonly TechId[];                                               // stackLogos(entry)
  readonly screens: readonly ProjectShot[];                                        // mobile: detailShots(...).slice(0, 3); else []
}
export interface PlateView extends PlateSpec {
  readonly accent: AccentKey; readonly tag: string; readonly sub: string; readonly dims: string;
  readonly rows: readonly { readonly label: string; readonly value: string }[];   // spec plate only, else []
}
export interface ProductView {
  readonly key: string; readonly number: number; readonly accent: AccentKey;      // lead part's accent
  readonly name: ProjectText['title']; readonly nameText: string;                  // lead part's title
  readonly category: ProjectCategory; readonly meta: string;                       // 'Personal — 3 parts'
  readonly parts: readonly PartView[]; readonly plates: readonly PlateView[];
}
export function buildProjectsView(entries: readonly ProjectEntry[], content: PortfolioContent): ProductView[];
```

- [ ] **Step 1: Write the failing test** (`projects-view.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { getContent } from '../../i18n';
import { PROJECTS } from '../../i18n/content/projects';
import { buildProjectsView } from './projects-view';

const EN = buildProjectsView(PROJECTS, getContent('en'));
const ES = buildProjectsView(PROJECTS, getContent('es'));

describe('buildProjectsView', () => {
  it('keeps every entry exactly once, grouped into 11 products', () => {
    expect(EN.flatMap((p) => p.parts.map((part) => part.slug))).toEqual(PROJECTS.map((e) => e.slug));
    expect(EN.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
  it('names each product after its lead part', () => {
    expect(EN[0].name).toEqual({ base: 'Work­Trace­Search ', accent: 'Web' });
    expect(EN[0].nameText).toBe('WorkTraceSearch Web');
    expect(EN[3].name).toEqual({ base: '', accent: 'Daylo' });
    expect(ES[5].nameText).toBe('Mundial 2026 Pronósticos');
  });
  it('writes the category and the part count', () => {
    expect([EN[0].meta, EN[10].meta, ES[0].meta]).toEqual(['Personal — 3 parts', 'Work — 1 part', 'Personal — 3 partes']);
  });
  it('builds the plates of every product', () => {
    expect(EN.map((p) => p.plates.map((plate) => plate.kind).join(' '))).toEqual([
      'cover stack stack', 'cover stack', 'phones stack cover stack', 'phones stack', 'cover stack spec', 'cover stack',
      'cover stack', 'cover stack', 'cover stack spec', 'cover stack', 'stack spec base',
    ]);
    expect(EN[0].plates.map((plate) => [plate.tag, plate.sub])).toEqual([['Frontend', 'Next.js 16'], ['Backend', 'FastAPI'], ['Workers', 'Celery']]);
    expect(EN[10].plates.map((plate) => plate.tag)).toEqual(['Backend', 'Spec', 'Base']);
    expect(EN[10].plates[2].sub).toBe('SMV / MONTHLY-REPORTS');
  });
  it('lists the spec plate rows from existing data only', () => {
    expect(EN[4].plates[2].rows.map((r) => [r.label, r.value])).toEqual([['Kind', 'Web'], ['Part', 'Full stack'], ['Category', 'Personal'], ['Links', 'Demo']]);
    expect(EN[10].plates[1].rows.map((r) => r.value)).toEqual(['Backend', 'Backend', 'Work', '—']);
  });
  it('gives the mobile parts three screens', () => {
    expect([EN[2].parts[0].screens.length, EN[3].parts[0].screens.length]).toEqual([3, 3]);
    expect(EN[2].plates[0].dims).toBe('3 screens');
  });
  it('carries links, team notes and chips unchanged', () => {
    expect(EN.flatMap((p) => p.parts).filter((part) => part.links.length).map((part) => part.slug)).toEqual(['pay-remember', 'synthkeys', 'web-remember', 'informporcinos']);
    expect(EN[4].parts[0].links).toEqual([{ href: 'https://synthkeys.shop/', label: 'Demo' }]);
    expect(EN[4].parts[0].team).toBe('Built in a two-person team');
    expect(EN[0].parts[1].chips[0]).toEqual({ label: 'Python 3.14', tech: 'python' });
  });
  it('fails loudly when the parts of a product disagree on the category', () => {
    const [a, b] = PROJECTS;
    expect(() => buildProjectsView([a, { ...b, category: 'work' }], getContent('en'))).toThrow(/worktracesearch/);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/projects/projects-view.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `buildProjectsView`**

- Copy: `copy.projects` (`detail.parts`, `detail.kinds`, `detail.team`, `categoryShort`, `demoLabel`/`siteLabel`/`codeLabel`, `exploded`).
- `meta = `${categoryShort[category]} — ${fillTemplate(n === 1 ? parts.one : parts.many, { count: n })}``.
- Part plates: `tag = label`, `sub = keyTech(chips)`. `dims`: cover → `${w}×${h}` of the cover image; phones → `plates.screens` with the screen count; stack → `plates.logos` with the logo count; placeholder → `—`.
- Extras: stack → tag `plates.stack`, sub and dims `plates.logos`; spec → tag `plates.spec`, sub `categoryShort`, dims `1 : 1`, rows `spec.kind` → `detail.kinds[kind]`, `spec.part` → `detail.parts[part]`, `spec.category` → `categoryShort`, `spec.links` → link labels joined by ` · ` or `—`; base → tag `plates.base`, sub `SMV / ${key.toUpperCase()}`, dims `—`.
- `hasCover` for `platesOf` is `Boolean(media.cover)`, or `screens.length > 0` for mobile parts.
- `coverAlt` and `titleText` strip `­`, as `ProjectsSection` does today.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/projects/projects-view.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 7: Static markup and layouts (no-JS, static, swipe)

**Files:**
- Create: `src/sections/projects/PartMedia.astro`, `ProductName.astro`, `PartTabs.astro`, `PartPanel.astro`, `ProjectsRail.astro`, `ProjectsHud.astro`, `ProjectsFooter.astro`, `ProjectsOdometer.astro`, `ExplodedFloor.astro`, `ExplodedPlate.astro`, `ExplodedScene.astro`, `ProductCard.astro`, `projects-motion.ts` (stub); `$QA/qa.mjs`
- Rewrite: `src/sections/projects/ProjectsSection.astro`
- Modify: `src/sections/projects/ProjectStackCover.astro` (grid `inset: 10px 0`; delete both `:global(.project:hover)` rules); `src/i18n/types.ts`, `en.ts`, `es.ts` (remove `ProjectsCopy.filters`); `src/app/client.ts` (drop `initCollectionFilters`, add `initProjectsMotion`); `src/styles/global.css` (drop the collection-filter import)
- Delete: `src/sections/projects/ProjectCard.astro`; `src/features/collection-filter/FilterBar.astro`, `collection-filter.ts`, `collection-filter.css`

**Interfaces:**
- Consumes: `buildProjectsView` and the view types (Task 6); `copy.projects.exploded` (Task 1); `fillTemplate`, `pad2`, `sectionIndex`; `Section`, `RichText`, `TechChip`, `MediaPlaceholder`, `Icon`, `ProjectStackCover`, `SECTION_ACCENTS`; `getImage`, `Picture`.
- Produces: the DOM contract below, and
```ts
// projects-motion.ts (stub until Task 8)
export interface ProjectsMotionOptions { readonly ready: Promise<void>; readonly lenis: Lenis | null }
export interface ProjectsMotion { readonly dispose: Dispose; reveal(slug: string | null): Promise<void> }
export function initProjectsMotion(options: ProjectsMotionOptions): ProjectsMotion;   // stub: { dispose: noop, reveal: () => Promise.resolve() }
```

| Selector | Where / meaning |
|---|---|
| `div.xv[data-xv][data-pin-track]` > `div.xv__stage[data-pin-stage]` | Track after the heading block; stage is its first in-flow child (no track padding or border). Root data: `data-xv-angle` (`hud.angle`), `data-xv-next-label` (`footer.nextLabel`), `data-xv-end` (`footer.end`) |
| `header[data-xv-hud]` (aria-hidden) | `b` (section index), `[data-xv-hud-text]` ×3 (nav label, `hud.view`, `hud.hint`), `[data-xv-angle-readout]` (`AXO 56° / 36°`) |
| `div[data-xv-floor]` (aria-hidden) | `[data-xv-grid]`; `svg[data-xv-gizmo]` with `line[data-xv-axis=x\|y\|z]`, `text[data-xv-axis-label=x\|y\|z]` |
| `div[data-xv-odo]` (aria-hidden) | `[data-xv-odo-col]` ×2, each ten `span`s 0–9; `/ 11` and `counter` |
| `nav[data-xv-rail][aria-label]` | `i[data-xv-rail-fill]` (aria-hidden); `ol > li > button[data-xv-tick=i][disabled]` holding `span` `pad2(i+1)` and `span.xv-rail__name` (product name), so its name is `01 WorkTraceSearch Web`. JS writes `aria-current="step"` and `data-xv-done` |
| `ol.xv-products[data-swipe-track][aria-label]` > `li[data-xv-product=i][data-pin-step=i][data-xv-name].accent-<lead>` | One product. `data-xv-name` = `nameText`. JS writes `data-xv-active`, `data-xv-shown` and swaps the accent class |
| product head | `p[data-xv-index]` (`03 / 11`); `p.hud-label[data-xv-meta-row]` > `i.xv-sq` + `span[data-xv-meta]`; `h3[data-xv-title]` > `span[data-xv-line]` > `span[data-xv-line-in]` (base line only when non-empty, then the accent line) |
| tabs | `div[data-xv-tabs][role=tablist][aria-label]` > `button[data-xv-tab=k][role=tab][id][aria-controls][aria-selected][tabindex][data-xv-label]` (`n`, `i.xv-sq`, label, `.sr-only` full title) and `i[data-xv-ind]` (aria-hidden). Server: tab 0 selected (`tabindex=0`), others `aria-selected=false tabindex=-1` |
| panels | `div[data-xv-panels]` > `section[data-xv-panel=k][data-xv-slug][data-xv-accent][id][aria-labelledby].accent-<part>`; panel 0 has `data-xv-on`. JS adds `role=tabpanel` while bound |
| part panel | `div[data-xv-media]` (PartMedia), `h4[data-xv-part-title]`, `p[data-xv-summary]`, `p[data-xv-team]` (optional), `p.hud-label[data-xv-tech-label]`, `ul[data-xv-chips] > li > TechChip`, `div[data-xv-actions]` > `button[data-project-open][aria-haspopup=dialog]` + link `a`s |
| `div[data-xv-scene]` (aria-hidden, per product) | `div[data-xv-axo]` > `div[data-xv-plate=j][data-xv-part=k].accent-<a>` > `div[data-xv-face]` (`[data-xv-strip]`, content, `i[data-xv-corner=tl\|tr\|br\|bl]`) + `i[data-xv-edge=front\|left]`; `svg[data-xv-lines]` > `g` of `line[data-xv-leader]` ×(n−1)·3 and `g` of `line[data-xv-call-line=j]`, `circle[data-xv-call-dot=j][r=2.6]`; `div[data-xv-callouts]` > `div[data-xv-callout=j].accent-<a>` > `b[data-xv-call-tag]` + `span[data-xv-call-sub]` |
| plate images | `img[data-xv-src][data-xv-srcset][sizes][width][height][alt=""][decoding=async]`, no `src` |
| `footer[data-xv-foot].accent-<product 0's lead>` | `span[aria-hidden]` > `i.xv-sq` + `span[data-xv-cur-name]` + `span[data-xv-cur-part]` (`— Frontend`); `span[aria-hidden][data-xv-foot-hint]`; `button[data-xv-next][disabled][aria-label]` > `span` (`footer.next`) + `span[aria-hidden][data-xv-next-name]` + `i[data-xv-next-bar]` |

Every decode target above (`[data-xv-hud-text]`, `[data-xv-meta]`, `[data-xv-call-tag]`, `[data-xv-call-sub]`, `[data-xv-cur-name]`, `[data-xv-cur-part]`, `[data-xv-next-name]`) holds exactly one text node.

- [ ] **Step 0: Save the files this task deletes or rewrites**

Run, each separately:
- `git -C $REPO diff -- src/features/collection-filter src/app/client.ts src/styles/global.css src/i18n src/features/project-sheet > $QA/pre-projects.patch`
- `cp $REPO/src/features/collection-filter/collection-filter.css $REPO/src/features/collection-filter/collection-filter.ts $REPO/src/features/collection-filter/FilterBar.astro $REPO/src/sections/projects/ProjectCard.astro $REPO/src/sections/projects/ProjectsSection.astro $REPO/src/shared/lib/swipe-track.ts $REPO/src/features/project-sheet/project-sheet.ts $QA/pre/`

Expected: the patch and the copies exist. `collection-filter.css` and `swipe-track.ts` are untracked, so the copies are their only backup.

- [ ] **Step 1: Write the atoms and the plate**

**`PartMedia`** (props `{ part: PartView; imageSoon: string }`): the media block of today's `ProjectCard` (lines 50–122), unchanged in logic and sizes: `ProjectStackCover` for backend parts, the phone frame for mobile, `Picture` (`loading="lazy"`, alt `coverAlt`) for web, `MediaPlaceholder` otherwise. The 16:10 box, `--fit-*` and `--media-backdrop` rules move with it.

**`ProductName`** (props `{ name; }`): `h3[data-xv-title].xv-name` with one `span[data-xv-line]` (`display: block; overflow: clip`) per non-empty line, each wrapping `span[data-xv-line-in]` (`display: block`). The accent line's inner span carries `.accent-word`. Soft hyphens stay in the text.

**`ExplodedPlate`** (props `{ plate: PlateView; index: number; part: PartView; product: ProductView; labels }`). All lengths px, from prototype A.
- Root `div[data-xv-plate][data-xv-part].xv-plate.accent-<accent>`: `position: absolute; width: var(--xv-pw); height: var(--xv-ph); transform-style: preserve-3d`.
- Face: `position: absolute; inset: 0; background: var(--bg-raised); outline: 1px solid var(--line-strong); outline-offset: -1px`. `[data-xv-selected]` on the plate: `outline: 2px solid var(--app); outline-offset: -2px`.
- Edges (thickness 8): front `left 0; top 100%; width 100%; height 8px; transform-origin: 50% 0; transform: rotateX(-90deg)`, background `color-mix(in srgb, var(--ink) 9%, var(--bg))`; left `left 0; top 0; width 8px; height 100%; transform-origin: 0 50%; transform: rotateY(90deg)`, background `color-mix(in srgb, var(--ink) 19%, var(--bg))`; both with the 1px `--line-strong` inset outline. Selected: front `--app`, left `--app-ink`.
- Strip: top 0, height 18, flex space-between, padding `0 8px`, hairline bottom, mono 8px, tracking 0.14em, uppercase, `--muted`. Left `<b>PL.0{j+1}</b> · {tag}` (`b` ink 600, `--app-ink` when selected); right `dims`.
- Content area (top 18, bottom 0):
  - cover: `img` `object-fit: cover; object-position: 50% 0` on `--bg-sunken`. `getImage({ src, widths: [480, 720, 960] ≤ width, format: 'webp', quality: 78 })`, `sizes="min(470px, 34vw)"`.
  - phones: scanline surface (as `ProjectStackCover`); a row centred at `top 12; bottom 26`, gap 16; each phone `height: 100%; aspect-ratio: w / h; border: 1px solid var(--ink); padding: 2px; background: var(--ink)`; widths `[160, 240, 320]`, `sizes="150px"`. Note bottom-left 12/8px, mono 8px: `dims`.
  - stack: `<ProjectStackCover techs={logos} />`.
  - placeholder: `<MediaPlaceholder label={imageSoon} />`.
  - spec: a 20px hairline grid background (offset `-1px 17px`); inner box inset `32px 18px 16px`; name `font: 620 calc(var(--xv-pw) * 0.1)/0.95 display; stretch 118%; tracking -0.04em`, accent word `--app-ink`; `dl` 2×2 with a 1px ink top border, `dt` mono 7.5px 0.14em `--muted`, `dd` mono 10px 0.06em ink.
  - base: `repeating-linear-gradient(45deg, var(--line) 0 1px, transparent 1px 9px), var(--bg-sunken)`; code `SMV / KEY` at right 14 / bottom 12, mono 10px, tracking 0.16em, `--bg-raised`, `padding: 3px 6px`, 1px `--line-strong` border.
- Corners `[data-xv-corner]`: 15×15 at each face corner (`margin: -7px 0 0 -7px`), two 1px ink lines crossing at 7px.

**`ExplodedScene`** (props `{ product: ProductView; labels }`), aria-hidden:
- `[data-xv-axo]`: `position: absolute; left: 0; top: 0; width: 0; height: 0; transform-style: preserve-3d; transform-origin: 0 0`.
- Leaders: `stroke: var(--ink); stroke-dasharray: 3 4; opacity: 0.55`. Callout lines: ink. Dots: `--bg` fill, ink stroke. `[data-xv-selected]` turns lines and dots `var(--app)`.
- Callouts: `position: absolute; left 0; top 0`, flex column, gap 1, `padding: 5px 8px 4px`, `--bg` background, 1px `--line-strong` border, mono 10px 0.12em uppercase ink, nowrap. Sub line 9.5px 0.08em, no transform, `--muted`. Selected: ink background, `--bg` text, a 7px `--app` square before the tag.
- Cursor `pointer` on plates and callouts only under `[data-xv-active]`.

- [ ] **Step 2: Write the molecules and organisms**

**`PartPanel`** (props `{ part; product; copy }`): `section[data-xv-panel]` as in the contract. `h4` mono 11px tracking 0.12em uppercase, base `--ink`, accent word `--app-ink`. Summary `clamp(14.5px, 2.05svh, 16.5px)`, line-height 1.58, max-width 40ch. Team: `Icon users 14` + text, hud-label `--faint`. Tech label `technologiesLabel`. Chips: flex-wrap gap 6. Actions margin-top 24, flex gap 18, align center:
- "View details": `button.xv-details` 46px tall, `--ink` background, `--bg` text, mono 11px 0.15em uppercase; text cell `padding: 0 18px 0 20px`, a 46px arrow cell with a `#f2f1ee33` left border and `Icon arrow-up-right 14` (nudges `translate(3px, -3px)` on hover over 450ms `--ease-out`).
- Links: `a.hud-label` with `Icon arrow-up-right` and `.sr-only` `ui.opensInNewTab`, `target="_blank" rel="noopener noreferrer"`.

**`PartTabs`** (props `{ product; label }`): tablist as in the contract. Tab: height 38, `padding: 0 11px`, mono 0.65rem tracking 0.1em uppercase, 1px `--line` border with `margin: 0 -1px -1px 0` so neighbours share hairlines, `--muted` on `--bg`; `n` `--faint`; the square at opacity 0.35, 1 when selected; selected `--ink-strong` on `--bg-raised`. The strip is `display: flex; flex-wrap: wrap; position: relative`. Indicator: `position: absolute; left 0; top 0; width 1px; height 2px; transform-origin: 0 50%; background: var(--app)`, `opacity: 0` until JS places it.

**`ProjectsRail`**, **`ProjectsHud`**, **`ProjectsFooter`**, **`ProjectsOdometer`**, **`ExplodedFloor`**: markup per the contract. Server text: HUD `<b>{sectionIndex('projects')}</b> — {ui.nav.projects}`, `hud.view · AXO 56° / 36°`, `hud.hint`; footer cur name and part of product 0 and its lead part, next name of product 1, Next button `aria-label` = `footer.nextLabel` filled with product 1's name.

**`ProductCard`** (organism): `li` > `div.xv-info` (`div.xv-head` [index, meta row, `ProductName`, `PartTabs`], `div[data-xv-panels]` [`PartPanel` ×n]) + `ExplodedScene`.

- [ ] **Step 3: Rewrite `ProjectsSection.astro` (container) and the layouts**

Build `view = buildProjectsView(PROJECTS, content)`. Structure, in DOM and reading order:
```
<Section id="projects" … aside={`${pad2(view.length)} · ${categoryShort.work} · ${categoryShort.personal}`}>
  div.section-pad: h2.heading-xl[data-reveal] RichText(accent SECTION_ACCENTS.projects) · p.lead[data-reveal] intro · p.body-copy[data-reveal] confidentiality
  div.xv[data-xv][data-pin-track][data-xv-angle][data-xv-next-label][data-xv-end]
    div.xv__stage[data-pin-stage]
      ProjectsHud · div.xv__body (ExplodedFloor · ProjectsOdometer · ProjectsRail · ol.xv-products ProductCard ×11) · ProjectsFooter
```
The heading block stays above the track, as in Resume (flagged deviation F10 of that unit): `#projects` lands on the heading, and the pin starts one heading-height lower, so the stage keeps its height for the info column. Remove `ProjectsCopy.filters` from the types and both locales (it has no other user). Nothing inside the track carries `data-reveal`.

Layouts are scoped styles. Every pinned-only rule sits under `:global([data-pinned])`; JS-only controls hide under `:global(html:not(.js-motion))`.
- **Shared:** product `li`s and the track get `scroll-margin-top: var(--stuck-top)`. Outside `[data-pinned]`, the HUD, floor, odometer, footer, every `[data-xv-scene]` and `[data-xv-ind]` are `display: none`.
- **No JS** (`html:not(.js-motion)`): rail, tabs and footer `display: none`; every part panel shows.
- **Swipe (`max-width: 63.999rem`):**
  - Rail: `position: sticky; top: var(--stuck-top); z-index: 2`, `--bg` background, hairline bottom, `padding: 8px 16px`; the list is `display: grid; grid-template-columns: repeat(11, minmax(0, 1fr))`, buttons at least 24px wide and 36px tall, numbers mono 10px, names `.sr-only`; `aria-current` gets a 2px `--accent` underline.
  - Track: `display: flex; align-items: flex-start; gap: 12px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scroll-padding-inline: 24px; scrollbar-width: none; padding: 24px 24px 56px`.
  - Card: `flex: 0 0 min(88%, 26rem); scroll-snap-align: start`, hairline border, `--bg-raised`, padding 20. Name `clamp(28px, 8vw, 40px)`.
  - With JS (`html.js-motion`): `[data-xv-panels]` is a grid whose panels share `grid-area: 1 / 1`, and panels without `data-xv-on` are `visibility: hidden`. The card is as tall as its longest part.
- **Static (`min-width: 64rem`, `.xv:not([data-pinned])`):**
  - Rail is a jump bar above the list: a wrapped flex row (`flex-wrap: wrap; gap: 6px 18px`, not sticky), each button showing its number, then its name, in mono 11px. Tabs `display: none`; every panel shows.
  - Each product is a grid `minmax(15rem, 20rem) minmax(0, 1fr)` with a top hairline and `padding: 40px 24px`; the head sits left (index `03 / 11` mono 44px −0.05em), the panels right in `repeat(auto-fill, minmax(17rem, 1fr))` with hairlines, each panel media first.
- **Pinned (`:global([data-pinned])`):**
  - Stage: `display: flex; flex-direction: column; padding-right: var(--pin-safe-right)`. HUD `flex: none; height: clamp(36px, 5svh, 48px)`, grid `1fr auto 1fr`, hairline bottom, mono 11px `--muted`, `b` ink 600. Footer `flex: none; height: clamp(36px, 5svh, 44px)`, hairline top, same grid; Next bar `width: 64px; height: 1px; --line-strong`, its fill `--accent` at `scaleX(0)`, origin left.
  - Body: `flex: 1; min-height: 0; display: grid; grid-template-columns: var(--xv-info-w) minmax(0, 1fr) 56px; grid-template-rows: minmax(0, 1fr)` with `--xv-info-w: clamp(360px, 31vw, 430px)`.
  - Floor (col 2): `position: relative; overflow: hidden; border-left: 1px solid var(--line); pointer-events: none`. Grid: `position: absolute; left 0; top 0; width 1500px; height 1500px; transform-origin: 0 0`, 50px hairline grid in `--line`, `mask-image: radial-gradient(closest-side, #000 18%, transparent 92%)`, opacity 0.85. Gizmo svg fills it: lines 1px ink (z `--accent`), labels mono 9px 0.12em `--muted`.
  - Odometer (col 1): `align-self: end; padding: 0 0 26px 24px; z-index: 3; pointer-events: none`; digits mono 500 `var(--xv-odo)` with `--xv-odo: clamp(48px, 8svh, 84px)`, line-height 1, tracking −0.06em, `--ink-strong`, tabular numerals; each digit window `height: 1em; overflow: hidden`; `/ 11` `--ink` 600 and `counter` `--faint` beside it.
  - Rail (col 3): column, centred; track `calc(11 * var(--xv-tick))` with `--xv-tick: clamp(24px, 3.6svh, 30px)`, 1px `--line`, fill ink `scaleY(0)` origin top; tick `height: var(--xv-tick); width: 40px`, number mono 10px 0.08em `--faint`, mark 12px × 1px `--line-strong` at right −6; `aria-current` → number `--ink` 600 shifted `translateX(-10px)`, mark `--accent` 2px at `scaleX(2.2)`; `[data-xv-done]` mark ink; name label `right: 46px`, mono 10px 0.12em uppercase, `--bg-raised`, hairline, `padding: 3px 7px`, shown on hover and `:focus-visible`.
  - Products (cols 1–2): `position: relative`. Each `li`: `position: absolute; inset: 0; display: grid; grid-template-columns: var(--xv-info-w) minmax(0, 1fr); opacity: 0; pointer-events: none`; `[data-xv-shown]` opacity 1; `[data-xv-active]` `pointer-events: auto`. A scene not `[data-xv-shown]` is `visibility: hidden`.
  - Info: `display: flex; flex-direction: column; justify-content: center; padding: 28px 36px calc(var(--xv-odo) + 48px) 24px; min-height: 0`. Name `clamp(32px, min(4.3vw, 7.2svh), 64px)`, line-height 0.98, tracking −0.04em, `--ink-strong`, margin-top 14. Tabs margin-top 26. Panels margin-top 22, a grid with stacked panels as in swipe-with-JS. Index, tech label and `[data-xv-media]` are `display: none`.
  - Compact heights (`max-height: 47.5rem`): tabs height 34 and margin-top 16, panels margin-top 14, chips margin-top 10, actions margin-top 14, details button 40px.
  - `[data-pin-active] .xv-product[data-xv-shown] :is([data-xv-axo], [data-xv-plate], [data-xv-callout])` and `[data-pin-active] [data-xv-grid]` get `will-change: transform`.

`projects-motion.ts` is the stub above. In `client.ts`: `const projects = initProjectsMotion({ ready: preloader.revealed, lenis: smooth.lenis })` before `combine`, `projects.dispose` in it, and `initCollectionFilters` removed with its import. Delete the replaced files.

- [ ] **Step 4: Create the QA script `$QA/qa.mjs`**

Copy `$SCRATCH/qa/skills/qa.mjs` and keep its CDP harness (launch, pointer flags, emulation, console and exception capture, exit code).
- **Retarget:** section `#projects`, root `[data-xv]`. Drop the Skills-only options; later tasks add Projects ones.
- **Keep:** `<width> <height> <name> [--locale=es] [--reduced] [--nojs] [--dark] [--full]`.
- **Add `--probe=overflow`:** every element of `#projects` outside `[data-swipe-track]` (or the track itself) whose `getBoundingClientRect().right > innerWidth + 0.5`; print selectors, exit 1 if any.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Run as its own command: `rg -n "ProjectCard|FilterBar|data-filter|collection-filter|initCollectionFilters|project__stretched|projects\.filters|filters\.(all|work|personal)" $REPO/src`. Expected: no output (exit 1 means pass).

Run (dev server up), each separately:
- `node $QA/qa.mjs 1440 900 t7-nojs-1440 --nojs --full`
- `node $QA/qa.mjs 1440 900 t7-reduced-1440 --reduced --full`
- `node $QA/qa.mjs 1440 650 t7-static-650 --full`
- `node $QA/qa.mjs 390 844 t7-nojs-390 --nojs --full`
- `node $QA/qa.mjs 390 844 t7-swipe-390 --locale=es`
- `node $QA/qa.mjs 320 700 t7-320 --probe=overflow`

Expected: exit 0 each. Read the PNGs:
- **Static and no-JS:** 11 product rows, each with its name, meta and every part (media, title, summary, chips, View details, links). No tabs, no rail without JS.
- **Swipe:** the rail of 11 numbers on top, the first card snapped with its first part only (JS) or all parts stacked (no-JS).

---

### Task 8: Tabs, rail and swipe

**Files:**
- Create: `src/sections/projects/projects.fixture.ts`, `part-tabs.ts`, `part-tabs.test.ts`, `projects-rail.ts`, `projects-rail.test.ts`, `projects-swipe.ts`, `projects-swipe.test.ts`
- Modify: `src/shared/lib/swipe-track.ts` and `swipe-track.test.ts` (`immediate`), `src/sections/projects/projects-motion.ts`, `$QA/qa.mjs`

**Interfaces:**
- Consumes: `tabKeyTarget` (Task 2); `bindSwipeTrack`; the Task 7 DOM contract; `MQ`, `fontsReady`, `requestRefresh`.
- Produces:
```ts
// swipe-track.ts
export interface SwipeTrack { scrollTo(index: number, options?: { readonly immediate?: boolean }): void; readonly dispose: Dispose }
// projects.fixture.ts (test support)
export function projectsMarkup(partCounts: readonly number[]): string;   // the Task 7 contract, trimmed, with the stage chrome (HUD, floor, odometer, rail, footer); plates = platesOf of the counts
export function stubProjectsLayout(root: HTMLElement): void;             // floor 760×620; tab k at x 110·k, y 0, 100×38
// part-tabs.ts
export interface PartTabs {
  readonly selected: number;
  select(part: number, options?: { readonly showPanel?: boolean }): void;   // aria-selected + roving tabindex now; data-xv-on too unless showPanel is false
  showPanel(part: number): void;                                             // data-xv-on only
  readonly dispose: Dispose;                                                 // back to the server markup
}
export function bindPartTabs(product: HTMLElement, onSelect: (part: number) => void): PartTabs;   // click and keys call onSelect; keys also move focus
// projects-rail.ts
export interface ProjectsRail { set(step: number): void; progress(value: number): void; clear(): void; readonly dispose: Dispose }
export function bindRail(root: HTMLElement, onPick: (step: number) => void): ProjectsRail;   // enables the ticks; dispose disables them
// projects-swipe.ts
export interface ProjectsSwipe { scrollTo(product: number, options?: { readonly immediate?: boolean }): void; select(product: number, part: number): void; readonly dispose: Dispose }
export function initProjectsSwipe(root: HTMLElement, rail: ProjectsRail | null): ProjectsSwipe;
// projects-motion.ts
export const PROJECTS_STEP_VH = 70;
```

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment happy-dom`)

`swipe-track.test.ts` (append): `it('scrolls without smoothing when asked')`: `scrollTo(2, { immediate: true })` calls `track.scrollTo` with `{ left: <card 2 offset>, behavior: 'auto' }`.

`part-tabs.test.ts` on `projectsMarkup([4])`:
- `it('makes the panels tabpanels and selects a clicked tab')`: with `onSelect = (k) => tabs.select(k)`, clicking tab 2 gives tab 2 `aria-selected="true"` and `tabindex="0"`, every other tab `false`/`-1`, `data-xv-on` on panel 2 only, and `role="tabpanel"` on all four panels.
- `it('moves focus and selection with the arrow keys, wrapping, and Home/End')`: ArrowRight on tab 0 focuses tab 1 and calls `onSelect(1)`; ArrowLeft on tab 0 → tab 3; End → 3; Home → 0; ArrowDown does nothing.
- `it('leaves the shown panel alone when asked, until showPanel')`: `select(1, { showPanel: false })` keeps `data-xv-on` on panel 0; `showPanel(1)` moves it.
- `it('restores the server markup on dispose')`: after selecting 3, `dispose()` leaves `product.innerHTML` equal to the original string, and a click calls nothing.

`projects-rail.test.ts` on `projectsMarkup([2, 1, 3])`:
- `it('enables the ticks and reports picks')`: buttons enabled; clicking tick 2 calls `onPick(2)`.
- `it('marks the current step and the done ones, and fills with progress')`: `set(2)` → tick 2 `aria-current="step"`, ticks 0–1 `data-xv-done`; `progress(0.5)` → the fill's transform is `scaleY(0.5000)`.
- `it('clears its marks, and dispose disables the ticks')`: after `clear()` no tick has `aria-current` or `data-xv-done` and the fill has no `style`; after `dispose()` the rail's `innerHTML` equals the original and clicks are ignored.

`projects-swipe.test.ts` on `projectsMarkup([2, 1, 3])` with the shared swipe layout stubs (cards 300px apart):
- `it('binds the part tabs and marks the first product on the rail')`: the track has `tabindex="0"`; `rail.set` was called with 0; clicking product 0's tab 1 selects it at once.
- `it('follows the snapped card')`: scroll to card 2's offset, dispatch `scroll`, flush the rAF → `rail.set(2)`.
- `it('scrolls to a product instantly when asked, and selects a part')`: `scrollTo(1, { immediate: true })` → `behavior: 'auto'`; `select(2, 2)` selects product 2's tab 2.
- `it('restores the markup on dispose')`: no `tabindex` on the track, every tablist back to its server state.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/sections/projects/part-tabs.test.ts src/sections/projects/projects-rail.test.ts src/sections/projects/projects-swipe.test.ts src/shared/lib/swipe-track.test.ts`. Expected: FAIL, because the modules and the option are missing.

- [ ] **Step 3: Implement the controllers**

- `bindSwipeTrack.scrollTo(index, { immediate })`: `behavior` is `'auto'` when `immediate` or reduced motion, else `'smooth'`.
- `bindPartTabs`: record each tab's `aria-selected`/`tabindex` and each panel's `data-xv-on` at bind; restore them on dispose and remove `role`. One `AbortController` for the listeners.
- `bindRail`: one owner of the ticks' enabled state. The fill transform is `scaleY(${value.toFixed(4)})`; `clear()` removes `aria-current`, `data-xv-done` and the fill's style.
- `initProjectsSwipe`: `bindSwipeTrack(track, products, (i) => rail?.set(i))`, `bindPartTabs(product, (k) => tabs.select(k))` per product, track `tabindex="0"` while bound. Dispose removes all three and calls `rail?.clear()`.

`initProjectsMotion`: root `document.querySelector<HTMLElement>('[data-xv]')`, else the stub. One `jump: (step: number) => void` handler starts as `noop`; `rail = bindRail(root, (step) => jump(step))` is created once, outside any matchMedia. Then `gsap.matchMedia().add({ swipe: '(max-width: 63.999rem)', wide: '(min-width: 64rem)', pinned: MQ.pinned }, …)`:
- **swipe:** `swipe = initProjectsSwipe(root, rail)`, `jump = (i) => swipe.scrollTo(i)`.
- **wide && !pinned:** `jump = (i) => scroll [data-xv-product="i"] into view` (`lenis.scrollTo(el)` or `el.scrollIntoView({ block: 'start' })`).
- Each mode's cleanup resets `jump` (and `swipe`) **only when it still holds its own handler**. Two matchMedia instances switch in sequence (this one first, then the pin's), so an unconditional reset would wipe the handler the next mode has just set (Resume preflight F1).

Return `{ dispose: combine([() => mm.revert(), rail.dispose]), reveal: () => Promise.resolve() }` (Task 10 adds the pin, Task 11 `reveal`). Also `void fontsReady().then(requestRefresh)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: the same command as Step 2. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs`:
- `--card=<n>` scrolls the track to card n with `track.scrollTo`, waits 1s and prints the rail's `aria-current` tick.
- `--click=<n>` clicks `[data-xv-tick="<n>"]`, waits 1.8s and prints the active product (pinned) or `product.top − stuckTop` (static); `stuckTop` is the `offsetHeight` of a temporary `div` styled `height: var(--stuck-top)`.
- `--part=<k>` clicks tab k of the current card or active product and prints the selected tab and the `[data-xv-on]` panel.

Run:
- `node $QA/qa.mjs 390 844 t8-card --card=3 --part=1`
- `node $QA/qa.mjs 1000 800 t8-tablet-end --card=10`
- `node $QA/qa.mjs 1440 900 t8-static-jump --reduced --click=6`

Expected: exit 0. Both `--card` runs print their card as current (10 at 1000 wide is the end-of-track tie). `--part=1` prints tab 1 and panel 1. `--click=6` prints an offset within ±2px.

---

### Task 9: Product stage

**Files:**
- Create: `src/sections/projects/product-stage.ts`, `src/sections/projects/product-stage.test.ts`

**Interfaces:**
- Consumes: `ownIn`, `detachedContext` (Resume Task 7); Task 4 geometry (`plateSize`, `REST`, `collapsedZ`, `explodedZ`, `sceneOrigin`, `plateOutline`, `leaderLines`, `callouts`, `Angles`, `Size`, `PlateSize`, `Point`, `AXO`); Task 5 timings (`ASSEMBLE_MAX`, `assembleSchedule`, `DROP`, `GATHER`, `EXPLODE`, `CORNERS`, `ANNOTATE`, `CALLOUTS`, `EXIT`, `SELECT`); `projectsMarkup` (Task 8); `replayDecode`, `settleDecode`; `EASE`.
- Produces:
```ts
type Own = ReturnType<typeof ownIn>;
export interface ProductStage {
  readonly plates: number;
  readonly visible: boolean;
  readonly origin: Point;                                           // live origin (the floor follows it)
  setGeometry(stage: Size, plate: PlateSize): void;                 // from the scene's measure; re-lays a visible, idle stage at once
  select(plate: number, options?: { readonly instant?: boolean }): void;   // explodedZ with that plate; data-xv-selected on plate, callout, line, dot
  enter(direction: 1 | -1, handoff: boolean): gsap.core.Timeline;  // the assembleSchedule timeline
  exit(direction: 1 | -1, onDone: () => void): gsap.core.Timeline;
  render(angles: Angles): void;                                     // per frame; writes only on change
  readonly dispose: Dispose;                                        // clears what render and select wrote; the scene reverts ctx
}
export function createProductStage(product: HTMLElement, own: Own): ProductStage;
```

- [ ] **Step 1: Write the failing test** (`// @vitest-environment happy-dom`, `projectsMarkup([3])`, geometry `{760, 620}` and `plateSize` of it)

Every test first calls `stage.setGeometry({ width: 760, height: 620 }, plateSize({ width: 760, height: 620 }))`. Helpers: `zOf(plate)` parses the third `translate3d` term of the plate's `style.transform`; `settleAll()` runs `gsap.globalTimeline.getChildren(true, true, true).forEach((c) => c.progress(1))`.
- `it('assembles within 1.2s and ends exploded, cornered and decoded')`: `const tl = stage.enter(1, true)`; `expect(tl.totalDuration()).toBeLessThanOrEqual(ASSEMBLE_MAX)`; `settleAll(); render(REST)` → `zOf` of the three plates ≈ `explodedZ(3, 0, 620, rise)` (precision 1), each plate transform starts with `translate3d(-151.5px, -94.5px,`, every face and edge at opacity 1, corners without rotation, callout tag and sub texts equal their server texts, the lines svg and callouts at opacity 1.
- `it('re-lays an assembled stack at once on an instant select')`: after the assemble settles, `select(1, { instant: true })` and `render(REST)` without settling → `zOf` ≈ `explodedZ(3, 1, …)`.
- `it('interrupts the assemble: the exit starts where the plates are')`: `enter(1, false).progress(0.3)`, `render`, record `zOf` of each plate; `exit(1, onDone)`, `render` → each `zOf` ≈ the recorded value (precision 2); `settleAll()` → `onDone` called once, `visible` is false.
- `it('widens the gap above the selected plate and outlines it')`: after the assemble settles, `select(2)` and settle → `zOf` ≈ `explodedZ(3, 2, …)`; plate 2, callout 2, line 2 and dot 2 carry `data-xv-selected`, nothing else does.
- `it('writes nothing after dispose and ctx.revert')`: built inside a `detachedContext`; after enter, select and mid-exit, `dispose()` then `ctx.revert()` and `settleAll()` → no `style` on any plate, face, edge, corner, callout, axo or svg; no `x1`/`y1`/`x2`/`y2`/`cx`/`cy` on lines and dots; no `data-xv-selected`; callout texts equal the server texts.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/sections/projects/product-stage.test.ts`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `createProductStage`** (prototype `enter`, `exit`, `selectPlate`, `renderScene`)

**State:** per plate `z = { v }` and `op = { v }`; `origin = { x, y }`; `ann = { v }`; `selected = 0`; `visible`; `tl`; geometry. Record the callout texts at creation.

**`enter(direction, handoff)`**, all inside `own`, with `s = assembleSchedule(n, direction, handoff)`, `zc = collapsedZ(n)`, `zs = explodedZ(n, selected, H, rise)`:
- When not visible (fresh): `z = zc + direction·DROP.lift`, `op = 0`, `origin = sceneOrigin(zc)`, `ann = 0`, corners `rotation: 90, scale: 0`, callout texts emptied.
- Kill the previous `tl`. Plate i: `z → zc[i]` (`DROP.duration`, `EASE.out`) and `op → 1` (`DROP.fade`, ease none) at `s.drops[i]`.
- `origin → sceneOrigin(zc)` (`GATHER`, `EASE.out`) at `s.start`.
- At `s.explodeAt`: every `z → zs` and `origin → sceneOrigin(zs)` (`EXPLODE.duration`, `EASE.inOut`).
- Corners at `+ CORNERS.delay` (`CORNERS.duration`, `EASE.out`, `stagger: { amount: CORNERS.spread }`). `ann → 1` at `+ ANNOTATE.delay`.
- At `s.calloutAt[j]`, `tl.call(() => own(() => { replayDecode(tag, tagText[j], { duration: CALLOUTS.tag }); replayDecode(sub, subText[j], { duration: CALLOUTS.sub, delay: CALLOUTS.subDelay }); }))`.

**`exit(direction, onDone)`**: kill `tl`; `ann → 0` (`EXIT.annotate`); `z → zc` and `origin → sceneOrigin(zc)` (`EXIT.collapse`, `EASE.inOut`); at `EXIT.sinkAt`, `z → zc − direction·EXIT.sinkLift` (`EXIT.sink`, `EASE.in`, `stagger: { each: EXIT.sinkStagger, from: direction > 0 ? 'end' : 'start' }`); at `EXIT.fadeAt`, `op → 0` (`EXIT.fade`). On complete: `visible = false`, `onDone()`.

**`select(plate, { instant })`**: move `data-xv-selected`; `zs = explodedZ(n, plate, H, rise)`; instant → set the proxies; otherwise tween `z` and `origin` (`SELECT.duration`, `EASE.inOut`, `overwrite: true`).

**`render(angles)`** (skipped while not visible):
- Axo `translate3d(ox, oy, 0) rotateX(tilt rad) rotateZ(turn rad)` (2 decimals).
- Plate `translate3d(−W/2px, −H/2px, z px)`; when `op` changed, write it to the face and both edges.
- When `ann > 0.001`: the leader and callout coordinates from `leaderLines`/`callouts` (1 decimal), callout boxes `translate3d(x, y, 0)`.
- The svg and the callouts layer get `opacity: ann`; the callouts layer is `visibility: hidden` at `ann ≤ 0.02`.

**`setGeometry`**: store it; set the svg `width`, `height` and `viewBox`; when visible and `tl` is not active, re-apply the selection instantly.

**`dispose`**: kill `tl`; remove the inline styles and the line/dot/svg attributes `render` and `setGeometry` wrote; remove `data-xv-selected`; `settleDecode` the callouts and write back their texts.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/sections/projects/product-stage.test.ts`. Expected: PASS.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

---

### Task 10: Pinned scene and mount

**Files:**
- Create: `src/sections/projects/plate-images.ts`, `plate-images.test.ts`, `projects-scene.ts`, `projects-scene.test.ts`
- Modify: `src/sections/projects/projects-motion.ts`, `$QA/qa.mjs`

**Interfaces:**
- Consumes: `detachedContext`, `ownIn`; `mountPinnedSection`, `PinnedControls`, `PinnedScene`, `PIN_JUMP_DURATION`, `PIN_SCRUB`; `gatedStep`, `stepsToLoad`, `projectStepWeights` (Task 2); `plateForPart` (Task 3); `plateSize`, `tiltTarget`, `approach`, `angleReadout`, `TILT`, `REST`, `AXO` (Task 4); `INFO`, `EXIT`, `SWAP`, `HANDOFF` (Task 5); `createProductStage` (Task 9); `bindPartTabs`, `ProjectsRail` (Task 8); `replayDecode`, `settleDecode`; `fillTemplate` from `src/i18n/template.ts`; `SplitText`, `EASE`, `ScrollTrigger`.
- Produces:
```ts
// plate-images.ts
export function loadPlateImages(product: HTMLElement): void;    // img[data-xv-src] without src: srcset, then src
export function unloadPlateImages(root: HTMLElement): void;     // removes src and srcset again
// projects-scene.ts
export interface ProjectsScene extends PinnedScene {
  jump(step: number): void;                       // rail and Next: gate on step, then controls.scrollToStep(step)
  reveal(product: number, part: number): void;    // deep link: gate, select the part instantly, scrollToStep(product, { immediate: true })
}
export interface ProjectsSceneOptions { readonly ready: Promise<void>; readonly rail: ProjectsRail | null }
export function createProjectsScene(root: HTMLElement, controls: PinnedControls, options: ProjectsSceneOptions): ProjectsScene;
```

- [ ] **Step 1: Write the failing tests** (`// @vitest-environment happy-dom`)

`plate-images.test.ts`:
- `it('loads one product\'s plate images and unloads them all')`: `loadPlateImages(product1)` gives its images `src` and `srcset` from the data attributes, and product 0's stay without `src`; `unloadPlateImages(root)` removes both from every image.

`projects-scene.test.ts` on `projectsMarkup([2, 1, 3])` and `stubProjectsLayout`, with `controls = { model: createStepModel(projectStepWeights([2, 1, 3])), scrollToStep: vi.fn() }` and the Skills test helpers (`settle`, `settleAll`, a server `snapshot(root)` of every element's tag, attributes without an empty `style`, and its own text nodes):
- `it('shows nothing before ready, and assembles the located product once started')`: before `ready`, `render(0.05, {0, 0.05})` leaves no `data-xv-shown`; after `ready` and a render with progress > 0, product 0 has `data-xv-active` and `data-xv-shown`, the rail `set(0)`, its plate images have `src`, product 1's too (next), product 2's not.
- `it('hands over on a step change: the old product exits while the new one enters')`: render step 1 → product 1 active and shown, product 0 still shown; `settleAll()` → product 0 not shown, and its info parts carry no inline style.
- `it('holds the shown product during a jump until the target step')`: `scene.jump(2)` → `controls.scrollToStep` called with 2; a render at step 1 keeps product 0 active; a render at step 2 makes product 2 active.
- `it('selects a part from its tab: aria, panel, plate gap and accent')`: clicking product 0's tab 1 → `aria-selected`; after `settleAll()` panel 1 has `data-xv-on`, plate 1 `data-xv-selected`, the product `li` the class `accent-<panel 1's data-xv-accent>` (not the lead's), and the footer part reads `— <tab 1 label>`.
- `it('selects the part of a clicked plate')`: clicking product 0's plate 1 selects tab 1.
- `it('reveals a deep-linked part at once')`: `reveal(2, 2)` → `scrollToStep` called with `(2, { immediate: true })`, product 2's tab 2 selected and panel 2 `data-xv-on` without waiting; a render at step 1 keeps the gate; at step 2 product 2 enters with plate 2 selected.
- `it('rolls the counter and decodes the footer to the shown product')`: after settling step 2, `gsap.getProperty(col, 'yPercent')` of the two odometer columns ≈ `[0, -30]` ("03"), the footer name reads product 2's `data-xv-name`, and on this last product the Next button is disabled and its name text is `data-xv-end`.
- `it.each([['dispose', …], ['a mode switch (the matchMedia context reverts before the scene disposes)', …]])('leaves the server markup after %s')`: mount inside `outer = gsap.context(() => mount(Promise.resolve()))`; start, select part 1 of product 0, go to step 2, render mid-swap and mid-assemble, then leave; `settleAll()` → `snapshot(root)` equals the snapshot taken before mount, and the Next button is disabled again.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/sections/projects/plate-images.test.ts src/sections/projects/projects-scene.test.ts`. Expected: FAIL, because the modules are missing.

- [ ] **Step 3: Implement `createProjectsScene`**

**State:** `ctx = detachedContext(root)`, `own = ownIn(ctx)`; per product its stage (`createProductStage(li, own)`), tabs (`bindPartTabs(li, (k) => selectPart(i, k))`), `plateParts` (each `[data-xv-plate]`'s `data-xv-part`), summary splits and server class; `alive`, `armed`, `entered`, `started`, `inView`, `shown = −1`, `pending = null`, `lastProgress`, `lastPosition`, `pointer = null`, `view = { tilt, turn }` with its target, the floor origin, stage size and plate size. Record every text the scene can change.

**Mount, inside `own`:**
- Summary splits: `SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'xv-line', aria: 'none', autoSplit: true })`. Read `split.lines` at each use, because `autoSplit` replaces them.
- Start states: odometer columns at "01" (`yPercent: −10·digit`), HUD decode texts emptied.
- After `ready`: `armed = true`; `ScrollTrigger.create({ trigger: root, start: 'top 72%', once: true, onEnter: () => { entered = true; maybeStart(); } })` and `ScrollTrigger.create({ trigger: root, start: 'top bottom', end: 'bottom top', onToggle: (self) => { inView = self.isActive; } })`.
- `maybeStart`: when `armed && !started && (entered || lastProgress > 0)`: `started = true`; decode the HUD texts with their recorded texts (`INFO.footer` timing); then the current step goes through `go`.
- Enable the Next button.
- Listeners on one `AbortController`:
  - Next click → `jump(shown + 1)`.
  - Clicks on `[data-xv-plate], [data-xv-callout]` inside the active product → `selectPlate(i, j)`.
  - Stage `pointermove` → `pointer = { x: clientX/innerWidth, y: clientY/innerHeight }`; `pointerleave` → `null`.
- `gsap.ticker.add(frame)`.

**`render(progress, position)`:**
- `lastProgress`/`lastPosition` = the inputs; `rail.progress(progress)`; the Next bar `scaleX(localProgress.toFixed(4))`; `maybeStart()`.
- When started: `{ step, pending } = gatedStep(position.step, shown, pending)`; if `step ≥ 0 && step !== shown`, `go(step)`.

**`go(i)`**, all inside `own`:
- `direction = shown < 0 || i > shown ? 1 : −1`; `busy = shown ≥ 0`.
- **Old product:** remove `data-xv-active`; `stage.exit(direction, …)` plus its info exit:
  - name lines and the current summary's lines `yPercent → −110·direction` (`EXIT.lines`, `EASE.in`, stagger 0.01/0.02);
  - meta row, tabs, the current panel's `h4`/team/chips/actions at `opacity 0` (`EXIT.info` at `EXIT.infoAt`, ease none).
  - When both are done: remove `data-xv-shown` and `clearProps: 'transform,opacity,clipPath'` on its info parts.
- **New product:** `data-xv-active` and `data-xv-shown`; `stage.enter(direction, busy)`. Its info enters at `start = busy ? HANDOFF : 0` plus the `INFO` offsets:
  - meta: `replayDecode(meta, metaText, …)`;
  - name lines `yPercent 110·direction → 0` (`EASE.out`, `stagger: { amount: INFO.name.spread }`);
  - tabs `clipPath: 'inset(0% 100% 0% 0%)' → 'inset(0% 0% 0% 0%)'` (`EASE.inOut`, amount `INFO.tabs.spread`); indicator `opacity 0 → 1`;
  - summary lines `yPercent 110·direction → 0` (`EASE.out`, amount `INFO.summary.spread`);
  - chips `opacity 0, y 8 → 1, 0` (`EASE.out`, amount `INFO.chips.spread`);
  - actions clip-path wipe (`EASE.inOut`).
- **Chrome:**
  - `rail.set(i)`;
  - odometer columns `yPercent: −10·digit` (`INFO.odometer`, `EASE.inOut`, delay `d·INFO.odometer.digit`, `overwrite: true`);
  - footer decodes: name `data-xv-name`, part `— ${tab.dataset.xvLabel}`, next name (or `data-xv-end` on the last product);
  - footer accent class = the shown part's; Next `aria-label` filled from `data-xv-next-label`, `disabled` on the last product.
- `stepsToLoad(i, direction, N).forEach((k) => loadPlateImages(products[k]))`; `shown = i`.

**`selectPart(i, k, { instant, plate })`**, inside `own`:
- `tabs[i].select(k, { showPanel: instant })`; swap the product's accent class to panel k's `data-xv-accent`; the indicator tweens to tab k's measured box (`x`, `y`, `scaleX`, 0.5s, `EASE.inOut`, `overwrite: true`); `stage.select(plate ?? plateForPart(plateParts, k), { instant })`; when `i === shown`, decode the footer part.
- Without `instant`, finish a running swap with `progress(1)`, then run one:
  - old summary lines `yPercent → −110` (`SWAP.out`, `EASE.in`, stagger 0.02) and the old `h4`/team/chips/actions to opacity 0 (0.2);
  - `tabs.showPanel(k)` at `SWAP.at`;
  - new lines `110 → 0` (`SWAP.in`, `EASE.out`, amount `SWAP.spread`); new chips at `SWAP.chipsAt` (`SWAP.chips`); new `h4`/team/actions `0 → 1` at `SWAP.at` (0.3);
  - on complete, `clearProps` on the old panel's parts.
- `selectPlate(i, j)` = `stage.select(j)`, then `selectPart(i, plateParts[j], { plate: j })` when that part is not already selected.

**`jump(step)`:** `pending = step`; `controls.scrollToStep(step)`; `own(() => gsap.delayedCall(PIN_JUMP_DURATION + PIN_SCRUB + 0.3, () => { pending = null; }))`, so a scroll the user takes over is followed again.

**`reveal(product, part)`:** `pending = product`; `selectPart(product, part, { instant: true })`; `controls.scrollToStep(product, { immediate: true })`.

**`frame(time, deltaMs)`:**
- Returns when `!alive || !inView`.
- `dt = deltaMs/1000`; `target = tiltTarget(lastProgress, pointer)`; `view.tilt`/`view.turn` approach it at `TILT.rate`.
- Floor origin approaches the shown stage's origin at `TILT.floorRate`. Floor grid `translate3d(fx, fy, 0) rotateX rotateZ translate3d(-750px, -750px, -54px)` (−54 = −T − 46).
- Gizmo from `(34, H − 40)`, length 30: `x = [cz·L, sz·cx·L]`, `y = [−sz·L, cz·cx·L]`, `z = [0, −sx·L]`, labels at 1.32× offset `(−3, +3)`.
- The angle readout is `fillTemplate(data-xv-angle, angleReadout(view))`, written on change.
- `render(view)` on every visible stage. No layout reads.

**`measure()`:**
- Stage size from `[data-xv-floor]`'s rect; `plate = plateSize(stage)`; `root.style` gets `--xv-pw`/`--xv-ph`.
- Each tab's `offsetLeft`, `offsetTop`, `offsetWidth`, `offsetHeight`; the selected indicator set to `translate(x, top + height − 1) scaleX(width)`.
- `stage.setGeometry` for every product. Then the floor origin re-inits.

**`dispose`**, in this order:
1. `alive = false`; `gsap.ticker.remove(frame)`; abort the listeners; Next disabled.
2. Tabs and stages disposed.
3. `ctx.revert()`.
4. `clearProps: 'transform,opacity,clipPath,visibility'` on every info part, the odometer columns, the floor grid, the indicator and the Next bar.
5. Restore the server classes, remove `data-xv-active`/`data-xv-shown`, the gizmo attributes and `--xv-pw`/`--xv-ph`; `settleDecode` and write back every recorded text.
6. `unloadPlateImages(root)`; `rail?.clear()`.

- [ ] **Step 4: Mount it**

In `initProjectsMotion`, beside the Task 8 matchMedia and not inside it:
- `stage = root.querySelector(':scope > [data-pin-stage]')`.
- `mountPinnedSection({ track: root, stage, weights: projectStepWeights(<[data-xv-tab] count per product, or 1>), lenis, stepVh: PROJECTS_STEP_VH, scene: … })`, or `noop` without a stage. The scene factory creates `scene = createProjectsScene(root, controls, { ready, rail })`, sets `active = scene` and `jump = sceneJump` (`(i) => scene.jump(i)`), and returns the scene with a `dispose` that resets `active` and `jump` only while they still hold this scene's values (see Task 8), then calls `scene.dispose()`.
- Doc comment on `PROJECTS_STEP_VH`: the weights total 12.65, so the pin is about 886vh, the prototype's 11 × 80vh. Tune it by feel between 700 and 950vh.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test src/sections/projects`. Expected: PASS.

- [ ] **Step 6: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs`:
- **`--step=<n,…>`:** each value clicks its rail tick (`end` scrolls to the pin end), waits 2s, saves `<name>-s<n>.png` and prints the active product, selected tab, odometer text, plate count and plate z values.
- **`--at=<p,…>`:** scroll to pin progress p, wait 1.5s, save `<name>-at<p>.png`.
- **`--assert-nav`:** at steps 0, 5 and 10, `.site-nav a[aria-current="location"]` has the hash `#projects`. Clicking the nav's Projects link lands the heading block at stuckTop ±2, and the track's top is less than one viewport below it.
- **`--probe=assemble`:** jump to step 2. From the frame `data-xv-active` moves, measure until every `[data-xv-call-sub]` of the active product shows its final text and every plate transform has been unchanged for 3 frames. Print ms; fail above 1300.
- **`--probe=rapid`:** wheel `deltaY 400` every 16ms for 1s, then stop. During it, at most two `[data-xv-shown]` at any frame. 1.5s after: exactly one `[data-xv-active]`, matching the step under the scroll; its faces at computed opacity 1; its callouts visible.
- **`--probe=fit`:** for each product (rail jump) and each part (tab click), every element in the active `.xv-info` lies inside the info column's rect and above the odometer's top − 8, and the tab strip's right edge is inside the column. Print each failure; exit 1 if any.

Run:
- `node $QA/qa.mjs 1440 900 t10 --step=0,2,4,10`
- `node $QA/qa.mjs 1440 900 t10-part --step=2 --part=2`
- `node $QA/qa.mjs 1280 800 t10-1280 --step=4`
- `node $QA/qa.mjs 1440 900 t10-assemble --probe=assemble`
- `node $QA/qa.mjs 1440 900 t10-rapid --probe=rapid`
- `node $QA/qa.mjs 1280 700 t10-fit --probe=fit`
- `node $QA/qa.mjs 1280 700 t10-fit-es --locale=es --probe=fit`
- `node $QA/qa.mjs 1440 900 t10-nav --assert-nav`

Expected: exit 0, no console errors. Compare composition, not pixels:
- **`t10-s0` with shot-a1:** name on two lines, tabs with the accent indicator, summary, chips, View details; three plates exploded with dashed leaders, corner ticks and callouts on the right; rail with 01 active; odometer `01 / 11`.
- **`t10-part-s2` with shot-a3:** Pay Remember with part 3 selected, the gap above its plate widened, its callout inverted, its plate outlined in its accent.
- **`t10-1280-s4` with shot-a5:** SynthKeys with its cover, stack and spec plates.

---

### Task 11: Deep links

**Files:**
- Create: `src/features/project-sheet/deep-link.ts`, `src/features/project-sheet/deep-link.test.ts`, `src/sections/projects/projects-motion.test.ts`
- Modify: `src/features/project-sheet/project-sheet.ts` (use `deep-link.ts`), `project-sheet.test.ts` (two tests), `src/sections/projects/projects-motion.ts` (`reveal`), `src/app/client.ts`, `$QA/qa.mjs`

**Interfaces:**
- Consumes: `locateSlug` (Task 2); `ProjectsScene.reveal` (Task 10); `ProjectsSwipe` (Task 8); `requestRefresh`, `ScrollTrigger`.
- Produces:
```ts
// deep-link.ts
export const PROJECT_HASH_PREFIX = '#project-';
export function projectSlugFromHash(hash: string): string | null;   // null when not a project hash, empty or malformed
// projects-motion.ts
// ProjectsMotion.reveal(slug): resolves once the product is in place (or at once); never rejects
```

- [ ] **Step 1: Write the failing tests**

`deep-link.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { projectSlugFromHash } from './deep-link';

describe('projectSlugFromHash', () => {
  it.each([
    ['#project-pay-remember-admin-api', 'pay-remember-admin-api'], ['#project-a%20b', 'a b'],
    ['#projects', null], ['#project-', null], ['', null], ['#project-%E0%A4%A', null],
  ])('%j → %j', (hash, slug) => expect(projectSlugFromHash(hash)).toBe(slug));
});
```

`project-sheet.test.ts` (append):
- `it('waits for ready before opening a deep link')`: hash `/#project-mundial`, `ready` a pending promise → after `flush()` no fetch; resolve it, `flush()` → the fetch for `mundial`.
- `it('ignores a malformed project hash')`: hash `/#project-%E0%A4%A` → `initProjectSheet(null)` does not throw, no fetch, the dialog stays closed.

`projects-motion.test.ts` (`// @vitest-environment happy-dom`, `projectsMarkup([2, 1, 3])`, `window.matchMedia` stubbed to never match, so no mode mounts and `reveal` takes the static path; `Element.prototype.scrollIntoView` spied):
- `it('resolves without scrolling for no slug or an unknown slug')`: `reveal(null)` and `reveal('nope')` resolve, and `scrollIntoView` is never called.
- `it('scrolls to the part in the static layout')`: `reveal(<slug of product 2, part 1>)` resolves after calling `scrollIntoView` on `[data-xv-product="2"] [data-xv-panel="1"]` (test timeout 3s: the refresh wait is capped at 1500ms).
- `it('never rejects')`: with `scrollIntoView` throwing, the same `reveal` still resolves.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/features/project-sheet src/sections/projects/projects-motion.test.ts`. Expected: FAIL: the module is missing, and the malformed hash throws `URIError`.

- [ ] **Step 3: Implement**

- **`projectSlugFromHash`:** the prefix must match; the rest is decoded with `decodeURIComponent` inside `try`, and an empty or undecodable rest gives `null`.
- **`project-sheet.ts`:** replace `HASH_PREFIX` and its local `slugFromHash` with `PROJECT_HASH_PREFIX` and `() => projectSlugFromHash(location.hash)`. Behaviour is otherwise unchanged.
- **`reveal(slug)`** in `initProjectsMotion` (spec Resolved item 4), wrapped in `try … catch {}`:
  1. Return when there is no slug, or `locateSlug(<[data-xv-slug] per product>, slug)` is null.
  2. `await nextRefresh()`: resolve on the next ScrollTrigger `refresh` event after `requestRefresh()`, or after 1500ms, whichever comes first.
  3. Pinned (`active` scene): `active.reveal(product, part)`.
  4. Swipe: scroll the page to the track at once (`lenis.scrollTo(track, { immediate: true, force: true })` or `track.scrollIntoView({ block: 'start' })`), then `swipe.scrollTo(product, { immediate: true })` and `swipe.select(product, part)`.
  5. Static: scroll at once to `[data-xv-product="p"] [data-xv-panel="k"]` the same way.
  6. `await` one animation frame.
- **`client.ts`:** `initProjectSheet(smooth.lenis, preloader.done.then(() => projects.reveal(projectSlugFromHash(location.hash))))`. The sheet's own `ready` contract does not change: it opens the deep link only after `reveal` has placed the product.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test src/features/project-sheet src/sections/projects`. Expected: PASS, with every existing sheet test unchanged.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm check`. Expected: green.

Extend `qa.mjs`:
- **`--probe=deeplink=<slug,…>`:** for each slug, load `/<locale path>#project-<slug>` fresh.
  - Assert `html.sheet-open` within 5s.
  - Pinned: `[data-xv-product="p"][data-xv-active]` with tab k selected. Swipe: the rail marks p and card p's tab k is selected. Static: panel k's top within ±2 of stuckTop.
  - Press Escape and wait 0.6s: scrollY unchanged ±2, the same product and part still shown, and the hash gone.
- **`--probe=sheet`** (pinned):
  - Jump to step 6 and select part 1 there. Click its "View details", wait for `html.sheet-open`, record scrollY.
  - Press Escape: scrollY ±1, product 6 still active with part 1, focus on that "View details" button, exactly one `[data-xv-shown]`.

Run, each separately:
- `node $QA/qa.mjs 1440 900 t11-dl --probe=deeplink=worktracesearch,pay-remember-admin-api,monthly-reports-api`
- `node $QA/qa.mjs 1440 900 t11-dl-es --locale=es --probe=deeplink=pay-remember-admin-api,monthly-reports-api`
- `node $QA/qa.mjs 1440 650 t11-dl-static --probe=deeplink=pay-remember-admin-api`
- `node $QA/qa.mjs 1440 900 t11-dl-reduced --reduced --probe=deeplink=daylo-api`
- `node $QA/qa.mjs 390 844 t11-dl-swipe --locale=es --probe=deeplink=pay-remember-admin-api`
- `node $QA/qa.mjs 1440 900 t11-sheet --probe=sheet`

Expected: exit 0 for each, with no console errors.

---

### Task 12: Full QA pass

**Files:**
- Modify: `$QA/qa.mjs` (probes). There are no source changes unless a check fails. A failure is fixed in the task that owns the code, and that task's verification is re-run.

**Interfaces:**
- Consumes: everything above. If the Resume `qa.mjs` already has `modes`, `jump`, `enter` or `a11y` probes, port them; otherwise implement them as below.

- [ ] **Step 1: Add the probes to `qa.mjs`**

**`--probe=modes`:**
1. Load at 1440×650 (static with JS). Snapshot every element under `[data-xv]` as `tag|class|style|aria-selected|aria-current|tabindex|role|disabled|src|srcset|data-xv-*`, plus the text of every leaf. Before every snapshot, await `Promise.all(document.getAnimations().map((a) => a.finished))`.
2. Reload at 1440×900, `--step=3`, select part 1, wait 2s, then switch to 1440×650 and wait 1s.
3. Assert the snapshot equals step 1's, and that there is no `[data-pinned]`, `--pin-length`, `--xv-pw` or `.xv-line`. Then click rail tick 5 and assert product 5's top lands at stuckTop ±2 (the static jump handler survived the switch).
4. Switch back to 1440×900 and wait 1.5s. Assert `[data-pinned]` is back, exactly one product `[data-xv-active]` (number 3), and its plates at opacity 1.
5. Repeat steps 2–4 by toggling `prefers-reduced-motion: reduce`.
6. For swipe, take the reference snapshot from a fresh load at 900×800, then repeat steps 2–4 with 900×800 as the fallback size; the rail click must scroll the track to card 5.

**`--probe=jump`:** port it from Skills, with the Projects stage. Fail when any frame has `|ΔstageTop| > |ΔscrollY| + 1` at the pin start or end. Print the frame-time p95 and max.

**`--probe=enter`:**
1. Load `/#contact`, wait, and wheel up until pin progress is about 0.45.
2. Assert exactly one `[data-xv-active]` with computed opacity 1, its plates at opacity 1, and its callouts' text equal to their server text.
3. Call `Page.reload`, wait, and assert the same.

**`--probe=a11y`** uses `Accessibility.getFullAXTree`:
- Pinned: 11 tablists named `Parts of …`, 22 tabs named `NN <part> <full title>`, 11 visible tabpanels each with one "View details" button; 11 enabled rail buttons named `NN <product name>`; no node `aria-live`; no node inside `[aria-hidden]` focusable.
- Static (`--reduced`): 22 "View details" buttons, 0 tabs, every part `h4` in the tree.
- Tab from product 0's last control reaches product 1's selected tab, and product 1 is `[data-xv-active]` within 2.5s. ArrowRight then selects tab 1.

- [ ] **Step 2: Run the matrix**

| Run | Expected |
|---|---|
| 1440×900 en: `--step=0,2,4,10`, `--probe=jump`, `--probe=a11y`, `--probe=assemble`, `--probe=rapid`, `--assert-nav` | matches the prototype shots in composition; no jump; a11y ok; assemble ≤ 1300ms; one product after the burst; nav ok |
| 1280×800 en: `--step=2,10` | HUD hint, callouts and rail clear of the 60px rail strip (`--pin-safe-right`) |
| 1280×700 en and es: `--probe=fit`, `--step=2` | Review Focus 1: nothing clipped, Pay Remember tabs wrap |
| 1440×900 es: `--step=0,10`, `--assert-nav` | Spanish HUD, meta "3 partes", footer "Fin de la sección"; the locale curtain and anchors work |
| 1440×900: `--probe=modes`, `--probe=enter`, `--probe=sheet` | Review Focus 4 and 5 |
| deeplink runs of Task 11 | Review Focus 3 |
| 1440×900 `--dark --step=2`; 390×844 `--dark` | plate edges, callouts, selected outline and accent words legible on dark paper |
| 1440×900 `--reduced --full`, `--nojs --full`; 390×844 en and es `--nojs --full` | static and swipe complete |
| 320×700 `--probe=overflow` en and es; 1000×800 `--card=10`; 390×844 `--card=10 --part=1` | swipe complete, no horizontal overflow, last card reachable |

Expected: every run exits 0 with no console errors or exceptions. The jump-probe frame-time p95 is at most 20ms in headless Chrome; report the numbers.

- [ ] **Step 3: Verify the build gates and the dirty tree**

Run: `pnpm test && pnpm check`. Expected: green.

Run, each separately:
- `git -C $REPO status --short > $QA/git-status-after.txt`
- `git -C $REPO diff --stat > $QA/git-diffstat-after.txt`
- `fd -t f . $REPO/src -X sha1sum | sort -k2 > $QA/hashes-after.txt`
- `diff $QA/hashes-before.txt $QA/hashes-after.txt`

Expected: the hash diff lists only paths named in this plan's Files lists: new and changed files under `src/sections/projects`, the deleted `ProjectCard.astro` and `src/features/collection-filter/*`, `src/features/project-sheet/{deep-link.ts,deep-link.test.ts,project-sheet.ts,project-sheet.test.ts}`, `src/shared/lib/swipe-track{,.test}.ts`, `src/i18n/{types.ts,content/en.ts,content/es.ts,sections.test.ts}`, `src/app/client.ts` and `src/styles/global.css`. No other hash may change, and no pre-existing path may disappear.
