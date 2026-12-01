// @vitest-environment happy-dom
import type { Window as HappyWindow } from 'happy-dom';
import { afterEach, describe, expect, it } from 'vitest';
import gsap, { ScrollTrigger } from './gsap';

function setWidth(width: number): void {
  (window as unknown as HappyWindow).happyDOM.setViewport({ width, height: 768 });
}

/** gsap ignores media changes less than 2ms apart. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('media changes', () => {
  let revert = () => {};

  afterEach(() => {
    revert();
    revert = () => {};
    document.body.innerHTML = '';
    window.scrollTo(0, 0);
  });

  // GSAP records the scroll before a media change and puts it back after its refresh, but a
  // ScrollTrigger created by a matchMedia callback refreshes itself at once and clears that record.
  it('keeps the scroll position when a media change re-creates a ScrollTrigger', async () => {
    setWidth(1024);
    await settle();
    document.body.innerHTML = '<div style="height: 5000px"><section id="pin"></section></div>';
    const mm = gsap.matchMedia();
    mm.add('(min-width: 800px)', () => {
      ScrollTrigger.create({ trigger: '#pin', start: 'top top', end: '+=1000' });
    });
    revert = () => mm.revert();
    window.scrollTo(0, 1200);

    setWidth(600);
    await settle();
    setWidth(1024);
    await settle();

    expect(window.scrollY).toBe(1200);
  });

  // ScrollTrigger refreshes at scroll 0 and updates every trigger before the 'matchMedia' event: a
  // restore there comes too late, and toggles (data-pin-active, the engaged flag) flip off for a frame.
  it('updates a re-created ScrollTrigger at the kept scroll, never at the top', async () => {
    setWidth(1024);
    await settle();
    document.body.innerHTML = '<div style="height: 5000px"><section id="pin"></section></div>';
    const toggles: { active: boolean; scroll: number }[] = [];
    const mm = gsap.matchMedia();
    mm.add('(min-width: 800px)', () => {
      // An absolute range around the kept scroll, not the top (happy-dom has no layout to measure).
      ScrollTrigger.create({
        trigger: '#pin',
        start: 1000,
        end: 2000,
        onToggle: (self) => toggles.push({ active: self.isActive, scroll: window.scrollY }),
      });
    });
    revert = () => mm.revert();
    window.scrollTo(0, 1200);

    setWidth(600);
    await settle();
    toggles.length = 0;
    setWidth(1024);
    await settle();

    expect(toggles).toEqual([{ active: true, scroll: 1200 }]);
    expect(window.scrollY).toBe(1200);
  });

  // A refresh reverts its triggers too: that revert is no media change, and a later refresh must not
  // put its scroll back (at the top, ScrollTrigger has no record of its own to restore over it).
  it('never moves the page on a plain refresh', () => {
    document.body.innerHTML = '<div style="height: 5000px"><section id="pin"></section></div>';
    const trigger = ScrollTrigger.create({ trigger: '#pin', start: 1000, end: 2000 });
    revert = () => trigger.kill();
    window.scrollTo(0, 1200);
    ScrollTrigger.refresh();
    window.scrollTo(0, 0);
    ScrollTrigger.refresh();
    expect(window.scrollY).toBe(0);
  });
});
