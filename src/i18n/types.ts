import type { BrandIconRef } from '../shared/ui/brand-icons';
import type { TechChip, TechId } from './content/tech';
import type { Locale } from './locales';

/**
 * Typed content model. Localized copy lives in `content/<locale>.ts`, language-neutral facts
 * (URLs, levels, tech names, media keys) live in `content/profile.ts`.
 */

/** Inline rich text: plain runs plus at most one accent run per headline. */
export type RichText = ReadonlyArray<string | { readonly accent: string }>;

export type SectionId =
  | 'home'
  | 'about'
  | 'skills'
  | 'resume'
  | 'projects'
  | 'testimonials'
  | 'philosophy'
  | 'contact';

export type AccentKey =
  | 'blue'
  | 'vermilion'
  | 'violet'
  | 'amber'
  | 'teal'
  | 'magenta'
  | 'lime'
  | 'mint'
  | 'indigo'
  | 'cyan'
  | 'orange'
  | 'sky'
  | 'green';

export type SocialId = 'facebook' | 'instagram' | 'linkedin' | 'github' | 'email';

export type SkillCategory = 'frontend' | 'backend' | 'mobile' | 'devops' | 'cloud' | 'tools' | 'ai';

export type ProjectCategory = 'work' | 'personal';

/** Detail-view template of a project. */
export type ProjectKind = 'web' | 'mobile' | 'backend';

/** Which part of a product an entry documents (front and back are separate entries). */
export type ProjectPart = 'frontend' | 'backend' | 'workers' | 'mobile' | 'fullstack';

export type StackGroup = 'languages' | 'frameworks' | 'libraries' | 'databases' | 'ai' | 'infrastructure' | 'testing';

/** Co-authored projects: a pair or a larger team. */
export type ProjectTeam = 'pair' | 'group';

export type EducationCategory = 'systems' | 'diploma';

export type ImageKey = 'me' | 'profileAbout';

/* ---------- Language-neutral profile data ---------- */

export interface SocialLink {
  readonly id: SocialId;
  readonly label: string;
  readonly href: string;
  /** Official network logo (envelope pictogram for email). */
  readonly icon: BrandIconRef;
}

export interface SkillFact {
  /** Product names stay as-is; generic practices may be localized per language. */
  readonly name: string | Readonly<Record<'en' | 'es', string>>;
  /** Cell label for long names; the full name stays in the side panel and as the accessible name. */
  readonly short?: string | Readonly<Record<'en' | 'es', string>>;
  readonly level: number;
  readonly category: SkillCategory;
  /** Official mark of the skill (or a pictogram when none exists), resolved at build time. */
  readonly icon: BrandIconRef;
}

/**
 * A stack item: a registry id, an id with a custom label (e.g. a version), or a plain label for
 * a library without an official mark (rendered as a chip without logo).
 */
export type TechRef = TechId | { readonly tech?: TechId; readonly label: string };

export interface ProjectText {
  /** Title split so the trailing part takes the project colour ("Web " + "Remember"). */
  readonly title: { readonly base: string; readonly accent: string };
  /** One or two lines for the card. */
  readonly summary: string;
  readonly overview: string;
  readonly architecture?: string;
  readonly highlights: readonly string[];
}

/**
 * One project entry. Front end and back end of the same product are separate entries that share
 * `product`; images live in `src/assets/projects/<slug>/` (see the README there).
 */
export interface ProjectEntry {
  /** URL-safe id: image folder name and deep link (`#project-<slug>`). */
  readonly slug: string;
  /** Shared by every entry of the same product (links front ↔ back in the detail view). */
  readonly product: string;
  readonly part: ProjectPart;
  /** Detail template: web (screenshots), mobile (phone screens) or backend (text first). */
  readonly kind: ProjectKind;
  readonly category: ProjectCategory;
  readonly accent: AccentKey;
  /** Public URLs only: `live` (the app itself), `site` (product/marketing site), `repo`. */
  readonly links?: { readonly live?: string; readonly site?: string; readonly repo?: string };
  readonly stack: Readonly<Partial<Record<StackGroup, readonly TechRef[]>>>;
  /** 4–6 chips for the card; defaults to the first six stack items. */
  readonly chips?: readonly TechRef[];
  /** Set for co-authored projects. */
  readonly team?: ProjectTeam;
  /** Fill behind a cover that is framed with `contain` (too small to cover its cell). */
  readonly coverBackdrop?: string;
  /** Gallery shot used as the card image when there is no `cover.*` file (default `01`). */
  readonly cover?: string;
  /** Per-image captions (alt text and lightbox caption), keyed by file name: `cover`, `01` … */
  readonly captions?: Readonly<Record<string, Readonly<Record<Locale, string>>>>;
  readonly copy: Readonly<Record<Locale, ProjectText>>;
}

/** Shared overview of a multi-part product, shown in the detail view of each of its entries. */
export interface EcosystemText {
  readonly title: string;
  readonly overview: string;
  readonly rows: readonly { readonly label: string; readonly text: string }[];
}

export interface ProductEcosystem {
  readonly copy: Readonly<Record<Locale, EcosystemText>>;
}

export interface ExperienceFact {
  readonly id: string;
  readonly company: string;
  readonly location: string;
  readonly accent: AccentKey;
  readonly current: boolean;
  /** First month, 'YYYY-MM'. */
  readonly start: string;
  /** Last month, 'YYYY-MM'; null while current. */
  readonly end: string | null;
  /** Span label on the timeline; the full company name stays in the panel. */
  readonly short: string;
  readonly tech: readonly TechChip[];
}

/** Dates are 'YYYY' or 'YYYY-MM'; paired with `EducationCopy` by `id`. */
export interface EducationFact {
  readonly id: string;
  readonly start: string;
  readonly end: string;
}

export interface TestimonialFact {
  readonly id: string;
  /** Given name(s), shown on the first line. */
  readonly givenName: string;
  /** Family name(s), shown on the second line. */
  readonly familyName: string;
  readonly initials: string;
  /** Avatar fill from the vivid palette (initials in black pass AA on every fill). */
  readonly accent: AccentKey;
}

export interface Profile {
  readonly fullName: string;
  readonly nameLines: readonly [RichText, RichText];
  readonly brand: string;
  readonly location: string;
  readonly contactEmail: string;
  readonly yearsOfExperience: string;
  readonly cv: Readonly<Record<'en' | 'es', string>>;
  readonly socials: readonly SocialLink[];
  readonly skills: readonly SkillFact[];
  readonly experience: readonly ExperienceFact[];
  readonly education: readonly EducationFact[];
  readonly testimonials: readonly TestimonialFact[];
  readonly siteUrl: string;
}

/* ---------- Localized copy ---------- */

export interface MetaCopy {
  readonly title: string;
  readonly description: string;
  readonly ogTitle: string;
  readonly ogDescription: string;
  readonly siteName: string;
}

export interface UiCopy {
  readonly nav: Readonly<Record<SectionId, string>>;
  readonly navLabel: string;
  readonly toggleMenu: string;
  readonly toggleTheme: string;
  readonly languageLabel: string;
  readonly languageNames: Readonly<Record<'en' | 'es', string>>;
  readonly railLabel: string;
  readonly railJumpTo: string;
  readonly railSectionsLabel: string;
  readonly skipToContent: string;
  readonly opensInNewTab: string;
  readonly preloader: PreloaderCopy;
  /** Labels the custom cursor shows over project cards and horizontal tracks. */
  readonly cursor: Readonly<Record<'view' | 'drag', string>>;
}

/** Loading screen copy: the HUD line ("SMV / <hud> — <year>") and the status steps it decodes through. */
export interface PreloaderCopy {
  readonly hud: string;
  readonly steps: Readonly<Record<'fonts' | 'portrait' | 'layout' | 'ready', string>>;
}

export interface HeroCopy {
  readonly greeting: string;
  /** Full sentence kept as the accessible (and indexed) text of the animated line. */
  readonly tagline: string;
  /** Static line under the name (years of experience), always visible above the typed line. */
  readonly fixedPhrase: string;
  /** Short lines the hero types in a loop under the fixed line; the first one is the static fallback. */
  readonly typedPhrases: readonly string[];
  readonly roles: readonly string[];
  readonly statusLabel: string;
  readonly statusValue: string;
  readonly experienceLabel: string;
  readonly ctaPrimary: string;
  readonly ctaSecondary: string;
  readonly portraitAlt: string;
}

export interface AboutCopy {
  readonly heading: RichText;
  readonly role: string;
  /** Paragraphs in reading order; the first one opens the section. */
  readonly bio: readonly string[];
  readonly languages: { readonly label: string; readonly value: string };
  readonly cvButtons: Readonly<Record<'en' | 'es', string>>;
  readonly cvHelper: string;
  readonly portraitAlt: string;
}

export interface SkillsPlateCopy {
  readonly label: string;
  readonly scrollHint: string;
  readonly meta: string;
  readonly key: {
    readonly label: string;
    readonly level: string;
    readonly levelNote: string;
    readonly mark: string;
    readonly markNote: string;
    readonly name: string;
    readonly bar: string;
    readonly barNote: string;
  };
  readonly legend: string;
  readonly series: string;
  readonly stats: { readonly count: string; readonly mean: string; readonly peak: string };
  readonly spectrum: { readonly label: string; readonly lines: string };
  readonly viewfinder: { readonly overview: string; readonly target: string; readonly all: string };
  readonly range: string;
  readonly rangeRow: string;
  readonly rulerCorner: string;
  readonly readout: string;
  readonly barLabel: string;
  readonly countLabel: string;
}

export interface SkillsCopy {
  readonly title: string;
  readonly heading: RichText;
  readonly subtitle: string;
  readonly description: string;
  readonly categories: Readonly<Record<SkillCategory, string>>;
  /** Short first-person aside shown under the intro, before the grid. */
  readonly note: { readonly label: string; readonly text: string };
  readonly plate: SkillsPlateCopy;
}

export interface ExperienceCopy {
  readonly id: string;
  readonly position: string;
  readonly period: string;
  readonly description?: string;
  readonly responsibilities: readonly string[];
  readonly achievements: readonly string[];
}

export interface EducationCopy {
  readonly id: string;
  /** Span label on the timeline. */
  readonly short: string;
  readonly title: string;
  readonly institution: string;
  readonly period: string;
  readonly description: string;
  readonly category: EducationCategory;
}

/** Duration labels; each holds `{n}`. */
export interface DurationCopy {
  readonly year: string;
  readonly years: string;
  readonly month: string;
  readonly months: string;
}

export interface ResumeTimelineCopy {
  readonly scale: string;
  readonly scrollHint: string;
  readonly now: string;
  readonly lanes: { readonly time: string; readonly work: string; readonly education: string };
  readonly lanesLabel: string;
  readonly jumpTo: string;
  readonly meta: { readonly period: string; readonly location: string; readonly span: string; readonly entries: string };
  readonly stackLabel: string;
  readonly entries: string;
  readonly duration: DurationCopy;
}

export interface ResumeCopy {
  readonly title: string;
  readonly heading: RichText;
  readonly subtitle: string;
  readonly workHeading: string;
  readonly educationHeading: string;
  readonly tasksLabel: string;
  readonly achievementsLabel: string;
  readonly presentLabel: string;
  readonly educationCategories: Readonly<Record<EducationCategory, string>>;
  readonly experience: readonly ExperienceCopy[];
  readonly education: readonly EducationCopy[];
  readonly timeline: ResumeTimelineCopy;
}

export interface ProjectsCopy {
  readonly title: string;
  readonly heading: RichText;
  readonly intro: string;
  readonly confidentiality: string;
  readonly categoryLabels: Readonly<Record<ProjectCategory, string>>;
  /** Compact category for the card header. */
  readonly categoryShort: Readonly<Record<ProjectCategory, string>>;
  readonly demoLabel: string;
  readonly siteLabel: string;
  readonly codeLabel: string;
  readonly technologiesLabel: string;
  readonly detail: ProjectDetailCopy;
  readonly exploded: ProjectsExplodedCopy;
}

export interface ProjectsExplodedCopy {
  readonly hud: { readonly view: string; readonly angle: string; readonly hint: string };
  readonly footer: { readonly hint: string; readonly next: string; readonly nextLabel: string; readonly end: string };
  /** Label under the odometer's "/ <product count>". */
  readonly counter: string;
  /** Product meta count. */
  readonly parts: { readonly one: string; readonly many: string };
  /** Tablist aria-label. */
  readonly partsLabel: string;
  /** Rail nav aria-label. */
  readonly railLabel: string;
  readonly plates: { readonly stack: string; readonly spec: string; readonly base: string; readonly logos: string; readonly screens: string };
  readonly spec: { readonly kind: string; readonly part: string; readonly category: string; readonly links: string };
}

export interface ProjectDetailCopy {
  readonly open: string;
  readonly close: string;
  readonly overview: string;
  readonly architecture: string;
  readonly highlights: string;
  readonly stack: string;
  readonly media: string;
  readonly related: string;
  readonly ecosystem: string;
  readonly team: Readonly<Record<ProjectTeam, string>>;
  readonly imageSoon: string;
  readonly openImage: string;
  readonly previousImage: string;
  readonly nextImage: string;
  readonly stackGroups: Readonly<Record<StackGroup, string>>;
  readonly parts: Readonly<Record<ProjectPart, string>>;
  readonly kinds: Readonly<Record<ProjectKind, string>>;
}

export interface TestimonialCopy {
  readonly id: string;
  readonly role: string;
  readonly quote: string;
}

export interface TestimonialsCopy {
  readonly title: string;
  readonly heading: RichText;
  readonly items: readonly TestimonialCopy[];
}

/** Personal traits of the "life philosophy" section; icon and fill are assigned per id in the section. */
export type PhilosophyCardId =
  | 'football'
  | 'friends'
  | 'newPlaces'
  | 'travelMusic'
  | 'curiosity'
  | 'beers'
  | 'goals'
  | 'temper';

export interface PhilosophyCard {
  readonly id: PhilosophyCardId;
  readonly title: string;
  readonly text: string;
}

export interface PhilosophyCopy {
  readonly heading: RichText;
  /** Opening statement, shown prominently under the heading. */
  readonly intro: string;
  readonly cards: readonly PhilosophyCard[];
  /** Emotional closing statement, rendered as a standout quote. */
  readonly closing: string;
}

export interface ContactCopy {
  readonly title: string;
  readonly heading: RichText;
  readonly subtitle: string;
  readonly text: string;
  readonly emailLabel: string;
  readonly form: {
    readonly nameLabel: string;
    readonly namePlaceholder: string;
    readonly emailLabel: string;
    readonly emailPlaceholder: string;
    readonly messageLabel: string;
    readonly messagePlaceholder: string;
    readonly submit: string;
    readonly sending: string;
    /** Outcome announced after a submit; `{hours}` is replaced with the hours until the limit resets. */
    readonly status: {
      readonly success: string;
      readonly rateLimited: string;
      readonly error: string;
    };
    readonly errors: {
      readonly name: string;
      readonly email: string;
      readonly message: string;
    };
  };
}

export interface FooterCopy {
  readonly text: string;
  readonly linksHeading: string;
  readonly followHeading: string;
  readonly legal: string;
  readonly colophon: ColophonCopy;
}

/** "About this site" block in the footer: the site's own stack and the design credit. */
export interface ColophonCopy {
  readonly label: string;
  readonly builtWith: string;
  /** Credit sentence; `{link}` marks where the linked `creditLink` text goes. */
  readonly credit: string;
  readonly creditLink: string;
}

export interface LocalizedCopy {
  readonly meta: MetaCopy;
  readonly ui: UiCopy;
  readonly hero: HeroCopy;
  readonly about: AboutCopy;
  readonly skills: SkillsCopy;
  readonly resume: ResumeCopy;
  readonly projects: ProjectsCopy;
  readonly testimonials: TestimonialsCopy;
  readonly philosophy: PhilosophyCopy;
  readonly contact: ContactCopy;
  readonly footer: FooterCopy;
}
