// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { loadPlateImages, unloadPlateImages } from './plate-images';
import { projectsMarkup } from './projects.fixture';

describe('plate images', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it("loads one product's plate images and unloads them all", () => {
    document.body.innerHTML = projectsMarkup([2, 1, 3]); // parts per product
    const root = document.querySelector<HTMLElement>('[data-xv]')!;
    const images = (i: number) => [...root.querySelectorAll<HTMLImageElement>(`[data-xv-product="${i}"] img[data-xv-src]`)];

    loadPlateImages(root.querySelector<HTMLElement>('[data-xv-product="1"]')!);
    expect(images(1).length).toBeGreaterThan(0);
    for (const img of images(1)) {
      expect(img.getAttribute('src')).toBe(img.dataset.xvSrc);
      expect(img.getAttribute('srcset')).toBe(img.dataset.xvSrcset);
    }
    for (const img of [...images(0), ...images(2)]) expect(img.hasAttribute('src')).toBe(false);

    unloadPlateImages(root);
    for (const img of root.querySelectorAll('img')) {
      expect(img.hasAttribute('src')).toBe(false);
      expect(img.hasAttribute('srcset')).toBe(false);
    }
  });
});
