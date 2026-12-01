import { describe, expect, it } from 'vitest';
import { getContent } from '../../i18n';
import { PROJECTS } from '../../i18n/content/projects';
import { buildProjectsView, imageDims } from './projects-view';

const EN = buildProjectsView(PROJECTS, getContent('en'));
const ES = buildProjectsView(PROJECTS, getContent('es'));

describe('buildProjectsView', () => {
  it('keeps every entry exactly once, grouped into 11 products', () => {
    expect(EN.flatMap((p) => p.parts.map((part) => part.slug))).toEqual(PROJECTS.map((e) => e.slug));
    expect(EN.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
  it('names each product after its lead part', () => {
    expect(EN[0].name).toEqual({ base: 'Work­Trace­Search ', accent: 'Web' });
    expect(EN[0].nameText).toBe('WorkTraceSearch Web');
    expect(EN[3].name).toEqual({ base: '', accent: 'Daylo' });
    expect(ES[5].nameText).toBe('Mundial 2026 Pronósticos');
  });
  it('writes the category and the part count', () => {
    expect([EN[0].meta, EN[10].meta, ES[0].meta]).toEqual(['Personal — 3 parts', 'Work — 1 part', 'Personal — 3 partes']);
  });
  it('builds the plates of every product', () => {
    expect(EN.map((p) => p.plates.map((plate) => plate.kind).join(' '))).toEqual([
      'cover stack stack', 'cover stack', 'phones stack cover stack', 'phones stack', 'cover stack spec', 'cover stack',
      'cover stack', 'cover stack', 'cover stack spec', 'cover stack', 'stack spec base',
    ]);
    // Preflight F16: the callout tag keeps the spec's index ("01 — APP"), pad2(j+1) of the plate.
    expect(EN[0].plates.map((plate) => [plate.tag, plate.sub])).toEqual([['01 — Frontend', 'Next.js 16'], ['02 — Backend', 'FastAPI'], ['03 — Workers', 'Celery']]);
    expect(EN[10].plates.map((plate) => plate.tag)).toEqual(['01 — Backend', '02 — Spec', '03 — Base']);
    expect(EN[10].plates[2].sub).toBe('SMV / MONTHLY-REPORTS');
  });
  it('keeps each plate label without the index, for the plate strip', () => {
    expect(EN[0].plates.map((plate) => plate.label)).toEqual(['Frontend', 'Backend', 'Workers']);
    expect(EN[10].plates.map((plate) => plate.label)).toEqual(['Backend', 'Spec', 'Base']);
    expect(ES[4].plates.map((plate) => plate.label)).toEqual([ES[4].parts[0].label, 'Stack', 'Ficha']);
  });
  it('lists the spec plate rows from existing data only', () => {
    expect(EN[4].plates[2].rows.map((r) => [r.label, r.value])).toEqual([['Kind', 'Web'], ['Part', 'Full stack'], ['Category', 'Personal'], ['Links', 'Demo']]);
    expect(EN[10].plates[1].rows.map((r) => r.value)).toEqual(['Backend', 'Backend', 'Work', '—']);
  });
  it('gives the mobile parts three screens', () => {
    expect([EN[2].parts[0].screens.length, EN[3].parts[0].screens.length]).toEqual([3, 3]);
    expect(EN[2].plates[0].dims).toBe('3 screens');
  });
  it('carries links, team notes and chips unchanged', () => {
    expect(EN.flatMap((p) => p.parts).filter((part) => part.links.length).map((part) => part.slug)).toEqual(['pay-remember', 'synthkeys', 'web-remember', 'informporcinos']);
    expect(EN[4].parts[0].links).toEqual([{ href: 'https://synthkeys.shop/', label: 'Demo' }]);
    expect(EN[4].parts[0].team).toBe('Built in a two-person team');
    expect(EN[0].parts[1].chips[0]).toEqual({ label: 'Python 3.14', tech: 'python' });
  });
  it('writes the plates in Spanish too', () => {
    expect(ES[2].plates[0].tag).toBe('01 — App móvil');
    expect(ES[2].plates[0].dims).toBe('3 pantallas');
    expect(ES[10].plates.map((plate) => plate.tag)).toEqual(['01 — Backend', '02 — Ficha', '03 — Base']);
    expect(ES[10].plates[1].rows.map((r) => r.label)).toEqual(['Tipo', 'Parte', 'Categoría', 'Enlaces']);
  });
  it('gives a part without media a placeholder plate', () => {
    const [product] = buildProjectsView([{ ...PROJECTS[0], slug: 'no-media-fixture' }], getContent('en'));
    expect(product.parts[0].media.cover).toBeUndefined();
    expect(product.parts[0].coverAlt).toBe(product.parts[0].titleText);
    expect(product.plates.map((plate) => plate.kind)).toEqual(['placeholder', 'stack', 'spec']);
    expect(product.plates[0].dims).toBe('—');
  });
  it('fails loudly when the parts of a product disagree on the category', () => {
    const [a, b] = PROJECTS;
    expect(() => buildProjectsView([a, { ...b, category: 'work' }], getContent('en'))).toThrow(/worktracesearch/);
  });
});

// Preflight F21: Vitest imports images as URL strings, so the cover dims are tested on a plain size.
describe('imageDims', () => {
  it('writes the cover size as width × height', () => {
    expect(imageDims({ width: 1600, height: 1000 })).toBe('1600×1000');
  });
});
