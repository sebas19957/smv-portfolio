/**
 * View model of the exploded Projects section: entries grouped into products, each with its parts
 * and its plates. Server-only: imported by Astro components, never by client code (it reads the
 * i18n runtime and the image glob).
 */
import type { ImageMetadata } from 'astro';
import {
  fillTemplate,
  pad2,
  type AccentKey,
  type PortfolioContent,
  type ProjectCategory,
  type ProjectEntry,
  type ProjectKind,
  type ProjectsCopy,
  type ProjectText,
  type TechChip,
  type TechId,
} from '../../i18n';
import { keyTech, PHONE_SCREENS_MAX, platesOf, type PlateSpec } from './plates';
import { detailShots, projectMedia, type ProjectMedia, type ProjectShot } from './project-media';
import { groupByProduct } from './projects-model';
import { cardChips, stackLogos } from './project-stack';

export interface PartLink { readonly href: string; readonly label: string }

export interface PartView {
  readonly slug: string;
  /** 1-based inside the product. */
  readonly number: number;
  readonly accent: AccentKey;
  readonly kind: ProjectKind;
  /** `detail.parts[part]`. */
  readonly label: string;
  readonly title: ProjectText['title'];
  /** Title with the soft hyphens stripped. */
  readonly titleText: string;
  readonly summary: string;
  readonly team: string | null;
  readonly chips: readonly TechChip[];
  /** live → Demo, site → Website, repo → Code. */
  readonly links: readonly PartLink[];
  readonly media: ProjectMedia;
  /** `${titleText} — ${caption}`, or `titleText` when the cover has no caption. */
  readonly coverAlt: string;
  readonly coverBackdrop?: string;
  readonly logos: readonly TechId[];
  /** Mobile parts: their first phone screens; empty otherwise. */
  readonly screens: readonly ProjectShot[];
}

export interface PlateRow { readonly label: string; readonly value: string }

export interface PlateView extends PlateSpec {
  readonly accent: AccentKey;
  /** The plate's label without the index: the part label, or the extra plate's own label. */
  readonly label: string;
  /** Callout tag, prefixed with the plate's index: "01 — Frontend" (preflight F16). */
  readonly tag: string;
  readonly sub: string;
  readonly dims: string;
  /** Spec plate only, else empty. */
  readonly rows: readonly PlateRow[];
}

export interface ProductView {
  readonly key: string;
  readonly number: number;
  /** Lead part's accent. */
  readonly accent: AccentKey;
  /** Lead part's title. */
  readonly name: ProjectText['title'];
  readonly nameText: string;
  readonly category: ProjectCategory;
  /** "Personal — 3 parts". */
  readonly meta: string;
  readonly parts: readonly PartView[];
  readonly plates: readonly PlateView[];
}

/** Shown where a plate has no value of its own. */
const NONE = '—';

const SOFT_HYPHEN = '\u00ad';

const plainTitle = (title: ProjectText['title']): string => `${title.base}${title.accent}`.replaceAll(SOFT_HYPHEN, '');

/** A cover plate's dims readout: the image's intrinsic size. */
export function imageDims(image: Pick<ImageMetadata, 'width' | 'height'>): string {
  return `${image.width}×${image.height}`;
}

function partLinks(entry: ProjectEntry, copy: ProjectsCopy): PartLink[] {
  const { live, site, repo } = entry.links ?? {};
  return [
    live ? { href: live, label: copy.demoLabel } : null,
    site ? { href: site, label: copy.siteLabel } : null,
    repo ? { href: repo, label: copy.codeLabel } : null,
  ].filter((link): link is PartLink => link !== null);
}

function partView(entry: ProjectEntry, index: number, content: PortfolioContent): PartView {
  const copy = content.copy.projects;
  const text = entry.copy[content.locale];
  const titleText = plainTitle(text.title);
  const media = projectMedia(entry.slug, entry.cover);
  const caption = media.cover && entry.captions?.[media.cover.key]?.[content.locale];
  return {
    slug: entry.slug,
    number: index + 1,
    accent: entry.accent,
    kind: entry.kind,
    label: copy.detail.parts[entry.part],
    title: text.title,
    titleText,
    summary: text.summary,
    team: entry.team ? copy.detail.team[entry.team] : null,
    chips: cardChips(entry),
    links: partLinks(entry, copy),
    media,
    coverAlt: caption ? `${titleText} — ${caption}` : titleText,
    coverBackdrop: entry.coverBackdrop,
    logos: stackLogos(entry),
    screens: entry.kind === 'mobile' ? detailShots(media, entry.kind).slice(0, PHONE_SCREENS_MAX) : [],
  };
}

type PlateFace = Pick<PlateView, 'sub' | 'dims' | 'rows'> & { readonly label: string };

/** A part's own plate: its label, its key technology, and a size readout of what the plate shows. */
function partFace(plate: PlateSpec, part: PartView, copy: ProjectsCopy): PlateFace {
  const { plates } = copy.exploded;
  const dims = (() => {
    switch (plate.kind) {
      case 'cover':
        return part.media.cover ? imageDims(part.media.cover.image) : NONE;
      case 'phones':
        return fillTemplate(plates.screens, { count: part.screens.length });
      case 'stack':
        return fillTemplate(plates.logos, { count: part.logos.length });
      default:
        return NONE;
    }
  })();
  return { label: part.label, sub: keyTech(part.chips), dims, rows: [] };
}

/** An extra plate of a single-part product, built from that part's existing data only. */
function extraFace(plate: PlateSpec, part: PartView, product: { key: string; category: ProjectCategory }, copy: ProjectsCopy): PlateFace {
  const { plates, spec } = copy.exploded;
  const category = copy.categoryShort[product.category];
  switch (plate.kind) {
    case 'stack': {
      const logos = fillTemplate(plates.logos, { count: part.logos.length });
      return { label: plates.stack, sub: logos, dims: logos, rows: [] };
    }
    case 'spec':
      return {
        label: plates.spec,
        sub: category,
        dims: '1 : 1',
        rows: [
          { label: spec.kind, value: copy.detail.kinds[part.kind] },
          { label: spec.part, value: part.label },
          { label: spec.category, value: category },
          { label: spec.links, value: part.links.map((link) => link.label).join(' · ') || NONE },
        ],
      };
    case 'base':
      return { label: plates.base, sub: `SMV / ${product.key.toUpperCase()}`, dims: NONE, rows: [] };
    default:
      throw new Error(`no extra plate of kind "${plate.kind}"`);
  }
}

function productCategory(key: string, entries: readonly ProjectEntry[]): ProjectCategory {
  const categories = new Set(entries.map((entry) => entry.category));
  if (categories.size !== 1) throw new Error(`product "${key}" mixes categories: ${[...categories].join(', ')}`);
  return entries[0].category;
}

/** Groups the entries into products (data order) and builds each product's parts and plates. */
export function buildProjectsView(entries: readonly ProjectEntry[], content: PortfolioContent): ProductView[] {
  const copy = content.copy.projects;
  return groupByProduct(entries).map((group, index) => {
    const key = group[0].product;
    const category = productCategory(key, group);
    const parts = group.map((entry, i) => partView(entry, i, content));
    const specs = platesOf(
      parts.map((part) => ({ kind: part.kind, hasCover: part.kind === 'mobile' ? part.screens.length > 0 : Boolean(part.media.cover) })),
    );
    const plates = specs.map((plate, j): PlateView => {
      const part = parts[plate.part];
      const { label, ...face } = plate.extra ? extraFace(plate, part, { key, category }, copy) : partFace(plate, part, copy);
      return { ...plate, accent: part.accent, label, tag: `${pad2(j + 1)} — ${label}`, ...face };
    });
    const lead = parts[0];
    const count = parts.length;
    return {
      key,
      number: index + 1,
      accent: lead.accent,
      name: lead.title,
      nameText: lead.titleText,
      category,
      meta: `${copy.categoryShort[category]} — ${fillTemplate(count === 1 ? copy.exploded.parts.one : copy.exploded.parts.many, { count })}`,
      parts,
      plates,
    };
  });
}
