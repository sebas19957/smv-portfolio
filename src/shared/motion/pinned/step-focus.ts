/** Index of the nearest `[data-pin-step]` holding `target` inside `root`, or -1 when there is none. */
export function stepOfTarget(target: EventTarget | null, root: Element): number {
  if (!(target instanceof Element)) return -1;
  const host = target.closest('[data-pin-step]');
  if (!host || !root.contains(host)) return -1;
  const step = Number.parseInt(host.getAttribute('data-pin-step') ?? '', 10);
  return step >= 0 ? step : -1;
}
