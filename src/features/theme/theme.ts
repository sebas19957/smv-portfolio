import type { Dispose } from '../../shared/lib/dispose';
import { prefersReducedMotion } from '../../shared/lib/motion';
import { EASE_CSS } from '../../shared/motion/gsap';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';
/** Color tokens tween for 0.4s; the class is removed a beat later. */
const ANIMATION_MS = 450;
/** The circular reveal of the View Transition path, in ms (`smv.inOut`). */
const REVEAL_MS = 700;

function currentTheme(): Theme {
  const explicit = document.documentElement.getAttribute('data-theme');
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Sets and persists the theme with no transition. */
function setTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this visit.
  }
}

/** Switches theme with the animated token transition used by the reference. */
export function applyTheme(theme: Theme): void {
  const html = document.documentElement;
  html.classList.add('theme-anim');
  void html.offsetWidth; // force a reflow so the transition starts from the current colors
  setTheme(theme);
  window.setTimeout(() => html.classList.remove('theme-anim'), ANIMATION_MS);
}

/**
 * Switches theme from a toggle: where View Transitions exist (and motion is allowed) the new theme
 * opens as a circle from the toggle's centre (`::view-transition-new(root)`, 0.7s `smv.inOut`);
 * otherwise the color tokens tween (`theme-anim`).
 */
export function switchTheme(theme: Theme, origin: Element): void {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    applyTheme(theme);
    return;
  }
  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = document.startViewTransition(() => setTheme(theme));
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: REVEAL_MS, easing: EASE_CSS.inOut, pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => undefined);
}

export function initThemeToggles(root: ParentNode = document): Dispose {
  const controller = new AbortController();
  root.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', () => switchTheme(currentTheme() === 'dark' ? 'light' : 'dark', button), {
      signal: controller.signal,
    });
  });
  return () => controller.abort();
}
