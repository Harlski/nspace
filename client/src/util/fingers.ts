export type Point = { x: number; y: number };

/** A finger that was quiet for this long when another one lands does not count any more, until it moves. */
const QUIET_MS = 700;

/**
 * The fingers on something that two of them zoom.
 *
 * Some phones, and some apps that show the game inside them, do not always say that a finger was lifted. Such a
 * finger would stay down for good: every single finger after it counts as the second one, zooms, and cannot walk.
 * So each finger that lands is also a look at which of the others can still be there.
 */
export class Fingers {
  private readonly all = new Map<number, Point & { heard: number }>();

  get size(): number {
    return this.all.size;
  }

  has(id: number): boolean {
    return this.all.has(id);
  }

  /** Fingers that are gone, or may be, now that this one lands. One of them that only rests comes back with its next {@link move}. */
  lostAt(e: PointerEvent): number[] {
    // The first finger is the only one.
    return [...this.all].filter(([id, f]) => id !== e.pointerId && (e.isPrimary || e.timeStamp - f.heard > QUIET_MS)).map(([id]) => id);
  }

  down(e: PointerEvent, at: Point): void {
    for (const id of this.lostAt(e)) this.all.delete(id);
    this.all.set(e.pointerId, { ...at, heard: e.timeStamp });
  }

  /** Where the finger was before. Null for one that was not counted; it is from now on, if it really presses. */
  move(e: PointerEvent, at: Point): Point | null {
    const was = this.all.get(e.pointerId) ?? null;
    if (was || (e.pointerType === "touch" && e.buttons !== 0)) this.all.set(e.pointerId, { ...at, heard: e.timeStamp });
    return was;
  }

  /** False for one that was not counted. */
  lift(id: number): boolean {
    return this.all.delete(id);
  }

  clear(): void {
    this.all.clear();
  }

  ids(): number[] {
    return [...this.all.keys()];
  }

  /** Any finger but this one. */
  other(id: number): Point | undefined {
    return [...this.all].find(([i]) => i !== id)?.[1];
  }

  /** The first two, always in the same order. */
  pair(): [Point, Point] | null {
    const [a, b] = [...this.all].sort((u, v) => u[0] - v[0]);
    return a && b ? [a[1], b[1]] : null;
  }
}
