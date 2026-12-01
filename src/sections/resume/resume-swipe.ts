import { noop, type Dispose } from '../../shared/lib/dispose';
import { bindSwipeTrack } from '../../shared/lib/swipe-track';

/**
 * Swipe mode (under 64rem): the panels scroll-snap in CSS alone (one card per job, then
 * education); this marks the snapped card's range on the mini ruler (`[data-mini-range]`
 * `data-current`, the first one at mount) and makes the track keyboard reachable (`tabindex="0"`,
 * so Safari can scroll it with the arrow keys). The cards have no in-card effect. Dispose leaves
 * no attribute or listener behind.
 */
export function initResumeSwipe(root: HTMLElement): Dispose {
  const track = root.querySelector<HTMLElement>('[data-swipe-track]');
  if (!track) return noop;
  const cards = [...track.querySelectorAll<HTMLElement>(':scope > [data-resume-panel]')];
  const ranges = [...root.querySelectorAll<HTMLElement>('[data-resume-mini] [data-mini-range]')];
  const mark = (index: number) => {
    ranges.forEach((range) => range.toggleAttribute('data-current', range.dataset.miniRange === String(index)));
  };

  const swipe = bindSwipeTrack(track, cards, mark);
  mark(0);
  track.setAttribute('tabindex', '0');

  return () => {
    swipe.dispose();
    ranges.forEach((range) => range.removeAttribute('data-current'));
    track.removeAttribute('tabindex');
  };
}
