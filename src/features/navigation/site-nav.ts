import type Lenis from 'lenis';
import { combine, type Dispose } from '../../shared/lib/dispose';
import { prefersReducedMotion } from '../../shared/lib/motion';
import gsap, { DUR, EASE, EXIT, STAGGER } from '../../shared/motion/gsap';
import { initNavIndicator } from './nav-indicator';
import { initNavScroll } from './nav-scroll';

export interface SiteNavOptions {
  /** Stopped while the mobile menu is open (`null` under reduced motion). */
  readonly lenis: Lenis | null;
}

/** The menu sheet's wipe, in seconds. */
const MENU_WIPE = 0.8;

/**
 * Site navigation behaviour:
 * - the hamburger opens a full-screen menu sheet: it wipes down from the bar (clip-path) and its
 *   links rise out of masks; Escape closes it and returns focus to the toggle;
 * - scroll spy: the section crossing the viewport's middle line is the active link (one shared
 *   sliding pill on desktop, see `nav-indicator.ts`);
 * - the bar hides past the hero while scrolling down and carries a progress hairline (`nav-scroll.ts`);
 * - the language switch keeps the reader on the same section.
 */
export function initSiteNav({ lenis }: SiteNavOptions): Dispose {
  const nav = document.querySelector<HTMLElement>('[data-site-nav]');
  if (!nav) return () => {};
  const html = document.documentElement;
  const controller = new AbortController();
  const { signal } = controller;

  // ---------- Mobile menu ----------
  const toggle = nav.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const menu = nav.querySelector<HTMLElement>('[data-mobile-menu]');
  const lines = menu ? [...menu.querySelectorAll<HTMLElement>('[data-menu-line]')] : [];
  const foot = menu?.querySelector<HTMLElement>('[data-menu-foot]');
  let open = false;
  let menuTl: gsap.core.Timeline | null = null;

  const setMenu = (next: boolean) => {
    if (!toggle || !menu || next === open) return;
    open = next;
    toggle.setAttribute('aria-expanded', String(next));
    html.classList.toggle('menu-open', next);
    menuTl?.kill();
    menuTl = null;
    if (next) {
      lenis?.stop();
      menu.hidden = false;
    } else {
      lenis?.start();
    }
    if (prefersReducedMotion()) {
      menu.hidden = !next;
      return;
    }
    if (next) {
      menuTl = gsap
        .timeline()
        .fromTo(menu, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: MENU_WIPE, ease: EASE.inOut })
        .fromTo(lines, { yPercent: 110 }, { yPercent: 0, duration: DUR.reveal, ease: EASE.out, stagger: STAGGER.items }, 0.22);
      if (foot) menuTl.fromTo(foot, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: DUR.base, ease: EASE.out }, 0.45);
    } else {
      menuTl = gsap.timeline({
        onComplete: () => {
          menu.hidden = true;
          gsap.set([menu, ...lines, ...(foot ? [foot] : [])], { clearProps: 'all' });
        },
      });
      menuTl.to(menu, { clipPath: 'inset(0% 0% 100% 0%)', duration: MENU_WIPE * EXIT, ease: EASE.inOut });
    }
  };

  toggle?.addEventListener('click', () => setMenu(!open), { signal });
  nav.querySelectorAll('[data-menu-close]').forEach((link) => link.addEventListener('click', () => setMenu(false), { signal }));
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && open) {
        setMenu(false);
        toggle?.focus();
      }
    },
    { signal },
  );
  matchMedia('(min-width: 64rem)').addEventListener('change', (event) => event.matches && setMenu(false), { signal });

  // ---------- Scroll spy ----------
  const indicator = initNavIndicator(nav);
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('[data-nav-link]')];
  let activeId = 'home';
  const setActive = (id: string) => {
    activeId = id;
    for (const link of links) {
      const isActive = link.dataset.navLink === id;
      link.dataset.active = String(isActive);
      if (isActive) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    indicator.setActive(id);
  };
  const sections = [...document.querySelectorAll<HTMLElement>('main section[id]')];
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
    },
    { rootMargin: '-49% 0px -50% 0px' },
  );
  sections.forEach((section) => observer.observe(section));
  setActive(activeId);

  // Switching language keeps the current section in view on the other locale's page.
  document.querySelectorAll<HTMLAnchorElement>('[data-locale-link]').forEach((link) =>
    link.addEventListener(
      'click',
      () => {
        if (activeId !== 'home') link.hash = activeId;
      },
      { signal },
    ),
  );

  return combine([
    () => {
      controller.abort();
      observer.disconnect();
      menuTl?.kill();
      html.classList.remove('menu-open');
    },
    indicator.dispose,
    initNavScroll(nav, { isPinned: () => open }),
  ]);
}
