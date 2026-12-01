import { replayDecode } from '../../features/text-motion/text-motion';
import { fillTemplate } from '../../i18n/template';
import type { Dispose } from '../../shared/lib/dispose';
import { keepStyleAttributes } from '../../shared/lib/inline-style';
import { ownIn } from '../../shared/motion/detached-context';
import gsap, { EASE } from '../../shared/motion/gsap';
import { INFO } from './assemble';
import { digitsOf, odometerShift } from './projects-model';
import { decodeTexts, recordText, restoreTexts } from './recorded-text';

/** What the footer shows of the selected part. */
export interface ChromePart {
  readonly accent: string;
  readonly label: string;
}

export interface ProjectsChrome {
  /** The odometer at "01", the HUD texts emptied (they decode in at `start`), Next enabled. */
  mount(): void;
  /** Decodes the HUD texts in: the scene has started. */
  start(): void;
  /** Writes the HUD texts back at once: a scene that failed to arm never starts, so never decodes them in. */
  restoreHud(): void;
  /** Rolls the odometer to product `i`, decodes its name and the next one's, and labels Next (disabled on the last). */
  show(i: number, part: ChromePart | undefined): void;
  /** The footer's part: its accent (an instant class swap) and its decoded label. */
  showPart(part: ChromePart | undefined): void;
  /** Fills the Next bar with the step's local progress (writes only when it changed). */
  progress(local: number): void;
  /**
   * Disables Next and writes back every style, class, label and text the chrome changed, as the
   * server rendered them. Called after the scene's context reverted (that revert fires the decodes
   * at their start, so the texts go back last).
   */
  readonly dispose: Dispose;
}

const isAccentClass = (name: string) => name.startsWith('accent-') && name !== 'accent-word';

/** Moves `el` to `accent-<accent>`: an instant class swap. */
export function setAccent(el: Element | null, accent: string | undefined): void {
  if (!el || !accent) return;
  const wanted = `accent-${accent}`;
  for (const name of [...el.classList]) if (isAccentClass(name) && name !== wanted) el.classList.remove(name);
  if (!el.classList.contains(wanted)) el.classList.add(wanted);
}

/**
 * The pinned Projects stage's chrome (markup in `ProjectsHud.astro`, `ProjectsOdometer.astro` and
 * `ProjectsFooter.astro`): the HUD texts, the odometer, the footer's product and part, and the Next
 * button with its progress bar. `names` are the products' names, step order; `onNext` runs on a
 * click on Next. Tweens and decodes are recorded in `ctx`, the scene's detached context.
 */
export function createProjectsChrome(root: HTMLElement, names: readonly string[], ctx: gsap.Context, onNext: () => void): ProjectsChrome {
  const own = ownIn(ctx);
  const q = <E extends Element = HTMLElement>(selector: string) => root.querySelector<E>(selector);
  const odoCols = [...root.querySelectorAll<HTMLElement>('[data-xv-odo-col]')];
  const foot = q('[data-xv-foot]');
  const footName = q('[data-xv-cur-name]');
  const footPart = q('[data-xv-cur-part]');
  const nextButton = q<HTMLButtonElement>('[data-xv-next]');
  const nextName = q('[data-xv-next-name]');
  const nextBar = q('[data-xv-next-bar]');
  const nextTemplate = root.dataset.xvNextLabel ?? '';
  const endText = root.dataset.xvEnd ?? '';
  const count = names.length;

  // ---------- The server markup, recorded before anything is written ----------
  const styled = [...odoCols, ...(nextBar ? [nextBar] : [])];
  const restoreStyles = keepStyleAttributes(styled);
  const footClass = foot?.getAttribute('class') ?? null;
  const nextLabel = nextButton?.getAttribute('aria-label') ?? null;
  const hud = [...root.querySelectorAll<HTMLElement>('[data-xv-hud-text]')].flatMap(recordText);
  const texts = [...hud, ...recordText(footName), ...recordText(footPart), ...recordText(nextName)];

  /** The Next bar's last transform: a scrubbed frame writes only when it changes. */
  let bar = '';
  const listening = new AbortController();

  const decodeFooter = (el: HTMLElement | null, text: string) => {
    if (el) replayDecode(el, text, { duration: INFO.footer.duration, delay: INFO.footer.at });
  };

  function showPart(part: ChromePart | undefined): void {
    setAccent(foot, part?.accent);
    own(() => decodeFooter(footPart, `— ${part?.label ?? ''}`));
  }

  return {
    mount() {
      own(() => {
        // Odometer at "01"; the HUD texts decode in once the scene starts.
        const digits = digitsOf(1, odoCols.length);
        odoCols.forEach((col, d) => gsap.set(col, { yPercent: odometerShift(digits[d]) }));
        hud.forEach(({ el }) => {
          el.textContent = '';
        });
      });
      if (nextButton) nextButton.disabled = false;
      nextButton?.addEventListener('click', onNext, { signal: listening.signal });
    },

    start() {
      own(() => decodeTexts(hud, { duration: INFO.footer.duration, delay: INFO.footer.at }));
    },

    restoreHud: () => restoreTexts(hud),

    show(i, part) {
      const last = i === count - 1;
      const digits = digitsOf(i + 1, odoCols.length);
      own(() => {
        odoCols.forEach((col, d) => {
          const { duration, at, digit } = INFO.odometer;
          gsap.to(col, { yPercent: odometerShift(digits[d]), duration, ease: EASE.inOut, delay: at + d * digit, overwrite: true });
        });
        decodeFooter(footName, names[i]);
        decodeFooter(nextName, last ? endText : names[i + 1]);
      });
      showPart(part);
      if (nextButton) {
        nextButton.setAttribute('aria-label', last ? endText : fillTemplate(nextTemplate, { name: names[i + 1] }));
        nextButton.disabled = last;
      }
    },

    showPart,

    progress(local) {
      const transform = `scaleX(${local.toFixed(4)})`;
      if (!nextBar || transform === bar) return;
      bar = transform;
      nextBar.style.setProperty('transform', transform);
    },

    dispose() {
      listening.abort();
      if (nextButton) nextButton.disabled = true;
      // What the reverted odometer tweens left (outside every context, so nothing records the clearing).
      const left = styled.filter((el) => el.hasAttribute('style'));
      if (left.length) ctx.ignore(() => gsap.set(left, { clearProps: 'transform,opacity,clipPath,visibility' }));
      restoreStyles();
      if (foot) {
        if (footClass === null) foot.removeAttribute('class');
        else foot.setAttribute('class', footClass);
      }
      if (nextButton) {
        if (nextLabel === null) nextButton.removeAttribute('aria-label');
        else nextButton.setAttribute('aria-label', nextLabel);
      }
      restoreTexts(texts);
      bar = '';
    },
  };
}
