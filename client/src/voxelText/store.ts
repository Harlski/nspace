/**
 * The room's voxel texts as this player sees them: what the server says, with this
 * player's own unconfirmed changes on top. Edits show at once, go out in small batches,
 * and fall back to the server's version when it refuses one.
 */
import type { VoxelTextCommand } from "../net/ws.js";
import type { VoxelTextLayer } from "./layer.js";
import {
  VOXEL_TEXT_FIELD_KEYS,
  type VoxelTextErrorCode,
  type VoxelTextFields,
  type VoxelTextSpec,
} from "./spec.js";

const SEND_EVERY_MS = 160;
/** Typing waits for a pause, so half-typed words are neither shown to others nor filtered. */
const TYPING_PAUSE_MS = 500;
const UNDO_LIMIT = 40;
/** Changes to the same text closer together than this undo as one step. */
const UNDO_MERGE_MS = 900;

type Patch = Partial<VoxelTextFields>;

type Item = {
  /** Last version confirmed by the server; null while the first one is on its way. */
  base: VoxelTextSpec | null;
  shown: VoxelTextSpec;
  sent: Map<number, Patch>;
  pending: Patch;
  timer: ReturnType<typeof setTimeout> | null;
  removing: boolean;
};

type UndoStep =
  | { kind: "edit"; id: string; before: Patch; at: number }
  | { kind: "place"; id: string }
  | { kind: "remove"; fields: VoxelTextFields };

export type VoxelTextStoreEvents = {
  onChange: () => void;
  /** A command was refused. `restored` holds the fields of a text that could not be placed. */
  onError: (code: VoxelTextErrorCode | "offline", id: string, restored?: VoxelTextFields) => void;
  /** A freshly placed text got its real id. */
  onRenamed: (from: string, to: string) => void;
  onRemoved: (id: string) => void;
};

export function fieldsOf(spec: VoxelTextFields): VoxelTextFields {
  const out: Record<string, unknown> = {};
  for (const k of VOXEL_TEXT_FIELD_KEYS) out[k] = spec[k];
  return out as VoxelTextFields;
}

/** The same player put the same words in the same spot: placed, only the answer got lost. */
function sameText(a: VoxelTextSpec, b: VoxelTextSpec): boolean {
  return (
    a.ownerAddress === b.ownerAddress &&
    a.text === b.text &&
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.05
  );
}

export class VoxelTextStore {
  private readonly items = new Map<string, Item>();
  /** Ref of a command on its way → the text it is about. */
  private readonly refs = new Map<number, string>();
  private readonly undoSteps: UndoStep[] = [];
  private nextRef = 1;

  constructor(
    private readonly layer: Pick<VoxelTextLayer, "set" | "remove" | "setAll">,
    private readonly send: (cmd: VoxelTextCommand) => boolean,
    private readonly events: VoxelTextStoreEvents
  ) {}

  /** Entering a room: everything known so far is dropped. */
  reset(specs: readonly VoxelTextSpec[]): void {
    for (const it of this.items.values()) if (it.timer) clearTimeout(it.timer);
    this.items.clear();
    this.refs.clear();
    this.undoSteps.length = 0;
    for (const s of specs) this.items.set(s.id, newItem(s, s));
    this.layer.setAll(specs);
    this.events.onChange();
  }

  /**
   * Back in the same room after a lost connection. What was sent and never answered is not lost:
   * changes go out again, and the words of a text that never got there go back to the player.
   */
  comeBack(specs: readonly VoxelTextSpec[]): void {
    const changed: [string, Patch][] = [];
    const unplaced: [string, VoxelTextSpec][] = [];
    for (const [id, it] of this.items) {
      if (it.removing) continue;
      const patch: Patch = Object.assign({}, ...it.sent.values(), it.pending);
      if (it.base && Object.keys(patch).length > 0) changed.push([id, patch]);
      else if (!it.base && !specs.some((s) => sameText(s, it.shown))) unplaced.push([id, it.shown]);
    }
    this.reset(specs);
    for (const [id, patch] of changed) this.edit(id, patch, { undoable: false });
    for (const [id, shown] of unplaced) this.events.onError("offline", id, fieldsOf(shown));
  }

  get(id: string): VoxelTextSpec | null {
    const it = this.items.get(id);
    return it && !it.removing ? it.shown : null;
  }

  list(): VoxelTextSpec[] {
    return [...this.items.values()].filter((it) => !it.removing).map((it) => it.shown);
  }

  get canUndo(): boolean {
    return this.undoSteps.length > 0;
  }

  /** Shows the text at once under a temporary id, returned here. Null when offline. */
  place(
    fields: VoxelTextFields,
    author: { roomId: string; address: string; name: string },
    opts?: { undoable?: boolean }
  ): string | null {
    const ref = this.nextRef++;
    if (!this.send({ type: "placeVoxelText", ref, fields })) {
      this.events.onError("offline", "", fields);
      return null;
    }
    const id = `local-${ref}`;
    const now = Date.now();
    const shown: VoxelTextSpec = {
      ...fields,
      id,
      roomId: author.roomId,
      ownerAddress: author.address,
      ownerName: author.name,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(id, newItem(null, shown));
    this.refs.set(ref, id);
    this.layer.set(shown);
    if (opts?.undoable !== false) this.pushUndo({ kind: "place", id });
    this.events.onChange();
    return id;
  }

  edit(id: string, patch: Patch, opts?: { undoable?: boolean }): void {
    const it = this.items.get(id);
    if (!it || it.removing) return;
    if (opts?.undoable !== false) this.rememberEdit(id, it.shown, patch);
    Object.assign(it.pending, patch);
    this.show(id, it);
    if (it.base) {
      const typing = it.pending.text !== undefined;
      if (typing && it.timer) {
        clearTimeout(it.timer);
        it.timer = null;
      }
      it.timer ??= setTimeout(() => this.flush(id), typing ? TYPING_PAUSE_MS : SEND_EVERY_MS);
    }
    this.events.onChange();
  }

  /** Sends waiting changes now (end of a drag, leaving the editor). */
  flush(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    if (it.timer) clearTimeout(it.timer);
    it.timer = null;
    if (!it.base || it.removing || Object.keys(it.pending).length === 0) return;
    const ref = this.nextRef++;
    const patch = it.pending;
    it.pending = {};
    if (!this.send({ type: "updateVoxelText", ref, id, fields: patch })) {
      this.show(id, it);
      this.events.onError("offline", id);
      this.events.onChange();
      return;
    }
    it.sent.set(ref, patch);
    this.refs.set(ref, id);
  }

  flushAll(): void {
    for (const id of [...this.items.keys()]) this.flush(id);
  }

  remove(id: string, opts?: { undoable?: boolean }): void {
    const it = this.items.get(id);
    if (!it || it.removing) return;
    // Still being placed: remove it once the server has given it an id.
    if (it.base && !this.sendRemove(id)) {
      this.events.onError("offline", id);
      return;
    }
    if (it.timer) clearTimeout(it.timer);
    it.timer = null;
    it.removing = true;
    // Bringing it back makes a new text, so older steps about this one no longer apply.
    this.dropUndoFor(id);
    if (opts?.undoable !== false) this.pushUndo({ kind: "remove", fields: fieldsOf(it.shown) });
    this.layer.remove(id);
    this.events.onRemoved(id);
    this.events.onChange();
  }

  /** Reverts the last own change. Returns the text it touched, or null if it is gone. */
  undo(author: { roomId: string; address: string; name: string }): string | null {
    const step = this.undoSteps.pop();
    if (!step) return null;
    if (step.kind === "remove") return this.place(step.fields, author, { undoable: false });
    if (!this.get(step.id)) return null;
    if (step.kind === "place") {
      this.remove(step.id, { undoable: false });
      return null;
    }
    this.edit(step.id, step.before, { undoable: false });
    this.flush(step.id);
    return step.id;
  }

  applyDelta(upsert: readonly VoxelTextSpec[], remove: readonly string[]): void {
    for (const spec of upsert) {
      const it = this.items.get(spec.id);
      if (it) {
        it.base = spec;
        if (!it.removing) this.show(spec.id, it);
      } else {
        this.items.set(spec.id, newItem(spec, spec));
        this.layer.set(spec);
      }
    }
    for (const id of remove) this.drop(id);
    this.events.onChange();
  }

  applyResult(ref: number, result: { spec?: VoxelTextSpec; code?: VoxelTextErrorCode }): void {
    const id = this.refs.get(ref);
    if (id === undefined) return;
    this.refs.delete(ref);
    const it = this.items.get(id);
    if (!it) return;
    if (!it.base) this.finishPlace(id, it, result);
    else if (it.sent.has(ref)) this.finishEdit(id, it, ref, result);
    else this.finishRemove(id, it, result.code);
    this.events.onChange();
  }

  private finishPlace(
    id: string,
    it: Item,
    result: { spec?: VoxelTextSpec; code?: VoxelTextErrorCode }
  ): void {
    this.items.delete(id);
    this.layer.remove(id);
    if (!result.spec) {
      this.dropUndoFor(id);
      if (it.removing) return;
      this.events.onRemoved(id);
      this.events.onError(result.code ?? "invalid", id, fieldsOf(it.shown));
      return;
    }
    const real = result.spec.id;
    it.base = result.spec;
    this.items.set(real, it);
    for (const s of this.undoSteps) if (s.kind !== "remove" && s.id === id) s.id = real;
    if (it.removing) {
      this.sendRemove(real);
      return;
    }
    this.show(real, it);
    this.events.onRenamed(id, real);
    this.flush(real);
  }

  private finishEdit(
    id: string,
    it: Item,
    ref: number,
    result: { spec?: VoxelTextSpec; code?: VoxelTextErrorCode }
  ): void {
    it.sent.delete(ref);
    if (result.spec) it.base = result.spec;
    if (it.removing) return;
    if (result.code === "not_found") {
      this.drop(id);
    } else {
      this.show(id, it);
    }
    if (result.code) this.events.onError(result.code, id);
  }

  private finishRemove(id: string, it: Item, code: VoxelTextErrorCode | undefined): void {
    if (!code || code === "not_found") {
      this.items.delete(id);
      return;
    }
    it.removing = false;
    this.show(id, it);
    this.events.onError(code, id);
  }

  private sendRemove(id: string): boolean {
    const ref = this.nextRef++;
    if (!this.send({ type: "removeVoxelText", ref, id })) return false;
    this.refs.set(ref, id);
    return true;
  }

  private show(id: string, it: Item): void {
    const from = it.base ?? it.shown;
    it.shown = Object.assign({}, from, ...it.sent.values(), it.pending, { id }) as VoxelTextSpec;
    this.layer.set(it.shown);
  }

  private drop(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    if (it.timer) clearTimeout(it.timer);
    this.items.delete(id);
    if (it.removing) return;
    this.layer.remove(id);
    this.dropUndoFor(id);
    this.events.onRemoved(id);
  }

  private dropUndoFor(id: string): void {
    for (let i = this.undoSteps.length - 1; i >= 0; i--) {
      const s = this.undoSteps[i]!;
      if (s.kind !== "remove" && s.id === id) this.undoSteps.splice(i, 1);
    }
  }

  private rememberEdit(id: string, shown: VoxelTextSpec, patch: Patch): void {
    const now = Date.now();
    const keys = Object.keys(patch) as (keyof VoxelTextFields)[];
    const before = Object.fromEntries(keys.map((k) => [k, shown[k]])) as Patch;
    const last = this.undoSteps[this.undoSteps.length - 1];
    if (
      last?.kind === "edit" &&
      last.id === id &&
      now - last.at < UNDO_MERGE_MS &&
      keys.every((k) => k in last.before)
    ) {
      last.at = now;
      return;
    }
    this.pushUndo({ kind: "edit", id, before, at: now });
  }

  private pushUndo(step: UndoStep): void {
    this.undoSteps.push(step);
    if (this.undoSteps.length > UNDO_LIMIT) this.undoSteps.shift();
  }
}

function newItem(base: VoxelTextSpec | null, shown: VoxelTextSpec): Item {
  return { base, shown, sent: new Map(), pending: {}, timer: null, removing: false };
}
