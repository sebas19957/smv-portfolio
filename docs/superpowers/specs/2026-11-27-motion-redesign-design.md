# Motion redesign: "Blueprint in construction"

Branch: `portfolio-v4-motion` (local only, never pushed). Tests are deferred by the owner. This work unit covers motion, layout distribution and the initial load only.

## Intent

The owner wants the portfolio to feel like an Awwwards-level site: fluid, modern and intuitive, with no jank, no errors and nothing that reads as a generic AI template. The site keeps its current visual language. Layouts get bolder distributions and the site gets far more motion, all of it built on GSAP.

## Visual language to keep (do not restyle)

- Warm paper `--bg`, near-black `--ink`, a 1px hairline grid, T-shaped `.tick` crosshairs, sticky numbered mono eyebrows, no border radius and no shadows.
- Archivo Variable at 118% width for display type, Inter for body text and Geist Mono for HUD labels.
- One electric blue `--accent`, plus one vivid accent word per section (`section-accents.ts`, `.accent-*`).

## Motion concept

The page is a technical drawing being built in front of the viewer. Nothing simply fades up; every motion is construction.

| Instead of | Use |
|---|---|
| A generic fade-up | Hairlines draw, crosshairs register (rotate and snap), mono labels decode (scramble), and type rises out of masked lines like plotter output. |
| Decoration | Counters, rulers and meters. Numbers count; they never just appear. |
| Mixed rhythms | One rhythm: every tween uses the shared eases and durations below. |

**Anti-goals.** These would make it a failure even if it technically works:

- Gradient blobs, glassmorphism, bouncy or elastic UI easing, or emoji.
- Blur filters on large areas.
- Scroll-jacking that fights the user.
- Everything animating at once.
- Any layout shift.
- Any console error.
- Anything that hides content from screen readers or keyboard users.
- Content that is invisible without JS.

## Motion tokens

Create one module, `src/shared/motion/gsap.ts`. It registers plugins once and is the only place that does. Every feature imports `gsap` from it.

**Plugins.** GSAP 3.15 includes all of these for free: ScrollTrigger, SplitText, CustomEase, Flip and ScrambleTextPlugin.

**Eases** (create them with CustomEase):

| Token | Curve | Use for |
|---|---|---|
| `smv.out` | `0.16,1,0.3,1` | Entering |
| `smv.inOut` | `0.76,0,0.24,1` | Wipes and curtains |
| `smv.in` | `0.7,0,0.84,0` | Exits |

**Durations:**

| Token | Value |
|---|---|
| `micro` | 0.25 |
| `base` | 0.6 |
| `reveal` | 1.0 |
| `curtain` | 1.1 |

**Staggers:**

| Token | Value |
|---|---|
| `chars` | 0.022 |
| `words` | 0.04 |
| `lines` | 0.09 |
| `items` | 0.06 |

Exits run at about 65% of the enter duration.

**Gating.** Everything runs inside `gsap.matchMedia()` with `(prefers-reduced-motion: no-preference)`. Desktop-only effects (pinning, cursor, magnetic) also require `(min-width: 64rem) and (pointer: fine)`. Reduced motion shows the final state immediately, with at most short opacity fades. Every init returns a disposer (`shared/lib/dispose.ts`) and is wired in `src/app/client.ts`.

**Performance rules:**

- Animate only `transform`, `opacity` and `clip-path`.
- Remove `filter: blur` from `REVEAL_FROM`.
- Use `gsap.quickTo` for pointer-driven values.
- Never read layout inside scroll or ticker callbacks; measure on refresh only.
- Run SplitText only after `document.fonts.ready`, with `autoSplit: true` and `onSplit()` returning the tween, so that resizing re-splits cleanly.
- Use `mask: 'lines'` for masked line reveals.
- Use `ScrollTrigger.batch` for grids.
- Pin only on desktop.
- After any change that alters page height (preloader exit, filters, pins), call `ScrollTrigger.refresh()` once, debounced.

## 1. Preloader (new: `src/features/preloader/`)

**Markup.** `Preloader.astro` is rendered as the first child of `<body>` in `PortfolioPage.astro`. It is `aria-hidden="true"`, `position: fixed`, at a z-index above the nav, and uses the `--bg` background. It must be visible from the very first paint without waiting for JS. Its CSS shows it only when `html.js-motion` is set and `(prefers-reduced-motion: no-preference)` holds. Otherwise it is `display: none`, so no-JS and reduced-motion visitors never see it.

**Composition.** It reuses the page's own blueprint geometry so that the hand-off is seamless:

- Two vertical hairlines at exactly the `.frame` inline edges (`--frame-max`, centered).
- One horizontal hairline at `--nav-h`.
- Corner `.tick` crosshairs.

On top of that geometry, three elements are drawn:

- **Bottom-left: a huge counter.** It reads `000` to `100` in the display face at 118% width, about `clamp(5rem, 16vw, 14rem)`, with `font-variant-numeric: tabular-nums`. Each digit is a masked column that rolls.
- **Top-left: a mono HUD line.** It shows `SMV / PORTFOLIO — <year>`.
- **Top-right: a mono status line.** It decodes with ScrambleText through the steps fonts → portrait → layout → ready. These strings live in i18n and carry no technical jargon overload.

The SMV logo sits small, near the HUD.

**Progress is real, never fake.** It is a weighted target:

| Signal | Weight |
|---|---|
| `document.fonts.ready` (all three families) | 35% |
| The hero portrait `img.decode()` | 35% |
| `window` `load` | 30% |

The displayed counter eases toward the target with a `quickTo`-style chase, so it never jumps and never goes backwards.

**Timing:**

| Visit | Minimum time on screen |
|---|---|
| First visit of the session | 1.4s |
| Repeat visit (`sessionStorage['smv:visited']`) | 0.45s |

The quick mode is decided by the inline `MotionGuard` script, which sets `html.preload-quick`. The hard cap is 4.5s; after it the preloader exits whatever the progress is.

**Exit**, total about 1.2s:

1. The digits roll up and out.
2. The status line scrambles to "ready".
3. The panel lifts with `clip-path: inset(0 0 100% 0)`, using `smv.inOut` at `curtain` duration.
4. During the lift, the hero content beneath translates from `y: 6vh` to `0` (transform only).
5. The vertical hairlines stay and become the real frame lines.
6. At about 55% of the lift, the preloader resolves its `revealed` promise. The hero entrance starts on it.

**During preload:**

- Lenis is stopped and `html` has `overflow: hidden`.
- The `MotionGuard` 3s failsafe must not reveal content behind the overlay too early. The preloader owns the failsafe while it is active: it clears `window.__motionFailsafe` and arms its own at the hard cap, so that if JS fails the overlay removes itself through a CSS animation fallback.
- Once done, the preloader removes itself from the DOM, restores scroll and calls `ScrollTrigger.refresh()`.
- Deep links (`#project-slug`, `#section`) still work after the exit.

**Contract.** The preloader exposes `{ revealed: Promise<void>, done: Promise<void> }`. `initIntro` and the hero entrance wait on `revealed` instead of starting on page load. The existing fast-forward-on-input stays for the intro, but the preloader cannot be skipped before the content is ready.

## 2. Global systems

**Cursor** (new: `src/features/cursor/`). Fine pointer and desktop only, not under reduced motion.

- A 6px dot follows exactly. A 40px ring trails it (`quickTo`, about 0.45s, `power3`).
- `mix-blend-mode: difference` with a white fill.
- Hide the native cursor with `html.has-cursor` except over `input`, `textarea`, `select` and `[contenteditable]`, where the custom cursor fades out.

States are driven by `data-cursor` attributes and event delegation, not per-element listeners:

| State | Effect |
|---|---|
| default | dot and ring |
| link or button | the ring scales to 1.5 and the dot hides |
| `view` (project cards) | the ring grows to 96px, fills with `--ink` and shows an i18n label (VIEW / VER) |
| `drag` (horizontal tracks) | label DRAG / ARRASTRA |
| hidden | over the scroll rail and dialogs |

The cursor is `pointer-events: none` and `aria-hidden`.

**Magnetic** (new: `src/features/magnetic/`). It applies to `[data-magnetic]`: the hero CTAs, the nav CTA, the theme toggle, the contact submit and the footer CTA. The element translates toward the pointer by up to 30% of its size and its inner label moves by up to 50% (parallax). On leave it returns with `smv.out` over 0.7s. It is desktop and fine pointer only.

**Text motion** (new: `src/features/text-motion/`). Expose small helpers and use them everywhere:

- `revealLines(el)`: SplitText lines with a mask, `yPercent: 110` to `0`, stagger `lines`, at `reveal` duration.
- `revealChars(el)`: chars with a mask, for display titles and the hero.
- `decode(el)`: ScrambleText over the original text, with a mono-safe charset of uppercase letters, digits and `/·—`. It runs once on enter.
- `scrubHighlight(el)`: SplitText words go from opacity 0.16 to 1, scrubbed across the element's scroll range.
- SplitText must use `aria: 'auto'`, so the split element keeps an `aria-label` and the pieces are `aria-hidden`.
- Headings follow the existing rule in `revealFrom`: wait with opacity only, never `visibility:hidden`.

**Section choreography** (upgrade `src/features/reveal/reveal.ts`, keeping the attributes and the `motion-ready` handshake). For every `[data-choreo]`:

1. The full-bleed rule draws from left to right (`scaleX`, `smv.inOut`).
2. The ticks register: they rotate from 90° to 0° and scale from 0 to 1.
3. The eyebrow text decodes.
4. `h2.heading-xl` rises by masked chars, with words grouped so they never break mid-word.
5. The accent word gets a color wipe: a `clip-path` sweep of the accent color over the ink word.
6. The `.lead` paragraphs reveal by lines.

Other `[data-reveal]` blocks fade and translate 24px (no blur). Grids use `ScrollTrigger.batch` with an `items` stagger.

**Nav** (`src/features/navigation/`):

- Past the hero, the nav hides on scroll down (`yPercent: -100`, 0.4s) and shows on scroll up. Read Lenis direction and velocity; do not add a scroll listener.
- A 1px scroll-progress hairline at the bottom of the nav, `scaleX` scrubbed over the whole page.
- The active-link pill becomes one shared indicator that slides between links using `Flip` or a measured `quickTo` x/width. Measure on resize only.
- The mobile menu opens as a full-screen panel with a `clip-path` wipe from the top. Its links are large display type revealed by masked lines with a stagger. Focus handling and Escape-to-close stay as they are.

**Theme toggle.** Use the View Transitions API when it is available: `document.startViewTransition(applyTheme)`, with `::view-transition-new(root)` animating a `clip-path: circle()` from the toggle button's center, over 0.7s with `smv.inOut`. When View Transitions are unsupported or reduced motion is on, keep the current `theme-anim` behavior.

**Locale switch curtain.** Clicking `[data-locale-link]` covers the screen with a panel in the preloader's style: it wipes in from the bottom over 0.6s, then the browser navigates. Hash preservation stays as it is. The new page's preloader runs in quick mode, so the transition reads as one continuous motion.

**Lenis.** Keep the current setup (ticker-driven, `lagSmoothing(0)`). Expose velocity and direction to features through a tiny store, for example `onScroll(cb)`, instead of each feature subscribing separately.

## 3. Sections: distribution and motion

**Hero**

- **Distribution.** The name scales up to dominate the frame, about `clamp(3.25rem, 8.6vw, 9rem)`, with lines allowed to run edge to edge inside the frame. The portrait stays bottom-right and slightly overlaps the second name line on desktop, so the text and the image share space. The CTA row and the social group align to the left in a tighter column below the typed line.
- **Entrance.** It starts on the preloader's `revealed`. The existing name treatment plays as it does now (keep the `NameMotion` contract and CLS-safe locked cells). The portrait reveals by `clip-path` inset from the bottom while its inner image scales from 1.25 to 1, at `curtain` duration. The status card slides in with its numbers counting. The CTAs and socials reveal with an `items` stagger.
- **Scroll-out** (scrub, desktop):
  - The two name lines drift apart horizontally: line 1 `xPercent -6`, line 2 `xPercent +6`.
  - The portrait parallaxes (`yPercent -12`) and its card lags behind.
  - The hero copy dims to 0.35 opacity at the end.

**Tech marquee** (new strip between About and Skills, `src/features/marquee/`)

- Two rows of brand logos and names from `tech.ts`, running in opposite directions, each in mono or display type between hairlines.
- The base speed is constant. Lenis velocity boosts it and scroll direction flips it, smoothed with `quickTo`.
- It pauses offscreen through IntersectionObserver.
- Under reduced motion it renders as a static wrapped row.
- It has an `aria-hidden` visual layer plus a visually hidden list, or it is fully `aria-hidden` if the Skills grid already lists the same content.

**About**

- **Distribution** at ≥64rem: a 12-column grid.
  - The portrait (`MediaFrame`) takes columns 1–5 and is `position: sticky` below the nav and eyebrow.
  - Columns 7–12 hold the h2, then the first bio paragraph rendered as a large statement in display type (about `clamp(1.5rem, 2.4vw, 2.25rem)`), then the second paragraph, languages and the CV button.
- **Motion.** The statement uses `scrubHighlight`. The portrait reveals by a `clip-path` wipe, then its inner image parallaxes (`yPercent -8` to `8`, scrub). The frame crosshairs register.

**Skills**

- Keep the intro and the note. The note card wipes in from the right with `clip-path`.
- Cells reveal with `ScrollTrigger.batch`. The logo pops (scale 0.6→1) and the meter fills as it does now.
- **Filter changes use `Flip`.** Capture the state, toggle `hidden`, then `Flip.from` with `absolute: true`. Leaving cells fade and scale to 0.96 out; entering cells fade in. Run `ScrollTrigger.refresh()` on complete. This replaces the replayed reveal in `collection-filter.ts` for both the skills and projects scopes.

**Resume**

- **Distribution** at ≥64rem: in each `ExperienceRow`, the meta column (index, dates, role, company, chips) becomes `position: sticky` within its row, below the nav and subbars.
- A vertical progress hairline on the meta column's inner edge fills with `scaleY` scrubbed across the row.
- **Motion.** The row index counts up and the role title reveals by lines. The task and achievement items reveal with an `items` stagger as they enter. Chips pop with a stagger.
- **Education.** Cells reveal by `clip-path` from the bottom, and their index numbers decode.

**Projects**

- **Distribution.** Use 3 columns at ≥80rem instead of 4, so the media gets larger, and keep 2 columns at ≥40rem.
- **Motion.** Each card's media reveals by a `clip-path` inset from the bottom with its inner image scaling from 1.2 to 1. The text reveals after it. The cards use `data-cursor="view"`.
- **Hover** (desktop):
  - The media's inner image scales to 1.06 and follows the pointer by ±10px (`quickTo`).
  - The existing bar draws.
  - The num-badge rolls its digits once.
- **Filter.** Flip, as in Skills.
- **Project sheet** (`features/project-sheet`). Replace the `sheet-in` and `sheet-out` keyframes and the `CLOSE_MS` coupling with GSAP timelines:
  - Open: the backdrop fades in, the panel wipes in from the right with `clip-path` (`smv.inOut`, about 0.8s), and the content blocks reveal with an `items` stagger.
  - Close: the reverse at 65% of the duration, resolving a promise before `dialog.close()`.
  - Keep focus return, deep links, history behavior, `lenis.stop()` and `start()`, the lightbox and the fetch, unchanged.
- **Pre-existing bug to fix.** In `astro dev`, every prefetch of `/project-sheets/<locale>/<slug>/` returns 404, which produces 22 console errors. Find the root cause (route or prerender config versus the fetch URL), fix it so that both dev and `astro build && astro preview` serve the fragments, and confirm that the console is clean.

**Testimonials**

- **Distribution.** Instead of a three-column grid, show stacked cards. Each testimonial is a large card (quote in display type, author row) that is `position: sticky` at a staggered top offset. As the next card slides over it, the card underneath scales to 0.94 and dims (scrub, transform and opacity only).
- On mobile the cards stack normally with simple reveals.

**Philosophy**

- **Distribution** at ≥64rem: a pinned horizontal track. The section pins and vertical scroll drives the track's `x`. Each `--app` tile is a tall panel (about 70vh, width varying by its current span weight).
  - Inside each tile, the number parallaxes against the tile's movement using `containerAnimation`, and the tile text reveals by lines when the tile enters.
  - A mono progress counter (`01 / 08`) updates.
  - Use the `drag` cursor state.
- **Below 64rem** the tiles keep the vertical grid.
- **Closing quote.** The inverted closing quote reveals with `scrubHighlight`.
- **Pinning changes `scrollHeight`.** Make sure `scroll-rail.ts` recomputes its geometry and snap targets on the ScrollTrigger `refresh` event. Its body ResizeObserver may already cover this; verify it.

**Contact**

- The big `.contact-cta` heading rises by chars with a scrub tied to the section's entry, so the type assembles as you scroll in, and it settles fully before the form is reachable.
- The CTA button is magnetic.
- Form fields draw an underline hairline (`scaleX`) on focus, in CSS.
- The channels and follow links reveal with an `items` stagger.
- The form logic stays untouched.

**Footer**

- Add a giant full-width wordmark row ("Sebastián Mosquera") in display type, fitted to the frame width (measured once per resize). It rises by chars when the footer enters.
- The footer content gets a curtain feel: the inner wrapper translates from `yPercent -25` to `0`, scrubbed while the footer enters the viewport.
- The link columns reveal with an `items` stagger.

## 4. Constraints (must not break)

- Contact form posting, the project sheet fetch, deep links and history, the `/` and `/es/` routes with hash preservation, the theme pre-paint script (key `theme`), the section ids and `scroll-margin`, sticky eyebrows, z-order (nav 50, rail 39–40, eyebrow 30) and the scroll rail.
- No CLS. Image aspect frames stay. Split text must not reflow lines after fonts load.
- Accessibility: the skip link, heading semantics, `aria-hidden` on decorative layers, focus-visible on all controls, reduced motion everywhere, and the `--faint` AA contrast.
- New UI strings go through i18n (`src/i18n/types.ts`, `en.ts`, `es.ts`). Code, comments and copy are in English.
- Use no new dependencies. GSAP and Lenis are already present.

## 5. Phasing (single writer, sequential)

- **A — Foundation and first impression:** motion module, preloader, hero (distribution, entrance, scroll-out), nav, cursor, magnetic, theme View Transition, locale curtain, section choreography upgrade, and text-motion helpers.
- **B — Middle of the page:** About, tech marquee, Skills with Flip, Resume and Education.
- **C — Rest of the page:** Projects with Flip, hover and the GSAP project sheet, the project-sheet 404 fix, Testimonials stack, Philosophy horizontal track, Contact and Footer.

Each phase ends with these checks passing:

- `pnpm astro check` with 0 errors.
- `pnpm build`.
- A headless capture with no console errors or exceptions, using the QA script provided by the orchestrator.

The test suite is deferred by the owner; do not spend time updating tests in this unit.
