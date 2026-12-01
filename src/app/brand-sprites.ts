import { MARQUEE_ROWS } from '../features/marquee/marquee-rows';
import { PROJECTS, TECH, type ProjectEntry, type TechChip } from '../i18n';
import { profile } from '../i18n/content/profile';
import { SITE_STACK } from '../sections/footer/colophon';
import { platesOf } from '../sections/projects/plates';
import { cardChips, stackGroups, stackLogos } from '../sections/projects/project-stack';
import { groupByProduct } from '../sections/projects/projects-model';
import { resolveBrandIcon, type BrandIconRef } from '../shared/ui/brand-icons';

/**
 * Which brand logos each document defines. The portfolio page's sprite holds every logo the page
 * renders; a project sheet fragment adds only the logos of its stack the page lacks, so the page
 * stays light and a mounted sheet never redefines an id. `BrandLogo` fails the build if it draws a
 * logo its document does not define, so these lists cannot silently drift from the markup.
 */

const chipIcons = (chips: readonly TechChip[]): BrandIconRef[] => chips.flatMap((chip) => (chip.tech ? [TECH[chip.tech].icon] : []));

/** Logos the portfolio page renders outside the project sheets. */
export function pageBrandIcons(): BrandIconRef[] {
  return [
    ...profile.socials.map((social) => social.icon),
    ...profile.skills.map((skill) => skill.icon),
    ...MARQUEE_ROWS.flat().map((tech) => TECH[tech].icon),
    ...chipIcons(profile.experience.flatMap((fact): readonly TechChip[] => fact.tech)),
    ...chipIcons(SITE_STACK),
    ...PROJECTS.flatMap((entry) => chipIcons(cardChips(entry))),
    ...stackPlateEntries().flatMap((entry) => stackLogos(entry).map((tech) => TECH[tech].icon)),
  ];
}

/**
 * Entries whose stack the Projects section draws as a logo grid: every part that gets a stack plate
 * (backend parts, and the lead part of a single-part product through its extra plate). Backend
 * parts also show that grid as their flat media. A cover only decides between a cover and a
 * placeholder plate, never a stack plate, so it is not looked up here.
 */
function stackPlateEntries(): ProjectEntry[] {
  return groupByProduct(PROJECTS).flatMap((group) =>
    platesOf(group.map((entry) => ({ kind: entry.kind, hasCover: true })))
      .filter((plate) => plate.kind === 'stack')
      .map((plate) => group[plate.part]),
  );
}

/** Logos one project's sheet renders (its stack, as chips or as the backend showcase). */
export function sheetBrandIcons(entry: Pick<ProjectEntry, 'stack'>): BrandIconRef[] {
  return chipIcons(stackGroups(entry).flatMap((group) => group.items));
}

/** The sheet's logos missing from the page sprite, once each: what its fragment must define. */
export function sheetOnlyBrandIcons(entry: Pick<ProjectEntry, 'stack'>): BrandIconRef[] {
  const page = new Set(pageBrandIcons().map((ref) => resolveBrandIcon(ref).id));
  const own = new Map<string, BrandIconRef>();
  for (const ref of sheetBrandIcons(entry)) {
    const { id } = resolveBrandIcon(ref);
    if (!page.has(id) && !own.has(id)) own.set(id, ref);
  }
  return [...own.values()];
}
