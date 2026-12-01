/** URL hash prefix of a project deep link: `#project-<slug>` opens that project's detail sheet. */
export const PROJECT_HASH_PREFIX = '#project-';

/**
 * The project slug a URL hash deep-links to: `null` when it is not a project hash, when the slug is
 * empty, or for a malformed escape such as `#project-%E0%A4%A`.
 */
export function projectSlugFromHash(hash: string): string | null {
  if (!hash.startsWith(PROJECT_HASH_PREFIX)) return null;
  try {
    return decodeURIComponent(hash.slice(PROJECT_HASH_PREFIX.length)) || null;
  } catch {
    return null;
  }
}
