/**
 * Layout stubs for swipe-track tests under happy-dom, which has no layout. The track box sits at
 * x = 0 with a stubbed visible width and scroll range; the cards sit a fixed pitch apart and move
 * with the track's scroll. Shared by every swipe controller's tests: never copy them locally.
 */

/** Resolves after the next animation frame (the swipe track reports from one). */
export const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Sizes the visible track (`clientWidth`) and its scroll range (`scrollWidth`). */
export function sizeTrack(track: HTMLElement, clientWidth: number, scrollWidth: number): void {
  Object.defineProperty(track, 'clientWidth', { configurable: true, value: clientWidth });
  Object.defineProperty(track, 'scrollWidth', { configurable: true, value: scrollWidth });
}

export interface CardLayout {
  /** Distance between two cards' left edges, in px. */
  readonly pitch?: number;
  /** Card width, in px. */
  readonly width?: number;
}

/** Lays the cards out `pitch` px apart from the track's left edge, moving with its scroll. */
export function layOutCards(track: HTMLElement, cards: readonly HTMLElement[], { pitch = 300, width = 280 }: CardLayout = {}): void {
  cards.forEach((card, i) => {
    card.getBoundingClientRect = () => {
      const left = pitch * i - track.scrollLeft;
      return { left, right: left + width, x: left, y: 0, top: 0, bottom: 100, width, height: 100, toJSON: () => ({}) };
    };
  });
}

/** Swipes the track to `left` and lets the scroll handler's frame run. */
export async function swipeTo(track: HTMLElement, left: number): Promise<void> {
  track.scrollLeft = left;
  track.dispatchEvent(new Event('scroll'));
  await frame();
}
