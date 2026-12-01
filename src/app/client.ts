import { initContactForm } from '../features/contact-form/contact-form';
import { initCursor } from '../features/cursor/cursor';
import { initIntro } from '../features/intro/intro';
import { initMagnetic } from '../features/magnetic/magnetic';
import { initSiteNav } from '../features/navigation/site-nav';
import { initMarquee } from '../features/marquee/marquee';
import { initLocaleCurtain } from '../features/preloader/locale-curtain';
import { initPreloader } from '../features/preloader/preloader';
import { projectSlugFromHash } from '../features/project-sheet/deep-link';
import { initProjectSheet } from '../features/project-sheet/project-sheet';
import { initReveals } from '../features/reveal/reveal';
import { initScrollRail } from '../features/scroll-rail/scroll-rail';
import { initSmoothScroll } from '../features/smooth-scroll/smooth-scroll';
import { initThemeToggles } from '../features/theme/theme';
import { initAboutMotion } from '../sections/about/about-motion';
import { initHeroEntrance } from '../sections/hero/hero-entrance';
import { initHeroName } from '../sections/hero/hero-name';
import { initHeroTyped } from '../sections/hero/hero-typed';
import { initProjectsMotion } from '../sections/projects/projects-motion';
import { initResumeMotion } from '../sections/resume/resume-motion';
import { initSkillsMotion } from '../sections/skills/skills-motion';
import { combine, type Dispose } from '../shared/lib/dispose';
import { initSplitButtons } from '../shared/ui/split-button';

/**
 * Client entry. Order matters: Lenis registers on the GSAP ticker first (so every per-frame
 * reader sees the fresh smoothed scroll) and the preloader stops it until its panel lifts. The
 * intro clock starts on the preloader's `revealed`; the hero name and entrance write their start
 * states before the reveal controller releases the no-flash guard; the typed line waits for the
 * name to settle; a project-sheet deep link waits for the preloader to be `done` and for Projects to
 * reveal its part, and later navigations inside the sheet reveal theirs behind it. View transitions
 * between pages are not used, so the returned disposer only matters for hot reloads.
 */
export function bootClient(): Dispose {
  const smooth = initSmoothScroll();
  const preloader = initPreloader({ lenis: smooth.lenis });
  const intro = initIntro(preloader.revealed);
  const heroName = initHeroName(intro);
  const projects = initProjectsMotion({ ready: preloader.revealed, lenis: smooth.lenis });
  return combine([
    smooth.dispose,
    preloader.dispose,
    intro.dispose,
    heroName.dispose,
    initHeroEntrance(intro),
    initHeroTyped(heroName.settled),
    initThemeToggles(),
    initSiteNav({ lenis: smooth.lenis }),
    initLocaleCurtain(),
    initSplitButtons(),
    initContactForm(),
    initReveals({ ready: preloader.revealed }),
    initAboutMotion({ ready: preloader.revealed }),
    initMarquee({ ready: preloader.revealed }),
    initSkillsMotion({ ready: preloader.revealed, lenis: smooth.lenis }),
    initResumeMotion({ ready: preloader.revealed, lenis: smooth.lenis }),
    projects.dispose,
    initScrollRail({ lenis: smooth.lenis, intro }),
    initProjectSheet(
      smooth.lenis,
      preloader.done.then(() => projects.reveal(projectSlugFromHash(location.hash))),
      // The layout has not moved under the open sheet: no refresh (it would measure without the scrollbar).
      (slug) => void projects.reveal(slug, { refresh: false }),
    ),
    initCursor(),
    initMagnetic(),
  ]);
}
