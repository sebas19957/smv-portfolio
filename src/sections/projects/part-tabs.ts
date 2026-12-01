import { noop, type Dispose } from '../../shared/lib/dispose';
import { tabKeyTarget } from './projects-model';

export interface PartTabs {
  /** The selected part: the tab with `aria-selected="true"` (0 when none is). */
  readonly selected: number;
  /**
   * Selects a part's tab now (`aria-selected` and the roving `tabindex`) and, unless `showPanel` is
   * `false`, shows its panel too (preflight F7: only an explicit `false` defers the panel).
   */
  select(part: number, options?: { readonly showPanel?: boolean }): void;
  /** Shows a part's panel (`data-xv-on`) and hides the others; the tabs are left alone. */
  showPanel(part: number): void;
  /** Removes the listeners; the last binding of the product also puts its server markup back. */
  readonly dispose: Dispose;
}

interface Binding {
  count: number;
  /** Writes back what the first binding found: the server markup. */
  readonly restore: () => void;
}

/** Live bindings per product: the tablist stays bound while any is. */
const bindings = new WeakMap<HTMLElement, Binding>();

function setOrRemove(el: Element, name: string, value: string | null): void {
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}

/** Records the attributes a binding writes, so the last dispose can write them back verbatim. */
function recordServerState(tabs: readonly HTMLElement[], panels: readonly HTMLElement[]): () => void {
  const tabState = tabs.map((tab) => [tab, tab.getAttribute('aria-selected'), tab.getAttribute('tabindex')] as const);
  const panelState = panels.map((panel) => [panel, panel.getAttribute('data-xv-on'), panel.getAttribute('role')] as const);
  return () => {
    for (const [tab, selected, tabindex] of tabState) {
      setOrRemove(tab, 'aria-selected', selected);
      setOrRemove(tab, 'tabindex', tabindex);
    }
    for (const [panel, on, role] of panelState) {
      setOrRemove(panel, 'data-xv-on', on);
      setOrRemove(panel, 'role', role);
    }
  };
}

const INERT: PartTabs = { selected: 0, select: () => {}, showPanel: () => {}, dispose: noop };

/**
 * Binds a product's part tabs (`PartTabs.astro`, the WAI-ARIA tabs pattern with manual roving
 * focus): its panels become `tabpanel`s; a click on a tab, or ArrowLeft/ArrowRight (wrapping),
 * Home and End on one, call `onSelect` with the part, and the keys also move the focus there. The
 * caller decides what selecting means (at once in swipe, a crossfade in the pin) and calls `select`.
 *
 * Two layouts bind the same tablist (swipe and the pinned scene), and a mode switch can bind the
 * next before it disposes the last, so bindings are counted per product: each dispose removes its
 * own listeners, and only the last one restores the server markup (`aria-selected`, `tabindex`,
 * `data-xv-on`, no `role`). Each dispose releases its binding once, however often it runs.
 */
export function bindPartTabs(product: HTMLElement, onSelect: (part: number) => void): PartTabs {
  const tablist = product.querySelector<HTMLElement>('[data-xv-tabs]');
  const tabs = tablist ? [...tablist.querySelectorAll<HTMLElement>('[data-xv-tab]')] : [];
  const panels = [...product.querySelectorAll<HTMLElement>('[data-xv-panels] > [data-xv-panel]')];
  if (!tablist || !tabs.length) return INERT;

  const binding = bindings.get(product) ?? { count: 0, restore: recordServerState(tabs, panels) };
  binding.count += 1;
  bindings.set(product, binding);
  panels.forEach((panel) => panel.setAttribute('role', 'tabpanel'));

  const tabOf = (event: Event) => {
    const tab = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-xv-tab]') : null;
    return tab ? tabs.indexOf(tab) : -1;
  };
  const listening = new AbortController();
  tablist.addEventListener(
    'click',
    (event) => {
      const part = tabOf(event);
      if (part >= 0) onSelect(part);
    },
    { signal: listening.signal },
  );
  tablist.addEventListener(
    'keydown',
    (event) => {
      const from = tabOf(event);
      const to = from >= 0 ? tabKeyTarget(event.key, from, tabs.length) : null;
      if (to === null) return;
      event.preventDefault();
      tabs[to].focus();
      onSelect(to);
    },
    { signal: listening.signal },
  );

  let bound = true;
  const showPanel = (part: number) => {
    if (!bound || !panels[part]) return;
    panels.forEach((panel, k) => panel.toggleAttribute('data-xv-on', k === part));
  };

  return {
    get selected() {
      return Math.max(0, tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true'));
    },
    select: (part, { showPanel: show = true } = {}) => {
      if (!bound || !tabs[part]) return;
      tabs.forEach((tab, k) => {
        tab.setAttribute('aria-selected', String(k === part));
        tab.setAttribute('tabindex', k === part ? '0' : '-1');
      });
      if (show) showPanel(part);
    },
    showPanel,
    dispose: () => {
      if (!bound) return;
      bound = false;
      listening.abort();
      binding.count -= 1;
      if (binding.count > 0) return;
      bindings.delete(product);
      binding.restore();
    },
  };
}
