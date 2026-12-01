import { describe, expect, it } from 'vitest';
import { NAME_EM_PER_CHAR, nameWordEm } from './product-name';

describe('nameWordEm', () => {
  it('estimates the width of the longest word, in em', () => {
    expect(nameWordEm('WorkTraceSearch Web')).toBeCloseTo(15 * NAME_EM_PER_CHAR);
    expect(nameWordEm('Aldental - Purchase Order Management')).toBeCloseTo(10 * NAME_EM_PER_CHAR);
    expect(nameWordEm('Daylo')).toBeCloseTo(5 * NAME_EM_PER_CHAR);
  });

  it('counts user-perceived characters, and soft hyphens never split a word', () => {
    expect(nameWordEm('Gestión de Órdenes')).toBeCloseTo(7 * NAME_EM_PER_CHAR);
    expect(nameWordEm('Work­Trace­Search Web')).toBeCloseTo(15 * NAME_EM_PER_CHAR);
  });

  it('keeps two decimals and never drops below one character', () => {
    expect(nameWordEm('InformPorcinos® Website')).toBe(Math.round(15 * NAME_EM_PER_CHAR * 100) / 100);
    expect(nameWordEm('')).toBeCloseTo(NAME_EM_PER_CHAR);
  });
});
