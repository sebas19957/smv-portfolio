import { describe, expect, it } from 'vitest';
import { projectSlugFromHash } from './deep-link';

describe('projectSlugFromHash', () => {
  it.each([
    ['#project-pay-remember-admin-api', 'pay-remember-admin-api'], ['#project-a%20b', 'a b'],
    ['#projects', null], ['#project-', null], ['', null], ['#project-%E0%A4%A', null],
  ])('%j → %j', (hash, slug) => expect(projectSlugFromHash(hash)).toBe(slug));
});
