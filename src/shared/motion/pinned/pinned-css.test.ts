import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./pinned.css', import.meta.url), 'utf8');

describe('pinned.css --pin-safe-right', () => {
  it('registers the property as an inherited length defaulting to 0px', () => {
    expect(css.length).toBeGreaterThan(0);
    expect(css).toMatch(/@property --pin-safe-right\s*\{[^}]*syntax:\s*'<length>'[^}]*inherits:\s*true[^}]*initial-value:\s*0px/);
  });
  it('sets it on every pin track under the ruler, net of the frame side margin', () => {
    expect(css).toMatch(/html\[data-ruler='on'\] \[data-pin-track\]\s*\{\s*--pin-safe-right:\s*max\(0px, calc\(60px - max\(0px, \(100vw - var\(--frame-max\)\) \/ 2\)\)\)/);
  });
});
