/**
 * happy-dom keeps the callback of a MutationObserver only in a WeakRef, so it is gone after the next
 * garbage collection, and windows no longer notice that they opened. Browsers keep it as long as the
 * element is there. Tests are short, so here nothing has to be weak.
 */
globalThis.WeakRef = class<T extends WeakKey> {
  readonly [Symbol.toStringTag] = "WeakRef";
  constructor(private readonly held: T) {}
  deref(): T {
    return this.held;
  }
} as unknown as WeakRefConstructor;
