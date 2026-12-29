/**
 * The player's own building: it shows at once, goes out at the pace the server takes, and is
 * taken back when the server says no.
 *
 * The server stays in charge. While an edit of a column (all levels of one tile) is unanswered,
 * news from the server about that column is kept here instead of drawn. After the last answer the
 * column is drawn the way the server has it, so a refused edit undoes itself.
 *
 * With undo switched on, the player's last steps are kept, too. The server numbers and keeps them
 * as well and decides what comes back; here they only say which one is next, and what to show at
 * once where that is certain.
 */
import type { BlockStyleProps } from "./blockStyle.js";
import { blockKey } from "./grid.js";

const LEVELS = [0, 1, 2] as const;
/**
 * The server takes 5 edits at once and then one per 200 ms (`RATE_PLACE_MS` in `rooms.ts`).
 * One less and a little slower, so that a line that jitters does not cost an extra round trip.
 */
const BURST = 4;
const GAP_MS = 215;
/** As many as the server keeps (`buildUndo.ts`). */
const UNDO_STEPS = 20;
/** Changes to the same block that follow this quickly are one step, such as the colours of a drag. */
const SAME_STEP_MS = 1000;

type Block = Readonly<BlockStyleProps>;
/** The blocks of one column, from the floor up. */
type Column = (Block | null)[];
export type ShownBlock = BlockStyleProps & { x: number; z: number; y: number };

export type OwnEdit = {
  /** The message for the server. */
  body: Record<string, unknown>;
  /** Tiles whose blocks it changes. The next edit of the same tile waits for the answer. */
  tiles: readonly { x: number; z: number }[];
  /** What to show at once. Left out where only the server can say what becomes of it. */
  shows?: { add: ShownBlock[]; remove: string[] };
  /** Takes the place of a waiting edit with the same key: only the last colour of a drag counts. */
  key?: string;
};

/** Something the player did that can be taken back. */
type Step = {
  /** Its number on the server, once that has answered. 0: done, but such a thing never comes back. */
  id?: number;
  /** Counts up in the order the player did things. */
  order: number;
  at: number;
  key?: string;
  /** Both ends of a move go back together or not at all. */
  move: boolean;
  /** None when only the server still knows which tiles these are. */
  columns: string[];
  /** The columns before and after it, as the server had them. */
  before?: Column[];
  after?: Column[];
};

type Pending = OwnEdit & {
  columns: string[];
  before: Column[];
  /** Which levels are taken in each column once this is done. */
  taken: string[];
  /** The step it is, or is a part of. */
  step?: Step;
  /** It takes this step back. */
  undoes?: Step;
};

export type OwnEditsWorld = {
  blockAt: (x: number, z: number, y: number) => Block | null;
  show: (add: ShownBlock[], remove: string[]) => void;
  /** False without a connection. */
  send: (body: Record<string, unknown>) => boolean;
  /** Whether somebody stands on this tile, as far as we can see. */
  occupied?: (x: number, z: number) => boolean;
  /** There may be something else to take back now, or nothing any more. */
  undoChanged?: () => void;
  /** What we just wanted to take back turned out to be one of the things that never come back. */
  undoNever?: () => void;
};

/** A block that is only a block. Only these change before the server has answered. */
export function isPlainBlock(b: Block): boolean {
  return !(
    b.locked || b.claimable || b.teleporter || b.gate || b.unlockPad || b.signboardId || b.saleDisplayId || b.die
  );
}

function sameBlock(a: Block | null, b: Block | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const [m, n] = [a, b] as unknown as Record<string, unknown>[];
  return [...new Set([...Object.keys(m!), ...Object.keys(n!)])].every(
    (k) =>
      k === "x" || k === "z" || k === "y" ||
      JSON.stringify(m![k] || 0) === JSON.stringify(n![k] || 0)
  );
}

const takenLevels = (c: Column): string => c.map((b) => (b ? "1" : "0")).join("");
const isSolid = (b: Block | null | undefined): boolean => Boolean(b && !b.passable);
const tileOf = (column: string): { x: number; z: number } => {
  const [x, z] = column.split(",").map(Number);
  return { x: x!, z: z! };
};

export class OwnEdits {
  private seq = 0;
  private credit = BURST;
  private creditAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private waiting: Pending[] = [];
  private readonly sent = new Map<number, Pending>();
  /** Columns with an unanswered edit, as the server has them. */
  private readonly truth = new Map<string, Column>();
  /** Undo is switched on for this player in this room. */
  undoOn = false;
  private order = 0;
  /** What can be taken back, the last step at the end. */
  private steps: Step[] = [];

  constructor(private readonly world: OwnEditsWorld) {}

  do(edit: OwnEdit): void {
    this.add(edit);
    if (this.undoOn) this.world.undoChanged?.();
  }

  private add(edit: OwnEdit, undoes?: Step): void {
    const columns = [...new Set(edit.tiles.map((t) => `${t.x},${t.z}`))];
    const before = columns.map((c) => this.shown(c));
    columns.forEach((c, i) => {
      if (!this.truth.has(c)) this.truth.set(c, [...before[i]!]);
    });
    if (edit.shows) this.world.show(edit.shows.add, edit.shows.remove);
    const taken = columns.map((c) => takenLevels(this.shown(c)));
    const next: Pending = { ...edit, columns, before, taken, undoes };
    let last = this.waiting.length - 1;
    while (last >= 0 && !this.waiting[last]!.columns.some((c) => columns.includes(c))) last--;
    const old = this.waiting[last];
    // With undo, only the last step takes more in: what came between has to stay between.
    if (old && edit.key && old.key === edit.key && (!this.undoOn || old.step === this.steps.at(-1))) {
      this.waiting[last] = { ...next, before: old.before, step: old.step };
      if (old.step) old.step.at = performance.now();
      if (old.body.sameStep) this.waiting[last]!.body = { ...edit.body, sameStep: true };
    } else {
      if (this.undoOn && !undoes) this.noteStep(next);
      this.waiting.push(next);
    }
    this.run();
  }

  /** A new step, or more of the last one. */
  private noteStep(edit: Pending): void {
    const at = performance.now();
    const last = this.steps.at(-1);
    if (last && edit.key && last.key === edit.key && at - last.at < SAME_STEP_MS) {
      last.at = at;
      edit.step = last;
      edit.body = { ...edit.body, sameStep: true };
      return;
    }
    const { columns, key, body } = edit;
    edit.step = { order: ++this.order, at, key, columns, move: body.type === "moveObstacle" };
    this.steps.push(edit.step);
    if (this.steps.length > UNDO_STEPS) this.steps.shift();
  }

  /** Whether the button has something to take back. */
  get canUndo(): boolean {
    return this.steps.some((s) => s.id !== 0);
  }

  /** Takes back the last step. `never`: the last thing done was one that stays. */
  undo(): "asked" | "never" | "nothing" {
    const step = this.steps.pop();
    if (!step) return "nothing";
    if (step.id !== 0) this.takeBack(step);
    this.world.undoChanged?.();
    return step.id === 0 ? "never" : "asked";
  }

  private takeBack(step: Step): void {
    const unsent = this.waiting.filter((e) => e.step === step);
    if (unsent.length > 0) {
      this.waiting = this.waiting.filter((e) => e.step !== step);
      this.draw(step.columns, unsent[0]!.before);
    }
    if (step.id === undefined && ![...this.sent.values()].some((e) => e.step === step)) {
      // The server never heard of it.
      this.release(new Set(step.columns));
      return;
    }
    this.add({ body: { type: "undoBuild" }, tiles: step.columns.map(tileOf), shows: this.pictureBefore(step) }, step);
  }

  /** What to show for a step taken back, before the server has said so. Only what is certain. */
  private pictureBefore(step: Step): OwnEdit["shows"] {
    const open = [...this.sent.values()].reverse().find((e) => e.step === step);
    if (!step.before || (open && !open.shows)) return undefined;
    const add: ShownBlock[] = [];
    const remove: string[] = [];
    for (const [i, c] of step.columns.entries()) {
      const { x, z } = tileOf(c);
      const shown = this.shown(c);
      const then = step.before[i]!;
      const levels = LEVELS.filter((y) => !sameBlock(then[y]!, shown[y]!));
      const sure =
        (open !== undefined || LEVELS.every((y) => sameBlock(shown[y]!, step.after?.[i]?.[y] ?? null))) &&
        levels.every((y) => [then[y], shown[y]].every((b) => !b || isPlainBlock(b)));
      if (!sure) {
        if (step.move) return undefined;
        continue;
      }
      // Nothing of the step comes back while somebody is in the way.
      if (levels.some((y) => isSolid(then[y]) && !isSolid(shown[y])) && this.world.occupied?.(x, z)) return undefined;
      for (const y of levels) {
        const b = then[y];
        if (b) add.push({ ...b, x, z, y });
        else remove.push(blockKey(x, z, y));
      }
    }
    return { add, remove };
  }

  /** The server could not take this step back right now. It can be tried again. */
  undoKept(id: number): void {
    const step = [...this.sent.values()].find((e) => e.undoes?.id === id)?.undoes;
    if (!step) return;
    this.steps = [...this.steps, step].sort((a, b) => a.order - b.order);
    this.world.undoChanged?.();
  }

  /**
   * The steps the server still has of ours in this room, oldest first. Left out while undo is
   * switched off. Steps we have not heard of are those whose answer got lost.
   */
  private knowSteps(ids: readonly number[] | undefined, known: readonly Step[]): void {
    this.undoOn = ids !== undefined;
    const have = known.filter((s) => s.id && ids?.includes(s.id)).sort((a, b) => a.order - b.order);
    const lost = (ids ?? []).filter((id) => !have.some((s) => s.id === id));
    this.steps = [
      ...have,
      ...lost.map((id) => ({ id, order: ++this.order, at: -SAME_STEP_MS, move: false, columns: [] })),
    ];
    this.world.undoChanged?.();
  }

  /** News from the server. Returns what to draw now; the rest waits for the answer to our edits. */
  take<T extends BlockStyleProps & { x: number; z: number; y?: number }>(
    add: readonly T[],
    remove: readonly string[]
  ): { add: readonly T[]; remove: readonly string[] } {
    if (this.truth.size === 0) return { add, remove };
    const keep = (x: number, z: number, y: number, block: Block | null): boolean => {
      const column = this.truth.get(`${x},${z}`);
      if (column) column[y] = block;
      return column !== undefined;
    };
    const openRemove = remove.filter((k) => {
      const [x, z, y = 0] = k.split(",").map(Number);
      return !keep(x!, z!, y, null);
    });
    return { add: add.filter((t) => !keep(t.x, t.z, t.y ?? 0, t)), remove: openRemove };
  }

  /**
   * The server is done with an edit: what it changed has already come in. `undoStep` is the number
   * to take it back with; 0 = that never comes back, null = nothing changed, left out = not done.
   */
  answered(seq: number, tooSoon = false, undoStep?: number | null): void {
    const edit = this.sent.get(seq);
    if (!edit) return;
    this.sent.delete(seq);
    if (tooSoon) {
      // Several came in at once after a hold-up on the line.
      this.waiting.unshift(edit);
      this.credit = 0;
      this.creditAt = performance.now();
    } else {
      if (edit.step) this.settleStep(edit.step, undoStep);
      this.settle(edit);
    }
    this.run();
    if (this.undoOn) this.world.undoChanged?.();
  }

  private settleStep(step: Step, id: number | null | undefined): void {
    if (id !== undefined && id !== null) step.id = id;
    if (step.id === undefined || id === null) this.steps = this.steps.filter((s) => s !== step);
    else if (id !== undefined) step.after = step.columns.map((c) => [...this.truth.get(c)!]);
    if (step.id && id !== null) return;
    // Nothing to take back after all.
    const open = this.waiting.length;
    this.waiting = this.waiting.filter((e) => e.undoes !== step);
    if (step.id === 0 && this.waiting.length < open) this.world.undoNever?.();
  }

  /** In a room, for the first time or again. `undoSteps` as in {@link knowSteps}. */
  enter(undoSteps?: readonly number[]): void {
    this.clear();
    this.knowSteps(undoSteps, []);
  }

  /** Back after a lost connection: does again what the server has not got. */
  again(undoSteps?: readonly number[]): void {
    const edits = [...this.sent.values(), ...this.waiting];
    const undone = edits.flatMap((e) => e.undoes ?? []);
    const known = [...this.steps, ...undone];
    this.clear();
    this.knowSteps(undoSteps, known);
    for (const { body, tiles, shows, key, undoes, step, columns, before } of edits) {
      if (undoes) {
        if (!this.steps.includes(undoes)) continue;
        this.steps = this.steps.filter((s) => s !== undoes);
        this.takeBack(undoes);
        this.world.undoChanged?.();
        continue;
      }
      if (step && undone.includes(step)) continue;
      const untouched = columns.every((c, i) => {
        const now = this.shown(c);
        return LEVELS.every((y) => sameBlock(before[i]![y]!, now[y]!));
      });
      if (untouched) this.do({ body: { ...body, sameStep: undefined }, tiles, shows, key });
    }
  }

  clear(): void {
    this.waiting = [];
    this.sent.clear();
    this.truth.clear();
    this.steps = this.steps.filter((s) => s.id !== undefined);
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.undoOn) this.world.undoChanged?.();
  }

  private shown(column: string): Column {
    const { x, z } = tileOf(column);
    return LEVELS.map((y) => this.world.blockAt(x, z, y));
  }

  /** Makes the picture of these columns what they are in `like`. */
  private draw(columns: readonly string[], like: readonly Column[]): void {
    const add: ShownBlock[] = [];
    const remove: string[] = [];
    columns.forEach((c, i) => {
      const { x, z } = tileOf(c);
      const shown = this.shown(c);
      for (const y of LEVELS) {
        const block = like[i]![y]!;
        if (sameBlock(block, shown[y]!)) continue;
        if (block) add.push({ ...block, x, z, y });
        else remove.push(blockKey(x, z, y));
      }
    });
    if (add.length > 0 || remove.length > 0) this.world.show(add, remove);
  }

  /** Those of the columns without an open edit are drawn the way the server has them. */
  private release(columns: ReadonlySet<string>): void {
    const done = new Set(columns);
    for (const open of [...this.sent.values(), ...this.waiting]) {
      for (const c of open.columns) done.delete(c);
    }
    const truth = [...done].map((c) => this.truth.get(c)!);
    for (const c of done) this.truth.delete(c);
    this.draw([...done], truth);
  }

  private settle(edit: Pending): void {
    const done = new Set(edit.columns);
    // Not what we showed (refused, or somebody was quicker): edits on top of it would now
    // change the wrong block, so they go too.
    const wrong = new Set(
      edit.shows
        ? edit.columns.filter((c, i) => takenLevels(this.truth.get(c)!) !== edit.taken[i])
        : []
    );
    const steps = new Set<Step | undefined>();
    this.waiting = this.waiting.filter((later) => {
      // What to take back goes by its number, whatever the picture was.
      if (later.undoes || !later.columns.some((c) => wrong.has(c))) return true;
      if (later.step?.id === undefined) steps.add(later.step);
      for (const c of later.columns) {
        wrong.add(c);
        done.add(c);
      }
      return false;
    });
    this.steps = this.steps.filter((step) => !steps.has(step));
    this.release(done);
  }

  private run(): void {
    if (this.timer !== null) return;
    const now = performance.now();
    this.credit = Math.min(BURST, this.credit + (now - this.creditAt) / GAP_MS);
    this.creditAt = now;
    const held = new Set([...this.sent.values()].flatMap((e) => e.columns));
    for (const edit of [...this.waiting]) {
      // Taking back a step on tiles only the server knows waits for everything before it.
      const hold = edit.columns.length > 0 ? edit.columns.some((c) => held.has(c)) : held.size > 0;
      for (const c of edit.columns) held.add(c);
      if (hold) continue;
      if (this.credit < 1) {
        this.timer = setTimeout(() => {
          this.timer = null;
          this.run();
        }, (1 - this.credit) * GAP_MS + 1);
        return;
      }
      if (edit.undoes) edit.body = { type: "undoBuild", step: edit.undoes.id };
      if (!this.world.send({ ...edit.body, editSeq: this.seq + 1 })) return;
      if (edit.step) edit.step.before ??= edit.columns.map((c) => [...this.truth.get(c)!]);
      this.seq += 1;
      this.credit -= 1;
      this.waiting.splice(this.waiting.indexOf(edit), 1);
      this.sent.set(this.seq, edit);
    }
  }
}
