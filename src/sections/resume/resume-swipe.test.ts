// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { layOutCards, sizeTrack, swipeTo } from '../../shared/lib/swipe-track.test-utils';
import gsap from '../../shared/motion/gsap';
import { initResumeSwipe } from './resume-swipe';

/** Three jobs, then education. */
const CARDS = 4;

/** The Task 8 DOM contract, trimmed to what the swipe controller reads. */
const markup = () => `
  <div data-resume>
    <div data-resume-mini aria-hidden="true">
      ${Array.from({ length: CARDS }, (_, i) => `<i class="mini__range" style="left: ${i * 20}%;" data-mini-range="${i}"></i>`).join('')}
    </div>
    <ol data-swipe-track>
      ${Array.from({ length: CARDS }, (_, i) => `<li class="resume-panel" data-resume-panel="${i}" data-pin-step="${i}"></li>`).join('')}
    </ol>
  </div>`;

describe('initResumeSwipe', () => {
  let root: HTMLElement;
  let track: HTMLElement;
  const current = () => [...root.querySelectorAll('[data-mini-range][data-current]')].map((el) => el.getAttribute('data-mini-range'));

  beforeEach(() => {
    document.body.innerHTML = markup();
    root = document.querySelector<HTMLElement>('[data-resume]')!;
    track = root.querySelector<HTMLElement>('[data-swipe-track]')!;
    // Cards 300px apart; the scroll range ends at card 3's position (900).
    sizeTrack(track, 300, 1200);
    layOutCards(track, [...track.querySelectorAll<HTMLElement>(':scope > [data-resume-panel]')]);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('marks the first range current and makes the track keyboard reachable', () => {
    const dispose = initResumeSwipe(root);
    expect(current()).toEqual(['0']);
    expect(track.getAttribute('tabindex')).toBe('0');
    dispose();
  });

  it('follows the snapped card, in both directions', async () => {
    const dispose = initResumeSwipe(root);
    await swipeTo(track, 600);
    expect(current()).toEqual(['2']);
    await swipeTo(track, 900);
    expect(current()).toEqual(['3']);
    await swipeTo(track, 300);
    expect(current()).toEqual(['1']);
    await swipeTo(track, 0);
    expect(current()).toEqual(['0']);
    dispose();
  });

  it('ends on the education card at the end of a wide track', async () => {
    // The scroll range ends at 600: cards 2 and 3 both snap there (both wholly in view).
    sizeTrack(track, 580, 1180);
    const dispose = initResumeSwipe(root);
    await swipeTo(track, 600);
    expect(current()).toEqual(['3']);
    dispose();
  });

  it.each([
    ['its own dispose', (mount: () => () => void) => mount()],
    [
      'a gsap.matchMedia revert (a mode switch)',
      (mount: () => () => void) => {
        const mm = gsap.matchMedia();
        mm.add('(min-width: 1px)', () => mount());
        return () => mm.revert();
      },
    ],
  ])('leaves no data-current or tabindex after %s', async (_, mountWith) => {
    const server = document.body.innerHTML;
    const dispose = mountWith(() => initResumeSwipe(root));
    await swipeTo(track, 300);
    expect(current()).toEqual(['1']);
    dispose();

    expect(document.body.innerHTML).toBe(server);
    await swipeTo(track, 600);
    expect(current()).toEqual([]);
    expect(track.hasAttribute('tabindex')).toBe(false);
  });
});
