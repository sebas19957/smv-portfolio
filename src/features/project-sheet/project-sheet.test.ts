// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initProjectSheet } from './project-sheet';

const SLUGS = ['daylo', 'mundial'];

function renderPage() {
  document.body.innerHTML = `
    <button type="button" data-project-open="daylo">Daylo</button>
    <button type="button" data-project-open="mundial">Mundial</button>
    <dialog data-project-sheet data-sheet-src="/project-sheets/lang-en/" data-sheet-slugs="${SLUGS.join(' ')}">
      <p><span data-sheet-crumb></span></p>
      <button type="button" data-sheet-close>Close</button>
      <div data-sheet-scroll><div data-sheet-content></div></div>
      <div data-lightbox-root hidden>
        <img data-lightbox-img alt="" />
        <button type="button" data-lightbox-prev></button>
        <button type="button" data-lightbox-next></button>
        <button type="button" data-lightbox-close></button>
        <p data-lightbox-caption></p>
      </div>
    </dialog>`;
}

const sheet = (slug: string) =>
  `<meta name="robots" content="noindex"><article data-detail-slug="${slug}" data-title-id="title-${slug}"><span class="num-badge">0${SLUGS.indexOf(slug) + 1}</span><h2 id="title-${slug}">${slug}</h2></article>`;

type Deferred = { resolve: (response: Response) => void; reject: (error: unknown) => void };

/** fetch stub whose responses are released by the test, one deferred per call. */
function stubFetch() {
  const calls: { url: string; deferred: Deferred }[] = [];
  const fetchStub = vi.fn(
    (url: RequestInfo | URL) =>
      new Promise<Response>((resolve, reject) => calls.push({ url: String(url), deferred: { resolve, reject } })),
  );
  vi.stubGlobal('fetch', fetchStub);
  const respond = async (index: number, body: string, status = 200) => {
    calls[index].deferred.resolve(new Response(body, { status }));
    await flush();
  };
  return { calls, fetchStub, respond };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
/**
 * happy-dom queues a `hashchange` for `history.replaceState` (browsers never do): let it fire before
 * the controller listens, so a test sees only the navigation it dispatches.
 */
const drainHashChange = flush;
const click = (slug: string) => document.querySelector<HTMLElement>(`[data-project-open="${slug}"]`)!.click();
const dialog = () => document.querySelector<HTMLDialogElement>('[data-project-sheet]')!;
const mounted = () => dialog().querySelector<HTMLElement>('[data-detail-slug]')?.dataset.detailSlug;

describe('initProjectSheet', () => {
  let dispose = () => {};

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    renderPage();
  });

  afterEach(() => {
    dispose();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('fetches a sheet on first open, then mounts it and opens the dialog', async () => {
    const { calls, respond } = stubFetch();
    dispose = initProjectSheet(null);

    click('daylo');
    expect(dialog().open).toBe(false);
    expect(calls[0].url).toBe('/project-sheets/lang-en/daylo/');
    await respond(0, sheet('daylo'));

    expect(dialog().open).toBe(true);
    expect(mounted()).toBe('daylo');
    expect(dialog().querySelector('meta')).toBeNull();
    expect(dialog().getAttribute('aria-labelledby')).toBe('title-daylo');
    expect(location.hash).toBe('#project-daylo');
  });

  it('opens an already fetched sheet right away, without another request', async () => {
    const { fetchStub, respond } = stubFetch();
    dispose = initProjectSheet(null);
    click('daylo');
    await respond(0, sheet('daylo'));
    dialog().close();

    click('daylo');

    expect(dialog().open).toBe(true);
    expect(mounted()).toBe('daylo');
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('never opens a broken sheet: a failed request leaves it closed and the next open retries', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { respond } = stubFetch();
    dispose = initProjectSheet(null);

    click('daylo');
    await respond(0, 'nope', 500);
    expect(dialog().open).toBe(false);

    click('daylo');
    await respond(1, sheet('daylo'));
    expect(dialog().open).toBe(true);
    expect(mounted()).toBe('daylo');
  });

  it('shows only the latest requested project when responses arrive out of order', async () => {
    const { respond } = stubFetch();
    dispose = initProjectSheet(null);

    click('daylo');
    click('mundial');
    await respond(1, sheet('mundial'));
    await respond(0, sheet('daylo'));

    expect(mounted()).toBe('mundial');
  });

  it('opens the deep-linked project on load', async () => {
    window.history.replaceState(null, '', '/#project-mundial');
    const { calls, respond } = stubFetch();
    dispose = initProjectSheet(null);
    // The deep link waits for `ready` (resolved by default), so it opens a microtask later.
    await flush();

    expect(calls[0].url).toBe('/project-sheets/lang-en/mundial/');
    await respond(0, sheet('mundial'));

    expect(dialog().open).toBe(true);
    expect(mounted()).toBe('mundial');
  });

  it('ignores a malformed project hash, on load and on navigation', async () => {
    const { fetchStub } = stubFetch();
    window.history.replaceState(null, '', '/#project-%E0%A4%A');
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener('error', onError);
    dispose = initProjectSheet(null);
    await flush();
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    window.removeEventListener('error', onError);

    expect(errors).toEqual([]);
    expect(fetchStub).not.toHaveBeenCalled();
    expect(dialog().open).toBe(false);
  });

  it('ignores unknown projects', () => {
    const { fetchStub } = stubFetch();
    window.history.replaceState(null, '', '/#project-unknown');
    dispose = initProjectSheet(null);

    expect(fetchStub).not.toHaveBeenCalled();
    expect(dialog().open).toBe(false);
  });

  // Characterization (preflight F21): the deep link already waited for `ready` before deep-link.ts.
  it('waits for ready before opening a deep link', async () => {
    window.history.replaceState(null, '', '/#project-mundial');
    await drainHashChange();
    const { calls } = stubFetch();
    let release = () => {};
    const ready = new Promise<void>((resolve) => (release = resolve));
    const onNavigate = vi.fn();
    dispose = initProjectSheet(null, ready, onNavigate);

    await flush();
    expect(calls).toHaveLength(0);

    release();
    await flush();
    expect(calls.map((call) => call.url)).toEqual(['/project-sheets/lang-en/mundial/']);
    // The load's own deep link is revealed by the caller's `ready`, not by the navigation hook.
    expect(onNavigate).not.toHaveBeenCalled();
  });

  describe('onNavigate (preflight F18)', () => {
    it('reports a hash navigation to a project, and opens it', async () => {
      window.history.replaceState(null, '', '/#project-mundial');
      await drainHashChange();
      const { calls } = stubFetch();
      const onNavigate = vi.fn();
      // `ready` never resolves: only the navigation below may open the sheet.
      dispose = initProjectSheet(null, new Promise<void>(() => {}), onNavigate);

      window.dispatchEvent(new HashChangeEvent('hashchange'));

      expect(onNavigate).toHaveBeenCalledExactlyOnceWith('mundial');
      expect(calls.map((call) => call.url)).toEqual(['/project-sheets/lang-en/mundial/']);
    });

    it('reports a related-part link inside the open sheet, and closing focuses that part on the page', async () => {
      const { respond } = stubFetch();
      const onNavigate = vi.fn();
      dispose = initProjectSheet(null, Promise.resolve(), onNavigate);
      click('daylo');
      await respond(0, `${sheet('daylo')}<button type="button" class="detail__related" data-project-open="mundial">Mundial</button>`);
      // Opening from the page's own trigger is no navigation: that product is already in view.
      expect(onNavigate).not.toHaveBeenCalled();

      dialog().querySelector<HTMLElement>('.detail__related')!.click();
      await respond(1, sheet('mundial'));
      expect(onNavigate).toHaveBeenCalledExactlyOnceWith('mundial');
      expect(mounted()).toBe('mundial');

      dialog().close();
      expect(document.activeElement).toBe(document.querySelector('body > [data-project-open="mundial"]'));
    });

    it('is not called for a hash naming an unknown project', async () => {
      window.history.replaceState(null, '', '/#project-unknown');
      await drainHashChange();
      stubFetch();
      const onNavigate = vi.fn();
      dispose = initProjectSheet(null, new Promise<void>(() => {}), onNavigate);

      window.dispatchEvent(new HashChangeEvent('hashchange'));

      expect(onNavigate).not.toHaveBeenCalled();
    });
  });
});
