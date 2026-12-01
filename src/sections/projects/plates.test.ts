import { describe, expect, it } from 'vitest';
import { keyTech, partPlateKind, plateForPart, platesOf } from './plates';

const web = { kind: 'web', hasCover: true } as const;
const api = { kind: 'backend', hasCover: true } as const;
const app = { kind: 'mobile', hasCover: true } as const;
const shape = (plates: ReturnType<typeof platesOf>) => plates.map((p) => `${p.kind}:${p.part}${p.extra ? '+' : ''}`);

describe('partPlateKind', () => {
  it.each([
    [api, 'stack'], [{ kind: 'backend', hasCover: false }, 'stack'], [web, 'cover'], [{ kind: 'web', hasCover: false }, 'placeholder'],
    [app, 'phones'], [{ kind: 'mobile', hasCover: false }, 'placeholder'],
  ] as const)('%j → %s', (part, kind) => expect(partPlateKind(part)).toBe(kind));
});

describe('platesOf', () => {
  it('gives every part one plate, in part order', () => {
    expect(shape(platesOf([app, api, web, api]))).toEqual(['phones:0', 'stack:1', 'cover:2', 'stack:3']);
  });
  it('fills a single web part out with a stack and a spec plate', () => {
    expect(shape(platesOf([web]))).toEqual(['cover:0', 'stack:0+', 'spec:0+']);
  });
  it('fills a single backend part out with a spec and a base plate', () => {
    expect(shape(platesOf([api]))).toEqual(['stack:0', 'spec:0+', 'base:0+']);
  });
  it('fills a single coverless or mobile part out like a web one', () => {
    expect(shape(platesOf([{ kind: 'web', hasCover: false }]))).toEqual(['placeholder:0', 'stack:0+', 'spec:0+']);
    expect(shape(platesOf([app]))).toEqual(['phones:0', 'stack:0+', 'spec:0+']);
  });
  it('rejects a product without parts', () => expect(() => platesOf([])).toThrow(RangeError));
});

describe('keyTech', () => {
  it('names the first chip that is not a language', () => {
    expect(keyTech([{ label: 'TypeScript', tech: 'typescript' }, { label: 'Next.js 16', tech: 'nextjs' }])).toBe('Next.js 16');
    expect(keyTech([{ label: 'Python 3.14', tech: 'python' }, { label: 'Custom lib' }])).toBe('Custom lib');
  });
  it('falls back to the first chip, then to nothing', () => {
    expect(keyTech([{ label: 'Dart', tech: 'dart' }, { label: 'Kotlin', tech: 'kotlin' }])).toBe('Dart');
    expect(keyTech([])).toBe('');
  });
});

describe('plateForPart', () => {
  it('finds the plate of a part; extras never shadow part 0', () => {
    expect(plateForPart([0, 1, 2, 3], 2)).toBe(2);
    expect(plateForPart([0, 0, 0], 0)).toBe(0);
    expect(plateForPart([0, 1], 5)).toBe(-1);
  });
});
