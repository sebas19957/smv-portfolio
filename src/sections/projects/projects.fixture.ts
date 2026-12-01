import { pad2 } from '../../i18n';
import type { AccentKey, ProjectKind } from '../../i18n/types';
import gsap from '../../shared/motion/gsap';
import { platesOf, type PlateKind, type PlateSpec } from './plates';

/**
 * Test support for the Projects controllers: the Task 7 DOM contract (`ProjectsSection.astro` and
 * its components), trimmed to the hooks the controllers read and write but keeping the stage chrome
 * (HUD, floor, odometer, rail, footer) and the server inline styles a dispose must keep; plus the
 * happy-dom layout stubs, the GSAP settle helpers (preflight F8) and an attribute-order-independent
 * markup snapshot (F20).
 */

/** Part kinds in part order, cycling: a web cover, a mobile phones plate, a backend stack plate. */
const KINDS: readonly ProjectKind[] = ['web', 'mobile', 'backend'];
const LABELS: Readonly<Record<ProjectKind, string>> = { web: 'Frontend', mobile: 'Mobile app', backend: 'Backend' };
const ACCENTS: readonly AccentKey[] = ['blue', 'vermilion', 'violet'];
const EXTRA_LABELS: Readonly<Partial<Record<PlateKind, string>>> = { stack: 'Stack', spec: 'Spec', base: 'Base' };

interface FixturePart {
  readonly slug: string;
  readonly kind: ProjectKind;
  readonly label: string;
  readonly accent: AccentKey;
  /** The part's full title (base, then the accent word). */
  readonly title: string;
}

interface FixtureProduct {
  readonly index: number;
  readonly base: string;
  readonly accentWord: string;
  readonly name: string;
  readonly parts: readonly FixturePart[];
  readonly plates: readonly PlateSpec[];
}

function products(partCounts: readonly number[]): FixtureProduct[] {
  return partCounts.map((count, index) => {
    const base = 'Product ';
    const accentWord = String.fromCharCode(65 + index);
    const name = `${base}${accentWord}`;
    const parts = Array.from({ length: count }, (_, k): FixturePart => {
      const kind = KINDS[k % KINDS.length];
      return { slug: `p${index}-${k}`, kind, label: LABELS[kind], accent: ACCENTS[(index + k) % ACCENTS.length], title: `${name} ${LABELS[kind]}` };
    });
    return { index, base, accentWord, name, parts, plates: platesOf(parts.map((part) => ({ kind: part.kind, hasCover: true }))) };
  });
}

const hud = () => `
  <header class="hud-label xv-hud" data-xv-hud aria-hidden="true">
    <span><b>04</b> — <span data-xv-hud-text>Projects</span></span>
    <span><span data-xv-hud-text>Exploded view</span> · <span data-xv-angle-readout>AXO 56° / 36°</span></span>
    <span class="xv-hud__end"><span data-xv-hud-text>Scroll ↓ next product</span></span>
  </header>`;

const floor = () => `
  <div class="xv-floor" data-xv-floor aria-hidden="true">
    <div class="xv-floor__grid" data-xv-grid></div>
    <svg class="xv-floor__gizmo" data-xv-gizmo>
      ${['x', 'y', 'z'].map((axis) => `<line data-xv-axis="${axis}"></line>`).join('')}
      ${['x', 'y', 'z'].map((axis) => `<text data-xv-axis-label="${axis}">${axis.toUpperCase()}</text>`).join('')}
    </svg>
  </div>`;

const odometer = (total: number) => `
  <div class="xv-odo" data-xv-odo aria-hidden="true">
    <span class="xv-odo__digits">
      ${Array.from({ length: pad2(total).length })
        .map(() => `<span class="xv-odo__window"><span class="xv-odo__col" data-xv-odo-col>${Array.from({ length: 10 }, (_, d) => `<span>${d}</span>`).join('')}</span></span>`)
        .join('')}
    </span>
    <span class="hud-label xv-odo__of"><b>/ ${pad2(total)}</b> Products</span>
  </div>`;

const rail = (list: readonly FixtureProduct[]) => `
  <nav class="xv-rail" data-xv-rail aria-label="Products">
    <div class="xv-rail__track">
      <i class="xv-rail__fill" data-xv-rail-fill aria-hidden="true"></i>
      <ol class="xv-rail__list">
        ${list
          .map(
            (product) =>
              `<li><button type="button" class="xv-rail__tick" data-xv-tick="${product.index}" disabled><span class="xv-rail__num">${pad2(product.index + 1)}</span> <span class="xv-rail__name">${product.name}</span></button></li>`,
          )
          .join('')}
      </ol>
    </div>
  </nav>`;

const tabs = (product: FixtureProduct) => `
  <div class="xv-tabs" data-xv-tabs role="tablist" aria-label="Parts of ${product.name}">
    ${product.parts
      .map(
        (part, k) =>
          `<button type="button" class="xv-tab accent-${part.accent}" data-xv-tab="${k}" role="tab" id="xv-tab-${part.slug}" aria-controls="xv-panel-${part.slug}" aria-selected="${k === 0}" tabindex="${k === 0 ? 0 : -1}" data-xv-label="${part.label}"><span class="xv-tab__n">${pad2(k + 1)}</span> <i class="xv-sq" aria-hidden="true"></i><span>${part.label}</span> <span class="sr-only">${part.title}</span></button>`,
      )
      .join('')}
    <i class="xv-tabs__ind" data-xv-ind aria-hidden="true"></i>
  </div>`;

const panel = (product: FixtureProduct, part: FixturePart, k: number) => `
  <div class="xv-panel accent-${part.accent}" id="xv-panel-${part.slug}" aria-labelledby="xv-tab-${part.slug}" data-xv-panel="${k}" data-xv-slug="${part.slug}" data-xv-accent="${part.accent}"${k === 0 ? ' data-xv-on' : ''}>
    <div class="xv-media xv-media--fit" style="--fit-w: 320px; --fit-h: 200px; --media-backdrop: var(--bg-sunken);" data-xv-media></div>
    <h4 class="xv-panel__title" data-xv-part-title>${product.name} <span class="accent-word">${part.label}</span></h4>
    <p class="xv-panel__summary" data-xv-summary>What ${part.title} does, in a sentence or two.</p>
    ${k === 0 ? '<p class="hud-label xv-panel__team" data-xv-team>Built as a team</p>' : ''}
    <p class="hud-label xv-panel__tech" data-xv-tech-label>Technologies</p>
    <ul class="xv-panel__chips" data-xv-chips><li><span class="chip">TypeScript</span></li><li><span class="chip">React</span></li></ul>
    <div class="xv-panel__actions" data-xv-actions>
      <button type="button" class="xv-details" data-project-open="${part.slug}" aria-haspopup="dialog"><span class="xv-details__text">View details</span></button>
      <a class="hud-label xv-link" href="https://example.com/${part.slug}" target="_blank" rel="noopener noreferrer">Demo</a>
    </div>
  </div>`;

/** A plate's content: a lazy cover, lazy phone screens (with their server aspect ratio), or nothing. */
function plateContent(plate: PlateSpec, slug: string): string {
  const img = (src: string, sizes: string, width: number, height: number) =>
    `<img data-xv-src="/${src}.webp" data-xv-srcset="/${src}-480.webp 480w, /${src}.webp 960w" sizes="${sizes}" width="${width}" height="${height}" alt="" decoding="async">`;
  if (plate.kind === 'cover') return `<div class="xv-plate__content">${img(`${slug}-cover`, 'min(470px, 34vw)', 960, 600)}</div>`;
  if (plate.kind === 'phones') {
    return `<div class="xv-plate__content"><div class="xv-plate__phones">${[0, 1]
      .map((n) => `<span class="xv-plate__phone" style="aspect-ratio: 1080 / 2340;">${img(`${slug}-screen-${n}`, '150px', 320, 693)}</span>`)
      .join('')}</div></div>`;
  }
  if (plate.kind === 'stack') return '<div class="xv-plate__content"><div class="stack-cover__grid" style="--cols: 3;"></div></div>';
  return '';
}

const scene = (product: FixtureProduct) => {
  const { plates } = product;
  const label = (plate: PlateSpec) => (plate.extra ? (EXTRA_LABELS[plate.kind] ?? plate.kind) : product.parts[plate.part].label);
  const accent = (plate: PlateSpec) => product.parts[plate.part].accent;
  return `
  <div class="xv-scene" data-xv-scene aria-hidden="true">
    <div class="xv-scene__axo" data-xv-axo>
      ${plates
        .map(
          (plate, j) => `
        <div class="xv-plate accent-${accent(plate)}" data-xv-plate="${j}" data-xv-part="${plate.part}">
          <div class="xv-plate__face xv-plate__face--${plate.kind}" data-xv-face>
            <div class="xv-plate__strip" data-xv-strip><span><b>PL.${pad2(j + 1)}</b> · ${label(plate)}</span><span>960×600</span></div>
            ${plateContent(plate, product.parts[plate.part].slug)}
            ${['tl', 'tr', 'br', 'bl'].map((corner) => `<i class="xv-plate__corner" data-xv-corner="${corner}"></i>`).join('')}
          </div>
          <i class="xv-plate__edge" data-xv-edge="front"></i><i class="xv-plate__edge" data-xv-edge="left"></i>
        </div>`,
        )
        .join('')}
    </div>
    <svg class="xv-scene__lines" data-xv-lines>
      <g>${Array.from({ length: Math.max(0, plates.length - 1) * 3 }, () => '<line data-xv-leader></line>').join('')}</g>
      <g>${plates.map((_, j) => `<line data-xv-call-line="${j}"></line><circle data-xv-call-dot="${j}" r="2.6"></circle>`).join('')}</g>
    </svg>
    <div class="xv-scene__callouts" data-xv-callouts>
      ${plates
        .map(
          (plate, j) =>
            `<div class="xv-callout accent-${accent(plate)}" data-xv-callout="${j}"><b class="xv-callout__tag" data-xv-call-tag>${pad2(j + 1)} — ${label(plate)}</b><span class="xv-callout__sub" data-xv-call-sub>React</span></div>`,
        )
        .join('')}
    </div>
  </div>`;
};

const productCard = (product: FixtureProduct, total: number) => `
  <li class="xv-product accent-${product.parts[0].accent}" data-xv-product="${product.index}" data-pin-step="${product.index}" data-xv-name="${product.name}">
    <div class="xv-info">
      <div class="xv-head">
        <p class="xv-index" data-xv-index>${pad2(product.index + 1)} / ${pad2(total)}</p>
        <p class="hud-label xv-meta" data-xv-meta-row><i class="xv-sq" aria-hidden="true"></i><span data-xv-meta>Personal — ${product.parts.length} parts</span></p>
        <h3 class="xv-name" style="--xv-name-em: 5.04;" data-xv-title>
          <span class="xv-name__line" data-xv-line><span class="xv-name__in" data-xv-line-in>${product.base}</span></span>
          <span class="xv-name__line" data-xv-line><span class="xv-name__in accent-word" data-xv-line-in>${product.accentWord}</span></span>
        </h3>
        ${tabs(product)}
      </div>
      <div class="xv-panels" data-xv-panels>
        ${product.parts.map((part, k) => panel(product, part, k)).join('')}
      </div>
    </div>
    ${scene(product)}
  </li>`;

const footer = (list: readonly FixtureProduct[]) => {
  const [first, second] = list;
  return `
  <footer class="hud-label xv-foot accent-${first.parts[0].accent}" data-xv-foot>
    <span class="xv-foot__cur" aria-hidden="true"><i class="xv-sq"></i><span class="xv-foot__name" data-xv-cur-name>${first.name}</span><span class="xv-foot__part" data-xv-cur-part>— ${first.parts[0].label}</span></span>
    <span class="xv-foot__hint" aria-hidden="true" data-xv-foot-hint>Tabs or plates switch part</span>
    <button type="button" class="xv-next" data-xv-next disabled aria-label="${second ? `Next: ${second.name}` : 'End of section'}"><span>Next</span><span class="xv-next__name" aria-hidden="true" data-xv-next-name>${second ? second.name : 'End of section'}</span><i class="xv-next__bar" data-xv-next-bar></i></button>
  </footer>`;
};

/**
 * The section's pin track (`[data-xv]`) with one product per entry of `partCounts` (that many
 * parts each). Product i is "Product <A + i>"; part k of product i has the slug `p<i>-<k>`, its
 * kind cycles web, mobile, backend, and the plates are `platesOf` of those parts.
 */
export function projectsMarkup(partCounts: readonly number[]): string {
  if (partCounts.length === 0) throw new RangeError('projectsMarkup needs at least one product');
  const list = products(partCounts);
  return `
<div class="xv" data-xv data-pin-track data-xv-angle="AXO {ax}° / {az}°" data-xv-next-label="Next: {name}" data-xv-end="End of section">
  <div class="xv__stage" data-pin-stage>
    ${hud()}
    <div class="xv__body">
      ${floor()}
      ${odometer(list.length)}
      ${rail(list)}
      <ol class="xv-products" aria-label="Projects" data-swipe-track>
        ${list.map((product) => productCard(product, list.length)).join('')}
      </ol>
    </div>
    ${footer(list)}
  </div>
</div>`;
}

/** The stubbed stage size: the floor's box. */
export const FLOOR = { width: 760, height: 620 } as const;
/** The stubbed tab boxes: tab k at x = pitch·k, y = 0. */
export const TAB_BOX = { pitch: 110, width: 100, height: 38 } as const;

const box = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

function define(el: Element, props: Record<string, number>): void {
  for (const [key, value] of Object.entries(props)) Object.defineProperty(el, key, { configurable: true, value });
}

/** happy-dom has no layout: the floor is 760×620 and tab k sits at x 110·k, y 0, 100×38. */
export function stubProjectsLayout(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-xv-floor]').forEach((floorEl) => {
    floorEl.getBoundingClientRect = () => box(0, 0, FLOOR.width, FLOOR.height);
    define(floorEl, { clientWidth: FLOOR.width, clientHeight: FLOOR.height, offsetWidth: FLOOR.width, offsetHeight: FLOOR.height });
  });
  root.querySelectorAll<HTMLElement>('[data-xv-tab]').forEach((tab) => {
    const left = TAB_BOX.pitch * Number(tab.dataset.xvTab);
    tab.getBoundingClientRect = () => box(left, 0, TAB_BOX.width, TAB_BOX.height);
    define(tab, { offsetLeft: left, offsetTop: 0, offsetWidth: TAB_BOX.width, offsetHeight: TAB_BOX.height });
  });
}

/** Completes every tween of `targets`. */
export function settle(targets: Element | readonly Element[]): void {
  gsap.getTweensOf(targets).forEach((tween) => tween.progress(1));
}

/**
 * Completes everything on the global timeline, then whatever completing it started (a `tl.call`
 * that creates a tween or a decode), until a pass finds nothing new (preflight F8).
 */
export function settleAll(): void {
  const done = new Set<gsap.core.Animation>();
  for (let pass = 0; pass < 10; pass++) {
    const fresh = gsap.globalTimeline.getChildren(true, true, true).filter((child) => !done.has(child));
    if (!fresh.length) return;
    fresh.forEach((child) => {
      done.add(child);
      child.progress(1);
    });
  }
}

/**
 * Every element under `root` (itself included): its tag, its attributes sorted by name (an empty
 * `style` dropped) and its own text nodes. Restoring an attribute moves it to the end of the list,
 * so compare markup through this rather than `innerHTML` (preflight F20).
 */
export function snapshot(root: Element): string[] {
  return [root, ...root.querySelectorAll('*')].map((el) => {
    const attrs = [...el.attributes]
      .filter((attr) => !(attr.name === 'style' && attr.value.trim() === ''))
      .map((attr) => `${attr.name}=${JSON.stringify(attr.value)}`)
      .sort();
    const text = [...el.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join('');
    return `${el.tagName.toLowerCase()} ${attrs.join(' ')} ${JSON.stringify(text)}`;
  });
}
