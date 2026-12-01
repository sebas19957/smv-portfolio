# Pinned sections redesign: Skills, Resume, Featured Projects

Date: 2026-11-30. Branch: `portfolio-v4-motion` (local only, never pushed).
Builds on the motion spec `2026-11-27-motion-redesign-design.md` (the "Blueprint in construction" concept).

## Why this change

The owner finds three sections too long and too heavy on text:

- **Skills:** 57 cells, which is about 15 rows at 4 columns and 29 at 2.
- **Resume:** 3 jobs with 6–9 responsibilities, 3–5 achievements and up to 22 tech chips each, plus 3 education entries.
- **Featured Projects:** 22 cards.

They want these sections to look much shorter and much better. The motion should be fluid, surprising and "not the same animations as always", while staying intuitive.

**Hard rule from the owner: do not summarize, shorten or drop any content.** Only the presentation changes.

## Goals

- **Desktop:** each section takes one pinned viewport, and scrolling drives what it shows.
- **Complete content:**
  - every skill with its level;
  - every responsibility, achievement, description, tech chip and education entry;
  - every project part, with its "View details" sheet and its links.
- **Visual language:** the motion is new, but it stays inside the existing blueprint language: paper and ink, 1px hairlines, `.tick` crosshairs, mono HUD labels that decode, numbers that count, one accent per item, no radius, no shadows.
- **Intuitive:** it must be obvious that scrolling advances the section. Each section also has explicit controls to jump straight to a step.

## Non-goals

- Changing existing copy. New HUD and UI labels are the only new text.
- Redesigning any other section.
- WebGL or 3D libraries.

## Anti-goals

These make the change a failure even if it technically works:

- Content that is missing or unreadable without JavaScript, or with reduced motion.
- Nested scrollbars inside a pinned panel.
- A jump or layout shift when a pin starts or ends, or scrolling below 60fps.
- Altering scroll speed or forcing snaps. Pinning is fine; Lenis keeps its current feel, and there is no ScrollTrigger snap.
- Broken project-sheet deep links (`#project-<slug>`), nav anchors (`#skills`, `#resume`, `#projects`) or the locale curtain.

## Decisions made by the owner

1. **Desktop: "everything by just scrolling".** Each of the three sections pins, and scroll progress drives the content. This deliberately overrides the motion spec's "no scroll-jacking" anti-goal, for these three sections only.
2. **Mobile: horizontal swipe cards.** They use native CSS scroll-snap, with the section's indicator on top. Nothing pins on mobile.
3. **Projects are grouped by product.** 22 entries become 11 steps. Inside each product the visitor switches between its parts (App, Admin, API, Workers…), and every part keeps its own "View details" sheet.
4. **Chosen concepts**, picked from interactive prototypes:
   - Skills A, the periodic table with a camera.
   - Resume A, the dimension line (Spanish label: "cota").
   - Projects A, the exploded view.

## Approaches considered

| Approach | Verdict |
|---|---|
| Port the chosen prototypes into the existing architecture: server-rendered Astro markup, plus vanilla TS controllers using the Dispose pattern, `src/shared/motion/gsap.ts` (eases, `DUR`, `MQ`, `requestRefresh`), ScrollTrigger and the existing Lenis instance. | **Chosen.** It matches how every other section is built. No new runtime. |
| A framework island (React) per section. | Rejected. It adds a runtime and hydration cost for no gain, and the codebase is vanilla TS. |
| WebGL / Three.js for the exploded view. | Rejected. The CSS 3D prototype already runs at 60fps, and WebGL adds weight and accessibility problems. |

Concepts that were prototyped and rejected by the owner: Skills B (protractor dial), Resume B (sheet accordion), Projects B (plotter).

## Reference prototypes (source of truth for look and choreography)

They live in `.superpowers/brainstorm/188119-1796051069/content/`. The folder is gitignored, local only, and must not be deleted until the work ships.

- **`skills.html`:** the first prototype (A) on that page is the chosen one.
- **`resume.html`:** prototype A, plus the asset `resume-logos.js`.
- **`projects.html`:** prototype A, plus the assets `projects-*`.

The production result must match their look and motion. Their code is throwaway: rewrite it to project standards, don't paste it.

Screenshots of each are in the session scratchpad (`proto/<section>/shot-*.png`). They may be cleaned up, so the HTML files are authoritative.

## Shared architecture

### Modes

Each section has three presentation modes:

| Mode | When | What it is |
|---|---|---|
| **Static** | Baseline, no JS required | Complete and readable, stacked vertically, in the new visual design. Under 64rem the step lists become horizontal scroll-snap tracks through CSS alone. That is the mobile **swipe** mode, and it also works without JS. |
| **Pinned** | `MQ.desktop` (≥64rem and fine pointer) and motion allowed | The JS enhancement. The section's stage pins and a scrubbed timeline drives the steps. |
| **Reduced motion on desktop** | Desktop with reduced motion | The static stacked layout. No pin, no camera, no explode. |

### Mode switching

- Use `gsap.matchMedia()` so modes switch on resize or a preference change, and everything cleans up.
- Each controller returns a `Dispose`, like the existing features.

### Step model

- A pure function maps a scroll progress (0–1) and the section's step weights to `{ step, localProgress }`. Unit-test it.
- Per-step distance is a tunable constant. Start around 80–100vh per step and tune by feel.
- Long Resume jobs may weigh more than short ones.

### Navigation controls

- Every section has explicit jump controls:
  - Skills: the category bar.
  - Resume: clicking a span on the ruler.
  - Projects: the 11-tick rail.
- A jump scrolls with Lenis to that step's start. It never teleports the timeline.

### Accessibility

- All content lives in the DOM in reading order.
- When `focusin` lands inside a step that is not active, scroll to that step.
- Part switchers are real tablists: buttons with `aria-selected` and arrow keys.
- Decorative layers (rulers, camera readouts, leader lines, plates) are `aria-hidden`.
- Live readouts are not announced.

### Performance and lifecycle

- Animate only transform, opacity and clip-path. Set `will-change` only while a section is active.
- Lazy-load project images per step and preload the next step.
- Refresh with `requestRefresh()` after fonts and images settle.
- Sections must wait for `preloader.revealed`, like the other motion inits in `src/app/client.ts`.

### i18n

- Every new label (HUD text, controls, the "how to read a cell" key, legends, "Next", durations) goes into `src/i18n/types.ts`, `en.ts` and `es.ts`.
- Durations and dates use locale-aware formatting.

### Colors

Category and product accents come from the existing tokens and `section-accents` classes. Where a bright accent falls below 3:1 contrast, product names use the darker accent ink.

## Skills: periodic table with a camera

### Sheet

- All 57 skills form one blueprint sheet, laid out like the prototype: two category columns on the left, a block in the middle, a block on the right, and AI on its own row underneath.
- **Cell:** brand logo, short name, level as the "atomic number" in mono, a micro level bar, and an index.
- The empty top centre holds the section heading and a "how to read a cell" key.
- The existing editor's note sits beside the AI row.

### Pinned sequence

1. **Overview** of the full sheet.
2. **Seven category stops.** The camera (a transform on the sheet) flies to each block. On long moves it pulls back briefly between stops. Other blocks dim. Blue viewfinder corner brackets lock onto the target. Column and row rulers track the camera, and the top bar shows `CAM X · Y · ZOOM`.
3. **Final zoom-out** to the whole lit table, where the key is replaced by a legend.

### Side panel (per category)

- The title decodes.
- Each skill gets its full name and a full meter, as in today's `SkillCell` meter: the needle sweeps and the readout counts up.
- A small level-spectrum chart, plus mean and peak.

### Category bar

- Seven buttons along the bottom.
- It replaces the current `FilterBar` for skills; clicking a button jumps to that stop.

### Other modes

- **Swipe (mobile):** one card per category, with its cell grid and list meters. The category bar acts as the indicator.
- **Static:** the full table plus a list per category, with no camera.

### Code this replaces

The layout in `SkillsSection.astro` and `SkillCell.astro`, the batch reveal in `skill-meters.ts`, and the use of the collection filter for skills.

## Resume: dimension line ("cota")

### Header ruler

- The time scale runs from **NOW on the left back to 2019**, newest first. Years are major ticks, quarters are minor ticks.
- Two lanes: **WORK** with the 3 job spans, and **EDU** with the 3 education spans placed by period.

### Playhead

- A blue hairline with a crosshair and a live `YYYY·MM` tag, moved by scroll.
- The active span fills behind the playhead, and finished spans turn hatched.
- The active span gets a technical dimension line: arrowheads, extension lines and the duration.
- **Duration:** count months inclusively and format by locale, e.g. "4 yrs", "1 yr 7 mo".
- **"Present"** is the build date. Never hard-code it.
- The crosshair must not cover span labels (a rough edge in the prototype).

### Job panel

- **Header:** an index chip, the role in display type, the company in accent mono, and the description.
- **Meta table:** period, location, span.
- **Columns:**
  - Tasks and duties, with an `n / total` counter.
  - Achievements, with outlined accent numerals and the highlighted figures (30%, 40%).
  - Stack, with chips that stamp in.
- **Inside a job's step**, local progress moves the lists through masked windows: responsibilities first, then achievements, with one highlighted "current" line. There is never a nested scrollbar.
- **Job swap:** the outgoing text exits through masks and the new text rises and decodes. The header height stays fixed, so only the content changes.
- **End of the sequence:** the playhead sweeps to the EDU lane and the 3 education entries light up in turn.

### Other modes

- **Swipe (mobile):** one card per job plus one for education. A mini ruler on top shows the position. Each card shows its whole content stacked, with no in-card progress effect.
- **Static:** everything stacked in the new visual style.

### Code this replaces

The layout in `ResumeSection.astro`, `ExperienceRow.astro` and `EducationCell.astro`, and the choreography in `resume-motion.ts`.

## Featured Projects: exploded view

### Data

- Group `PROJECTS` (`src/i18n/content/projects.ts`) by `product` at build time, with a pure, tested function.
- Product order is the order of first appearance, and part order within a product follows data order. That gives 11 products.
- The data file does not change.

### Left column

- **Product name** with its accent word, plus its category (Work / Personal).
- **Part tablist:** `01 APP · 02 ADMIN · 03 API…`.
- **Active part:** its summary, team note when present, and tech chips.
- **Actions:** "View details ↗" (the existing `data-project-open=<slug>` sheet) and the part's existing demo / site / code links.
- **Counter:** a big rolling `03 / 11`.

### Right stage

- An axonometric CSS 3D scene. Each part is a plate:
  - frontend and web parts show the cover;
  - mobile parts show three screens;
  - backend and workers parts show a stack-logo plate, reusing the `ProjectStackCover` look.
- Single-part products get extra stack, spec and base plates, so they still look rich.

### Motion

- **Entering a product:** plates drop in stacked, then explode along Z, with dashed leader lines, corner ticks and decoded callouts such as "01 — APP · React Native 0.85".
- **Time limits:** keep the assemble at 1.2s or less, and make it interruptible by further scrolling. The prototype's ~2.5s is too slow.
- **Selecting a part**, by tab or by clicking its plate, widens the gap above that plate so it is fully visible. The left panel and the accent sync to that part.
- **Leaving a product:** plates collapse and sink while the next product drops in.
- **Tilt:** a slight tilt with scroll and pointer, off under reduced motion.

### Navigation

- A right rail of 11 clickable ticks, and a "Next: <product>" footer.

### Behaviour changes (builder's call, flagged to the owner)

- **The All / Work / Personal filter is removed.** The rail replaces it, and each product shows its category.
- **The stretched whole-card link to the live URL goes away.** Links stay available as explicit buttons.

### Deep links

`#project-<slug>` still opens the sheet. It also scrolls to that product and selects that part.

### Other modes

- **Swipe (mobile):** one card per product with a flat cover, part tabs, summary, chips, "View details" and links.
- **Static:** a list of products, each with its parts and actions.

### Code this replaces

The grid and cards in `ProjectsSection.astro` and `ProjectCard.astro`, and the collection filter for projects. `ProjectStackCover` visuals and the project sheet (`project-sheet.ts`, `sheet-loader.ts`) are kept.

## Already done in this session (context, not in scope)

These are uncommitted:

- The hero portrait now sits above the name.
- The preloader counter is centred, with a progress hairline.
- Project-sheet routes use `lang-<locale>`, to dodge Astro's i18n 404 on a bare `en` segment.
- Sheet styles now load in dev.

## Testing

- **Strict TDD, Vitest:**
  - step/progress mapping;
  - product grouping;
  - timeline date → position, and duration formatting (inclusive months, both locales);
  - camera stop computation (block bounds → transform);
  - new i18n keys present in both locales.
- **Existing checks:** existing tests keep passing, and `pnpm check` stays clean.
- **Visual QA:**
  - headless screenshots at 1440×900, 1280×800 and 390×844, compared against the prototypes;
  - reduced motion;
  - no-JS rendering;
  - no console errors;
  - a 60fps scripted scroll;
  - pin start and end with no jump;
  - nav anchors and `#project-<slug>` deep links still work in both locales.

## Delivery

- Three work units, one per section, in this order:
  1. Skills
  2. Resume
  3. Projects

  Complexity increases along that order.
- Each unit is reviewed before the next starts.
- No commits or pushes unless the owner asks. The branch stays local.

## Resolved after builder review

These are the designer's calls; the owner can override any of them.

1. **Spec versus prototype.**
   - Where this document states a rule (assemble at 1.2s or less, crosshair clear of labels, no snapping), the document wins.
   - Elsewhere the prototypes are the reference for composition, hierarchy and choreography. They are not pixel targets.
   - **Viewports:** pinned mode needs a viewport of at least 1024×700. Below 700px of height on desktop, the section uses the static stacked layout.
   - **Short desktop heights from 700px up:** the stage scales its type and spacing with `clamp()`/`svh`, so the complete content of the active step fits. Resume lists already flow through their masked windows.
2. **Nav, ScrollRail and anchors.**
   - The pinned height belongs to the section's own box, so `#skills`, `#resume` and `#projects` stay "active" across the whole pinned range in `nav-scroll.ts`, `nav-indicator.ts` and `scroll-rail.ts`.
   - Anchors land at the pin start, which is the overview or first step.
   - Verify these features after each unit. Change them only if they break.
3. **Pin mechanism: CSS `position: sticky`, not the ScrollTrigger `pin`.**
   - In pinned mode JS adds a class that gives the section a computed height (steps × per-step distance), and the stage sticks at the top.
   - ScrollTrigger is used only to read scrubbed progress.
   - This avoids pin-spacer reparenting and jumps, and works with the existing Lenis-on-`gsap.ticker` sync (Lenis scrolls the window natively), so no `scrollerProxy` is needed.
   - Without JS, or with reduced motion, the class is never added.
4. **Sheet, curtain and deep links.**
   - Opening the project sheet keeps the scroll position and the timeline state. The sheet already stops Lenis while open.
   - On first load with `#project-<slug>`: wait for `preloader.done` and the refresh, compute that product's step start, scroll there instantly (no animation), select the part, then open the sheet.
   - The locale curtain needs nothing new.
5. **Skills data.**
   - Categories already exist on `SkillFact`. The 7 stops are one per category whatever its size; per-step distance may be weighted by item count.
   - Add an optional `short` display name to `SkillFact` for the few long names (e.g. "Redux TK", "styled-c."). The full name stays in the side panel and as the accessible name.
   - The block positions (two left columns, middle, right, AI row) live in a layout constant in the skills section, not in the data.
   - The editor's note is the existing `skills.note` copy.
6. **Projects plates.**
   - Plates use only existing data: cover and screenshots (`project-media.ts`), stack, kind, part, category, links and team.
   - A single-part product's extra plates are a stack plate (its logos), a spec plate (kind, part, category, links as mono labels) and a plain base plate. No new copy.
   - A part without a cover uses the existing `MediaPlaceholder` look on its plate.
   - A mobile plate shows up to three screenshots when the data has them, otherwise one.
7. **Resume dates.**
   - The `period` strings are free-form copy, e.g. "May 2025 - Present" and "2017 - 2025".
   - Add structured `start` / `end` (`YYYY-MM`, with `end: null` for current) to `ExperienceFact`, and add a small language-independent education facts list in `profile.ts`.
   - For year-only education periods, use January to December.
   - The display strings stay from the copy. Only position and duration use the structured dates.
   - "Present" is the build date.

## Left to the builder

- Per-step scroll distance and the weights per step.
- Exact sizes and easing details within the motion tokens.
- How list progress is split across a job's step.
- The camera-math implementation.
- The lazy-loading strategy.
- Component decomposition. The owner prefers atomic design and container/presentational components; keep sections screaming-architecture style under `src/sections/<name>/`.
