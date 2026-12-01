import type Lenis from 'lenis';

/** Scroll an element into view: Lenis when it runs, the native `scrollIntoView` otherwise. */
export function jumpTo(el: HTMLElement, lenis?: Lenis | null): void {
  if (lenis) lenis.scrollTo(el);
  else el.scrollIntoView({ block: 'start' });
}
