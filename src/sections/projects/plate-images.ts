/**
 * Plate images ship without `src` (`ExplodedPlate.astro`: `data-xv-src`, `data-xv-srcset`), so the
 * pinned scene fetches them per step: the current product, the next and any visited.
 */
const PLATE_IMAGES = 'img[data-xv-src]';

/** Gives `product`'s plate images their sources: `srcset` first, so the browser picks from it, then `src`. */
export function loadPlateImages(product: HTMLElement): void {
  for (const img of product.querySelectorAll<HTMLImageElement>(PLATE_IMAGES)) {
    if (img.hasAttribute('src')) continue;
    const { xvSrc, xvSrcset } = img.dataset;
    if (xvSrcset) img.setAttribute('srcset', xvSrcset);
    if (xvSrc) img.setAttribute('src', xvSrc);
  }
}

/** Takes the sources off every plate image under `root` again (the server markup). */
export function unloadPlateImages(root: HTMLElement): void {
  for (const img of root.querySelectorAll<HTMLImageElement>(PLATE_IMAGES)) {
    img.removeAttribute('src');
    img.removeAttribute('srcset');
  }
}
