import type { Dispose } from '../../shared/lib/dispose';
import gsap, { MQ } from '../../shared/motion/gsap';

export type CursorState = 'default' | 'link' | 'view' | 'drag' | 'hidden';

/** Where the custom cursor steps aside for the native one (typing, the scroll rail, dialogs). */
const HIDDEN = '[data-cursor="hidden"], input, textarea, select, [contenteditable]:not([contenteditable="false"]), dialog';
const LINK = 'a[href], button, [role="button"], label, summary, [data-cursor="link"]';

/**
 * Resolves the cursor state for the element under the pointer. `data-cursor="view" | "drag" |
 * "hidden" | "link"` on any ancestor wins; links and buttons are "link"; typing targets, dialogs
 * and the scroll rail are "hidden".
 */
export function cursorStateFor(target: Element | null): CursorState {
  if (!target) return 'default';
  if (target.closest(HIDDEN)) return 'hidden';
  const typed = target.closest<HTMLElement>('[data-cursor]')?.dataset.cursor;
  if (typed === 'view' || typed === 'drag') return typed;
  return target.closest(LINK) ? 'link' : 'default';
}

/**
 * Custom cursor (markup in `Cursor.astro`), desktop with a fine pointer and motion allowed only.
 * The dot is set on every move; the reticle trails it (`quickTo`, 0.45s power3). States are read
 * by event delegation from `data-cursor`, never with per-element listeners.
 */
export function initCursor(): Dispose {
  const root = document.querySelector<HTMLElement>('[data-cursor-root]');
  const ring = root?.querySelector<HTMLElement>('[data-cursor-ring]');
  const dot = root?.querySelector<HTMLElement>('[data-cursor-dot]');
  const label = root?.querySelector<HTMLElement>('[data-cursor-label]');
  if (!root || !ring || !dot || !label) return () => {};
  const html = document.documentElement;
  const mm = gsap.matchMedia();

  mm.add(MQ.desktop, () => {
    const controller = new AbortController();
    const { signal } = controller;
    const ringX = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3' });
    const ringY = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3' });
    const dotX = gsap.quickSetter(dot, 'x', 'px');
    const dotY = gsap.quickSetter(dot, 'y', 'px');
    let state: CursorState = 'default';
    let seen = false;
    html.classList.add('has-cursor');

    const setState = (next: CursorState) => {
      if (next === state) return;
      state = next;
      root.dataset.state = next;
      if (next === 'view' || next === 'drag') label.textContent = root.dataset[next === 'view' ? 'labelView' : 'labelDrag'] ?? '';
    };
    root.dataset.state = state;

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const { clientX: x, clientY: y } = event;
      dotX(x);
      dotY(y);
      if (!seen) {
        // First sighting: jump the reticle onto the pointer instead of flying in from the corner.
        seen = true;
        gsap.set(ring, { x, y });
        root.dataset.visible = '';
      }
      ringX(x);
      ringY(y);
    };
    const onOver = (event: PointerEvent) => setState(cursorStateFor(event.target as Element | null));
    const hide = () => {
      delete root.dataset.visible;
      seen = false;
    };

    document.addEventListener('pointermove', onMove, { passive: true, signal });
    document.addEventListener('pointerover', onOver, { passive: true, signal });
    document.addEventListener('pointerdown', () => (root.dataset.pressed = ''), { passive: true, signal });
    document.addEventListener('pointerup', () => delete root.dataset.pressed, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', hide, { signal });
    window.addEventListener('blur', hide, { signal });

    return () => {
      controller.abort();
      html.classList.remove('has-cursor');
      hide();
      delete root.dataset.state;
      delete root.dataset.pressed;
      gsap.set([ring, dot], { clearProps: 'transform' });
    };
  });

  return () => mm.revert();
}
