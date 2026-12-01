import type { Dispose } from '../../shared/lib/dispose';

/**
 * URL segment of a locale's sheet fragments: `lang-en`, never the bare locale. With
 * `prefixDefaultLocale: false`, Astro's i18n router answers 404 to any path that has a segment
 * equal to the default locale, so `/project-sheets/en/…` would never be served.
 */
export const sheetLocaleSegment = (locale: string) => `lang-${locale}`;

/** Where a locale's sheet fragments live (`src/pages/project-sheets/[locale]/[slug].astro`). */
export const sheetBase = (locale: string) => `/project-sheets/${sheetLocaleSegment(locale)}/`;

/**
 * Project sheets are prerendered as standalone HTML fragments (`/project-sheets/lang-<locale>/<slug>/`)
 * instead of inline <template>s, so the page itself stays light. The loader fetches each one at
 * most once, keeps it parsed in an inert <template> ready to clone, and forgets failures so the
 * next open simply tries again.
 */
export interface SheetLoader {
  /** The parsed sheet, if it has already been fetched. */
  get(slug: string): HTMLTemplateElement | undefined;
  /** Fetches (once) and parses a sheet; resolves `null` on failure (and warns in the console). */
  load(slug: string): Promise<HTMLTemplateElement | null>;
  /** Fetches every given sheet (already loaded or in-flight ones are reused). */
  prefetch(slugs: Iterable<string>): Promise<void>;
  /** Aborts pending requests. */
  readonly dispose: Dispose;
}

export function createSheetLoader(
  urlFor: (slug: string) => string,
  fetchSheet: typeof fetch = (...args) => fetch(...args),
): SheetLoader {
  const ready = new Map<string, HTMLTemplateElement>();
  const pending = new Map<string, Promise<HTMLTemplateElement | null>>();
  const controller = new AbortController();

  const parse = (html: string) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    // The fragment's robots meta only matters to crawlers; never mount it.
    template.content.querySelectorAll('meta').forEach((meta) => meta.remove());
    return template;
  };

  const load = (slug: string): Promise<HTMLTemplateElement | null> => {
    const hit = ready.get(slug);
    if (hit) return Promise.resolve(hit);
    const inFlight = pending.get(slug);
    if (inFlight) return inFlight;
    const url = urlFor(slug);
    const request = fetchSheet(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`answered ${response.status}`);
        return response.text();
      })
      .then((html) => {
        const template = parse(html);
        ready.set(slug, template);
        return template;
      })
      .catch((error: unknown) => {
        // Aborted on dispose: nothing went wrong.
        if (!controller.signal.aborted) {
          console.warn(`Project sheet "${slug}" failed to load from ${url}: ${error instanceof Error ? error.message : String(error)}`);
        }
        return null;
      })
      .finally(() => pending.delete(slug));
    pending.set(slug, request);
    return request;
  };

  return {
    get: (slug) => ready.get(slug),
    load,
    prefetch: async (slugs) => {
      await Promise.all([...slugs].map(load));
    },
    dispose: () => controller.abort(),
  };
}

/**
 * Runs `task` once the page has loaded, `delayMs` more have passed and the main thread is idle
 * (setTimeout fallback where `requestIdleCallback` is missing).
 */
export function afterLoadIdle(task: () => void, delayMs = 0): Dispose {
  let cancel = () => {};
  const idle = () => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(task, { timeout: 3000 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(task, 200);
      cancel = () => window.clearTimeout(id);
    }
  };
  const loaded = () => {
    const id = window.setTimeout(idle, delayMs);
    cancel = () => window.clearTimeout(id);
  };
  if (document.readyState === 'complete') loaded();
  else {
    window.addEventListener('load', loaded, { once: true });
    cancel = () => window.removeEventListener('load', loaded);
  }
  return () => cancel();
}
