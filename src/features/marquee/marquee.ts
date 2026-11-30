import { noop, type Dispose } from '../../shared/lib/dispose';
import gsap, { MQ, fontsReady } from '../../shared/motion/gsap';
import { onScroll } from '../smooth-scroll/scroll-store';

export interface MarqueeOptions {
  /** The rows start moving once this resolves (the preloader's `revealed`). */
  readonly ready: Promise<void>;
}

/** Marquee rhythm. Speeds in px/s; the boost is a multiplier added per px/frame of scroll velocity. */
const FLOW = {
  speeds: [44, 32],
  boostPerPx: 0.14,
  maxBoost: 6,
  /** Smoothing of the boost and of a direction flip, in seconds. */
  boostEase: 0.6,
  turnEase: 0.9,
  /** Without a scroll frame for this long, the boost eases back to zero. */
  idle: 0.12,
} as const;

interface Row {
  readonly track: HTMLElement;
  readonly copy: HTMLElement;
  readonly direction: number;
  readonly speed: number;
  readonly setX: (value: number) => void;
  width: number;
  x: number;
}

/**
 * Tech marquee (`TechMarquee.astro`): each row drifts at a constant speed, the two in opposite
 * directions. Scrolling speeds them up with Lenis' velocity and scrolling up turns them around,
 * both smoothed with `quickTo` (read from the scroll store; no scroll listener). The rows only run
 * while the strip is on screen (IntersectionObserver) and are measured on resize only, never per
 * frame. Reduced motion: no motion at all; the CSS shows the rows still and wrapped.
 */
export function initMarquee({ ready }: MarqueeOptions): Dispose {
  const root = document.querySelector<HTMLElement>('[data-marquee]');
  if (!root) return noop;
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, () => {
    const rows: Row[] = gsap.utils.toArray<HTMLElement>('[data-marquee-row]', root).flatMap((row, i) => {
      const track = row.querySelector<HTMLElement>('[data-marquee-track]');
      const copy = track?.firstElementChild;
      if (!track || !(copy instanceof HTMLElement)) return [];
      return [
        {
          track,
          copy,
          direction: Number(row.dataset.marqueeRow) || 1,
          speed: FLOW.speeds[i % FLOW.speeds.length],
          setX: gsap.quickSetter(track, 'x', 'px') as (value: number) => void,
          width: 0,
          x: 0,
        },
      ];
    });
    if (!rows.length) return;

    const flow = { boost: 0, turn: 1 };
    const boostTo = gsap.quickTo(flow, 'boost', { duration: FLOW.boostEase, ease: 'power3.out' });
    const turnTo = gsap.quickTo(flow, 'turn', { duration: FLOW.turnEase, ease: 'power2.inOut' });
    let lastScroll = 0;
    let boosted = false;
    let alive = true;
    let running = false;
    let visible = false;

    // One copy must outlast the viewport for a seamless loop: very wide screens get extra clones.
    const measure = () => {
      rows.forEach((row) => {
        row.width = row.copy.offsetWidth;
        if (!row.width) return;
        const needed = Math.ceil(window.innerWidth / row.width) + 1;
        for (let n = row.track.children.length; n < needed; n++) row.track.append(row.copy.nextElementSibling!.cloneNode(true));
        row.x = gsap.utils.wrap(-row.width, 0, row.x);
      });
    };

    const tick = (time: number, deltaTime: number) => {
      if (boosted && time - lastScroll > FLOW.idle) {
        boosted = false;
        boostTo(0);
      }
      const dt = Math.min(deltaTime, 64) / 1000;
      const factor = flow.turn * (1 + flow.boost);
      rows.forEach((row) => {
        if (!row.width) return;
        row.x = gsap.utils.wrap(-row.width, 0, row.x - row.speed * row.direction * factor * dt);
        row.setX(row.x);
      });
    };

    const update = () => {
      const next = alive && visible;
      if (next === running) return;
      running = next;
      if (running) gsap.ticker.add(tick);
      else gsap.ticker.remove(tick);
    };

    const stopScroll = onScroll(({ velocity, direction }) => {
      if (!running) return;
      lastScroll = gsap.ticker.time;
      boosted = true;
      boostTo(Math.min(Math.abs(velocity) * FLOW.boostPerPx, FLOW.maxBoost));
      if (direction) turnTo(direction);
    });

    const resize = new ResizeObserver(measure);
    rows.forEach((row) => resize.observe(row.copy));
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });

    void Promise.all([ready, fontsReady()]).then(() => {
      if (!alive) return;
      measure();
      io.observe(root);
    });

    return () => {
      alive = false;
      update();
      stopScroll();
      resize.disconnect();
      io.disconnect();
      rows.forEach((row) => {
        gsap.set(row.track, { clearProps: 'transform' });
        [...row.track.children].slice(2).forEach((clone) => clone.remove());
      });
    };
  });

  return () => mm.revert();
}
