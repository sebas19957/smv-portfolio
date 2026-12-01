import type { Dispose } from '../../shared/lib/dispose';
import gsap, { DUR, EASE, STAGGER, ScrollTrigger, SplitText, fontsReady } from '../../shared/motion/gsap';

/*
 * Text motion helpers shared by every section. Each one splits (or scrambles) after the web fonts
 * are ready, plays once when its element scrolls in (or when the caller plays it) and returns a
 * controller whose `dispose` restores the original markup. They do not check reduced motion
 * themselves: call them inside a `gsap.matchMedia()` motion branch and dispose them in its cleanup.
 */

/** Mono-safe scramble charset: every glyph has the same advance in Geist Mono. */
export const DECODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/·—';

const SPLIT_CLASSES = { linesClass: 'tm-line', wordsClass: 'tm-word', charsClass: 'tm-char' } as const;

export interface TextMotionOptions {
  /**
   * ScrollTrigger vars merged over the default `{ trigger: el, start: 'top 85%', once: true }`.
   * `false` creates no trigger: the reveal waits for `play()` (e.g. inside an entrance timeline).
   */
  readonly scrollTrigger?: ScrollTrigger.Vars | false;
  /** Extra delay before the reveal, in seconds. */
  readonly delay?: number;
  /** Nothing is split or triggered before this resolves (e.g. the preloader's `revealed`). */
  readonly after?: Promise<unknown>;
  /**
   * SplitText `aria` mode. Default: `auto` (aria-label on the element, pieces hidden) for headings
   * and char splits; `none` for line and word splits, whose pieces keep whole words readable.
   */
  readonly aria?: 'auto' | 'hidden' | 'none';
}

export interface TextMotion {
  /** Resolves once the text is split and its start state applied. */
  readonly ready: Promise<void>;
  /** Plays the reveal now (the way to start one created with `scrollTrigger: false`). */
  play(): void;
  readonly dispose: Dispose;
}

interface SplitRecipe {
  readonly type: string;
  readonly mask?: 'lines' | 'words' | 'chars';
  /** Builds the reveal on the fresh split; returns the animation SplitText keeps in sync on re-split. */
  readonly build: (split: SplitText, timeline: gsap.core.Timeline) => void;
  /** Leaves the reveal to a scroll scrub instead of a one-shot trigger. */
  readonly scrub?: boolean;
}

const isHeading = (el: Element) => /^H[1-6]$/.test(el.tagName);

function ariaFor(el: Element, type: string, explicit?: TextMotionOptions['aria']): 'auto' | 'hidden' | 'none' {
  if (explicit) return explicit;
  return isHeading(el) || type.includes('chars') ? 'auto' : 'none';
}

/**
 * Shared split → reveal life cycle. The element waits with opacity only (never `visibility`), so
 * headings stay in the accessibility tree. `autoSplit` re-splits on resize / late font swaps and
 * SplitText carries the returned timeline's progress over to the new split.
 */
function splitReveal(el: HTMLElement, options: TextMotionOptions, recipe: SplitRecipe): TextMotion {
  let split: SplitText | null = null;
  let disposed = false;
  let playing = false;
  let current: gsap.core.Timeline | null = null;
  gsap.set(el, { opacity: 0 });

  const ready = Promise.all([fontsReady(), options.after]).then(() => {
    if (disposed) return;
    split = SplitText.create(el, {
      type: recipe.type,
      mask: recipe.mask,
      tag: 'span',
      aria: ariaFor(el, recipe.type, options.aria),
      autoSplit: true,
      ...SPLIT_CLASSES,
      onSplit: (self: SplitText) => {
        const trigger = options.scrollTrigger;
        const timeline = gsap.timeline({
          paused: trigger === false && !playing,
          delay: options.delay ?? 0,
          scrollTrigger:
            trigger === false
              ? undefined
              : { trigger: el, start: 'top 85%', ...(recipe.scrub ? {} : { once: true }), ...trigger },
        });
        recipe.build(self, timeline);
        // A timeline's trigger waits a tick before it measures. Measure it now, with the reveal
        // built: a later `ScrollTrigger.create` force-refreshes waiting triggers, and several
        // one-shot reveals already scrolled past (a deep link) then kill themselves in one pass,
        // which GSAP's refresh loop cannot survive (it throws and every later refresh stalls).
        timeline.scrollTrigger?.refresh();
        gsap.set(el, { opacity: 1 });
        current = timeline;
        return timeline;
      },
    });
  });

  return {
    ready,
    play: () => {
      playing = true;
      current?.play();
    },
    dispose: () => {
      disposed = true;
      current?.scrollTrigger?.kill();
      split?.revert();
      split = null;
      current = null;
      gsap.set(el, { clearProps: 'opacity' });
    },
  };
}

/** Lines rise out of their masks (`yPercent` 110 → 0), one `lines` stagger apart. */
export function revealLines(el: HTMLElement, options: TextMotionOptions = {}): TextMotion {
  return splitReveal(el, options, {
    type: 'lines',
    mask: 'lines',
    build: (split, tl) => {
      tl.fromTo(
        split.lines,
        { yPercent: 110 },
        { yPercent: 0, duration: DUR.reveal, ease: EASE.out, stagger: STAGGER.lines },
      );
    },
  });
}

/**
 * Wipes the accent color over accent words that rose in the ink color. Each letter carries an
 * accent copy of itself (pseudo-element) clipped by `--wipe`; one edge travels across the letters'
 * summed widths (measured once per split), so the color sweeps the word with a single hard edge.
 * See the `[data-wipe]` rules in `text-motion.css`.
 */
function accentWipe(chars: readonly Element[], tl: gsap.core.Timeline, at: number | string): void {
  const accent = chars.filter((char): char is HTMLElement => char instanceof HTMLElement && !!char.closest('.accent-word'));
  if (!accent.length) return;
  const words = [...new Set(accent.map((char) => char.closest<HTMLElement>('.accent-word')!))];
  const widths = accent.map((char) => char.offsetWidth || 1);
  const starts: number[] = [];
  const total = widths.reduce((sum, width) => (starts.push(sum), sum + width), 0);
  accent.forEach((char) => {
    char.dataset.char = char.textContent ?? '';
    char.style.setProperty('--wipe', '0');
  });
  words.forEach((word) => (word.dataset.wipe = ''));
  const edge = { x: 0 };
  tl.to(
    edge,
    {
      x: total,
      duration: DUR.base + 0.15,
      ease: EASE.inOut,
      onUpdate: () =>
        accent.forEach((char, i) =>
          char.style.setProperty('--wipe', String(Math.min(1, Math.max(0, (edge.x - starts[i]) / widths[i])))),
        ),
    },
    at,
  );
  tl.call(() => words.forEach((word) => delete word.dataset.wipe));
}

/**
 * Display titles: letters rise out of masked lines (words stay whole, so a word never breaks),
 * then any accent word gets its color wipe.
 */
export function revealChars(el: HTMLElement, options: TextMotionOptions & { readonly wipe?: boolean } = {}): TextMotion {
  return splitReveal(el, options, {
    type: 'lines,words,chars',
    mask: 'lines',
    build: (split, tl) => {
      tl.fromTo(
        split.chars,
        { yPercent: 110 },
        { yPercent: 0, duration: DUR.reveal, ease: EASE.out, stagger: STAGGER.chars },
      );
      if (options.wipe !== false) accentWipe(split.chars, tl, `-=${DUR.reveal * 0.55}`);
    },
  });
}

/**
 * Body statements: words brighten from 0.16 to full opacity, scrubbed across the element's scroll
 * range (default: from its top at 80% of the viewport to its bottom at 45%).
 */
export function scrubHighlight(el: HTMLElement, options: TextMotionOptions = {}): TextMotion {
  return splitReveal(
    el,
    { ...options, scrollTrigger: { start: 'top 80%', end: 'bottom 45%', scrub: true, ...(options.scrollTrigger || {}) } },
    {
      type: 'words',
      scrub: true,
      build: (split, tl) => {
        tl.fromTo(split.words, { opacity: 0.16 }, { opacity: 1, ease: 'none', stagger: 0.1, duration: 0.6 });
      },
    },
  );
}

/** Text leaves of `el`: bare text nodes are wrapped in spans so every leaf can be scrambled alone. */
function textLeaves(el: HTMLElement): HTMLElement[] {
  if (!el.children.length) return el.textContent?.trim() ? [el] : [];
  el.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const span = document.createElement('span');
      node.replaceWith(span);
      span.append(node);
    }
  });
  return [...el.children].flatMap((child) => (child instanceof HTMLElement ? textLeaves(child) : []));
}

/**
 * Scramble configuration shared by every decode (minus the `text` target). `trim: false` (missing
 * from the plugin's types) keeps edge spaces, e.g. " · Medellín" after a name; `tweenLength: false`
 * keeps the length fixed so proportional text cannot reflow its box.
 */
export const DECODE_SCRAMBLE = { chars: DECODE_CHARS, revealDelay: 0.12, speed: 0.7, tweenLength: false, trim: false };

/**
 * Scramble-decode timeline over the text of `el` (mono text only: every glyph of the charset has
 * the same advance there, so nothing reflows). Leaves start hidden and decode one `items` apart.
 */
export function decodeTimeline(el: HTMLElement, vars: { duration?: number } = {}): gsap.core.Timeline {
  const leaves = textLeaves(el);
  const tl = gsap.timeline();
  leaves.forEach((leaf, i) => {
    const text = leaf.textContent ?? '';
    const scramble = { text, ...DECODE_SCRAMBLE };
    gsap.set(leaf, { opacity: 0 });
    tl.set(leaf, { opacity: 1 }, i * STAGGER.items);
    tl.to(
      leaf,
      {
        duration: vars.duration ?? Math.min(1.1, 0.35 + text.length * 0.03),
        ease: 'none',
        scrambleText: scramble,
      },
      i * STAGGER.items,
    );
  });
  return tl;
}

/** Decodes the mono text of `el` once, when it scrolls in (or on `play()` with `scrollTrigger: false`). */
export function decode(el: HTMLElement, options: TextMotionOptions = {}): TextMotion {
  let disposed = false;
  let playing = false;
  let tl: gsap.core.Timeline | null = null;
  let trigger: ScrollTrigger | null = null;
  const original = el.innerHTML;
  // Hidden until it decodes (opacity only).
  gsap.set(el, { opacity: 0 });

  const ready = Promise.all([fontsReady(), options.after]).then(() => {
    if (disposed) return;
    tl = decodeTimeline(el).pause();
    gsap.set(el, { opacity: 1 });
    if (options.delay) tl.delay(options.delay);
    if (options.scrollTrigger === false) {
      if (playing) tl.play();
      return;
    }
    trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top 90%',
      once: true,
      ...options.scrollTrigger,
      onEnter: () => tl?.play(),
    });
  });

  return {
    ready,
    play: () => {
      playing = true;
      tl?.play();
    },
    dispose: () => {
      disposed = true;
      trigger?.kill();
      tl?.kill();
      el.innerHTML = original;
      gsap.set(el, { clearProps: 'opacity' });
    },
  };
}

interface ReplayState {
  /** The element's text the first time it was replayed: the default target. */
  readonly original: string;
  /** What the running (or last) replay decodes to. */
  target: string;
}

const replays = new WeakMap<HTMLElement, ReplayState>();

/**
 * Replays a decode on `el` from blank to `text` (default: the text the element had when it was
 * first replayed). A new replay kills the running one. Call inside a `gsap.matchMedia()` motion
 * branch: it does not check reduced motion.
 */
export function replayDecode(
  el: HTMLElement,
  text?: string,
  options: { readonly duration?: number; readonly delay?: number } = {},
): gsap.core.Tween {
  let state = replays.get(el);
  if (!state) replays.set(el, (state = { original: el.textContent ?? '', target: el.textContent ?? '' }));
  state.target = text ?? state.original;
  gsap.killTweensOf(el);
  el.textContent = '';
  return gsap.to(el, {
    duration: options.duration ?? 0.6,
    delay: options.delay ?? 0,
    ease: 'none',
    scrambleText: { text: state.target, ...DECODE_SCRAMBLE },
  });
}

/** Completes a running replay at once: `el` shows its last target text. */
export function settleDecode(el: HTMLElement): void {
  gsap.killTweensOf(el);
  const state = replays.get(el);
  if (state) el.textContent = state.target;
}
