/**
 * Drops `el`'s style attribute. Chrome syncs the attribute from CSSOM edits lazily: unless it is read
 * first, a removal after such an edit does not stick and an empty `style=""` comes back.
 */
function dropStyleAttribute(el: HTMLElement): void {
  // Not a redundant guard: reading the attribute is what makes Chrome sync it from the CSSOM, so the
  // removal sticks. Without the read, `style=""` comes back after a `style.removeProperty`.
  if (el.hasAttribute('style')) el.removeAttribute('style');
}

/**
 * Removes inline properties from `el`, then the empty `style=""` browsers keep once the last one is
 * gone, so a disposed controller leaves the element's markup as the server rendered it.
 */
export function removeInline(el: HTMLElement, ...props: string[]): void {
  for (const prop of props) el.style.removeProperty(prop);
  if (!el.style.length) dropStyleAttribute(el);
}

/**
 * Records the elements' `style` attributes as they are now (the server markup); the returned function
 * writes them back verbatim and removes the ones that were absent. Clearing the properties a
 * controller wrote is not enough for a byte-identical mode switch: after any CSSOM edit browsers
 * re-serialize what is left (`left: 0.000%` comes back as `left: 0%`).
 */
export function keepStyleAttributes(elements: Iterable<HTMLElement>): () => void {
  const kept = [...elements].map((el) => [el, el.getAttribute('style')] as const);
  return () => {
    for (const [el, value] of kept) {
      if (value === null) dropStyleAttribute(el);
      else el.setAttribute('style', value);
    }
  };
}
