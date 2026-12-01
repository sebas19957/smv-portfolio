/** Pure plate model for the exploded view. Type-only imports, so the client bundle can use it. */
import type { TechChip, TechId } from '../../i18n/content/tech';
import type { ProjectKind } from '../../i18n/types';

export type PlateKind = 'cover' | 'phones' | 'stack' | 'placeholder' | 'spec' | 'base';

export interface PartFacts {
  readonly kind: ProjectKind;
  readonly hasCover: boolean;
}

/** Extras belong to part 0. */
export interface PlateSpec {
  readonly kind: PlateKind;
  readonly part: number;
  readonly extra: boolean;
}

export const PHONE_SCREENS_MAX = 3;

export const LANGUAGE_TECHS: ReadonlySet<TechId> = new Set<TechId>([
  'typescript', 'javascript', 'python', 'dart', 'kotlin', 'php', 'html', 'css', 'nodejs',
]);

export function partPlateKind(part: PartFacts): PlateKind {
  if (part.kind === 'backend') return 'stack';
  if (!part.hasCover) return 'placeholder';
  return part.kind === 'mobile' ? 'phones' : 'cover';
}

const MIN_SINGLE_PART_PLATES = 3;

export function platesOf(parts: readonly PartFacts[]): PlateSpec[] {
  if (parts.length === 0) throw new RangeError('platesOf needs at least one part');
  const plates: PlateSpec[] = parts.map((part, index) => ({ kind: partPlateKind(part), part: index, extra: false }));
  if (parts.length === 1) {
    const extras: PlateKind[] = [];
    if (plates[0].kind !== 'stack') extras.push('stack');
    extras.push('spec', 'base');
    for (const kind of extras) {
      if (plates.length >= MIN_SINGLE_PART_PLATES) break;
      plates.push({ kind, part: 0, extra: true });
    }
  }
  return plates;
}

/** Callout sub line: the first chip that is not a language, else the first chip, else nothing. */
export function keyTech(chips: readonly TechChip[]): string {
  const framework = chips.find((chip) => !chip.tech || !LANGUAGE_TECHS.has(chip.tech));
  return (framework ?? chips[0])?.label ?? '';
}

/** Index of the first plate of `part`, or -1. */
export function plateForPart(plateParts: readonly number[], part: number): number {
  return plateParts.indexOf(part);
}
