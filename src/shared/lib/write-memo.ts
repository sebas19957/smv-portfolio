/**
 * The last value written per element and key: a per-frame writer asks `changed` before each write
 * and touches the DOM only when the value differs.
 */
export interface WriteMemo {
  /** Records `value` for `el` under `key`; `true` when it differs from the last one recorded (write it then). */
  changed(el: Element, key: string, value: string): boolean;
  /** Forgets every value recorded (once the writes are undone, the next ones must happen). */
  reset(): void;
}

export function createWriteMemo(): WriteMemo {
  let written = new WeakMap<Element, Map<string, string>>();
  return {
    changed(el, key, value) {
      let memo = written.get(el);
      if (!memo) written.set(el, (memo = new Map()));
      if (memo.get(key) === value) return false;
      memo.set(key, value);
      return true;
    },
    reset() {
      written = new WeakMap();
    },
  };
}
