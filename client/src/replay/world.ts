import type { Game } from "../game/Game.js";
import { blockKey, tileKey } from "../game/grid.js";
import type { Change, GoldBlock, RoomLayout } from "./api.js";
import { lastAt } from "./timeline.js";

/** A room and how it changed. */
export type World = { roomId: string; layout: RoomLayout; changes: readonly Change[] };

type Block = NonNullable<RoomLayout["obstacles"]>[number];
type Floor = { x: number; z: number; colorRgb: number };
type Text = NonNullable<RoomLayout["voxelTexts"]>[number];

/** Everything that can change, by key, so any two moments can be compared. */
type State = {
  blocks: Map<string, Block>;
  floor: Map<string, Floor>;
  paint: Map<string, Floor>;
  holes: Map<string, Floor>;
  texts: Map<string, Text>;
  signboards: RoomLayout["signboards"];
  billboards: RoomLayout["billboards"];
  markers: RoomLayout["attentionMarkers"];
  hue: Parameters<Game["setRoomSceneBackground"]>[0];
};

const MAPS = ["blocks", "floor", "paint", "holes", "texts"] as const;
const WHOLES = ["signboards", "billboards", "markers", "hue"] as const;
type Touched = Record<(typeof MAPS)[number], Set<string>> & { wholes: Set<(typeof WHOLES)[number]> };

/** What is needed of the game, so tests can stand in for it. */
export type WorldTarget = Pick<
  Game,
  | "applyRoomLayoutSnapshot"
  | "applyObstaclesDelta"
  | "applyExtraFloorDelta"
  | "applyBaseFloorColorDelta"
  | "applyRemovedBaseFloorDelta"
  | "setSignboards"
  | "setBillboards"
  | "setAttentionMarkers"
  | "setVoxelTextsForRoom"
  | "setRoomSceneBackground"
>;

const keyOf = (b: { x: number; z: number; y?: number }): string => blockKey(b.x, b.z, Math.floor(b.y ?? 0));

/** Keys come as `x,z` or `x,z,y`. */
function blockKeyFrom(key: string): string {
  const [x, z, y] = key.split(",").map(Number);
  return blockKey(x!, z!, y || 0);
}

function byKey<T extends { x: number; z: number }>(list: readonly T[] | undefined): Map<string, T> {
  return new Map((list ?? []).map((f) => [tileKey(f.x, f.z), f]));
}

function stateOf(layout: RoomLayout): State {
  return {
    blocks: new Map((layout.obstacles ?? []).map((b) => [keyOf(b), b])),
    floor: byKey(layout.extraFloorTiles),
    paint: byKey(layout.baseFloorColorTiles),
    holes: byKey(layout.removedBaseFloorTiles),
    texts: new Map((layout.voxelTexts ?? []).map((t) => [t.id, t])),
    signboards: layout.signboards ?? [],
    billboards: layout.billboards ?? [],
    markers: layout.attentionMarkers ?? [],
    hue: { hueDeg: layout.roomBackgroundHueDeg ?? null, neutral: (layout.roomBackgroundNeutral ?? null) as State["hue"]["neutral"] },
  };
}

function untouched(): Touched {
  return { blocks: new Set(), floor: new Set(), paint: new Set(), holes: new Set(), texts: new Set(), wholes: new Set() };
}

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

function difference(a: State, b: State, into: Touched): void {
  for (const name of MAPS) {
    const [was, is] = [a[name] as Map<string, unknown>, b[name] as Map<string, unknown>];
    for (const [k, v] of is) if (!same(was.get(k), v)) into[name].add(k);
    for (const k of was.keys()) if (!is.has(k)) into[name].add(k);
  }
  for (const name of WHOLES) if (!same(a[name], b[name])) into.wholes.add(name);
}

/** `state` after `m`. The same object, except when the whole room is said again. */
function apply(state: State, m: Change[1], touched: Touched): State {
  const put = <T>(name: (typeof MAPS)[number], key: string, value: T | undefined): void => {
    const map = state[name] as Map<string, unknown>;
    if (value === undefined) map.delete(key);
    else map.set(key, value);
    touched[name].add(key);
  };
  const delta = (name: "floor" | "paint"): void => {
    for (const k of (m.remove ?? []) as string[]) put(name, k, undefined);
    for (const f of (m.add ?? []) as Floor[]) put(name, tileKey(f.x, f.z), f);
  };
  const replaced = (next: State): State => {
    difference(state, next, touched);
    return next;
  };
  switch (m.type) {
    case "obstaclesDelta":
      for (const k of (m.remove ?? []) as string[]) put("blocks", blockKeyFrom(k), undefined);
      for (const b of (m.add ?? []) as Block[]) put("blocks", keyOf(b), b);
      break;
    case "obstacles":
      return replaced({ ...state, blocks: new Map(((m.tiles ?? []) as Block[]).map((b) => [keyOf(b), b])) });
    case "extraFloor":
      return replaced({ ...state, floor: byKey(m.tiles as Floor[]) });
    case "extraFloorDelta":
      delta("floor");
      break;
    case "baseFloorColorDelta":
      delta("paint");
      break;
    case "removedBaseFloorDelta":
      for (const k of (m.remove ?? []) as string[]) put("holes", k, undefined);
      for (const k of (m.add ?? []) as string[]) {
        const [x, z] = k.split(",").map(Number);
        put("holes", k, { x: x!, z: z!, colorRgb: 0 });
      }
      break;
    case "voxelTextDelta":
      for (const id of (m.remove ?? []) as string[]) put("texts", id, undefined);
      for (const t of (m.upsert ?? []) as Text[]) put("texts", t.id, t);
      break;
    case "signboards":
      state.signboards = m.signboards as State["signboards"];
      touched.wholes.add("signboards");
      break;
    case "billboards":
      state.billboards = m.billboards as State["billboards"];
      touched.wholes.add("billboards");
      break;
    case "attentionMarkers":
      state.markers = m.attentionMarkers as State["markers"];
      touched.wholes.add("markers");
      break;
    case "roomBackgroundHue":
      state.hue = { hueDeg: (m.hueDeg as number) ?? null, neutral: (m.neutral as State["hue"]["neutral"]) ?? null };
      touched.wholes.add("hue");
      break;
    case "keyframe":
      return replaced(stateOf(m.layout as RoomLayout));
  }
  return state;
}

/** Shows a room as it was at any moment, changing only what differs from what is shown. */
export class WorldPlayer {
  private world: World | null = null;
  private state: State | null = null;
  private applied = 0;

  constructor(private readonly game: WorldTarget) {}

  /** True when the room was built from nothing. */
  show(world: World, t: number): boolean {
    const n = lastAt(world.changes, t, (c) => c[0]) + 1;
    if (world === this.world && n === this.applied) return false;
    const was = this.state;
    const touched = untouched();
    if (world === this.world && was && n > this.applied) {
      let state = was;
      for (let i = this.applied; i < n; i++) state = apply(state, world.changes[i]![1], touched);
      this.state = state;
      this.emit(touched);
    } else {
      let state = stateOf(world.layout);
      for (let i = 0; i < n; i++) state = apply(state, world.changes[i]![1], untouched());
      const fresh = !was || world.roomId !== this.world?.roomId;
      this.state = state;
      if (fresh) this.build(world);
      else {
        difference(was, state, touched);
        this.emit(touched);
      }
      this.world = world;
      this.applied = n;
      return fresh;
    }
    this.applied = n;
    return false;
  }

  private build(world: World): void {
    const s = this.state!;
    this.game.applyRoomLayoutSnapshot({
      ...world.layout,
      obstacles: [...s.blocks.values()],
      extraFloorTiles: [...s.floor.values()],
      baseFloorColorTiles: [...s.paint.values()],
      removedBaseFloorTiles: [...s.holes.values()],
      voxelTexts: [...s.texts.values()],
      signboards: s.signboards,
      billboards: s.billboards,
      attentionMarkers: s.markers,
      roomBackgroundHueDeg: s.hue.hueDeg,
      roomBackgroundNeutral: s.hue.neutral as RoomLayout["roomBackgroundNeutral"],
    });
  }

  private emit(touched: Touched): void {
    const s = this.state!;
    const split = <T>(keys: Set<string>, map: Map<string, T>): [T[], string[]] => {
      const add: T[] = [];
      const remove: string[] = [];
      for (const k of keys) {
        const v = map.get(k);
        if (v === undefined) remove.push(k);
        else add.push(v);
      }
      return [add, remove];
    };
    if (touched.holes.size > 0) {
      const keys = [...touched.holes];
      this.game.applyRemovedBaseFloorDelta(keys.filter((k) => s.holes.has(k)), keys.filter((k) => !s.holes.has(k)));
    }
    if (touched.floor.size > 0) this.game.applyExtraFloorDelta(...split(touched.floor, s.floor));
    if (touched.paint.size > 0) this.game.applyBaseFloorColorDelta(...split(touched.paint, s.paint));
    if (touched.blocks.size > 0) this.game.applyObstaclesDelta(...split(touched.blocks, s.blocks));
    if (touched.texts.size > 0) this.game.setVoxelTextsForRoom(this.world!.roomId, [...s.texts.values()]);
    if (touched.wholes.has("signboards")) this.game.setSignboards(s.signboards ?? []);
    if (touched.wholes.has("billboards")) this.game.setBillboards(s.billboards ?? []);
    if (touched.wholes.has("markers")) this.game.setAttentionMarkers(s.markers ?? []);
    if (touched.wholes.has("hue")) this.game.setRoomSceneBackground(s.hue);
  }
}

/** Colour of a stand-in for a gold block that is no longer in the room. */
const STAND_IN_RGB = 0xe9b213;

/**
 * A room without a recording: as it is now, but with its gold blocks Spent and back at the times
 * the Event Log gives. Blocks mined then and gone since get a stand-in.
 */
export function rebuiltWorld(roomId: string, layout: RoomLayout, gold: readonly GoldBlock[]): World & { standIns: number } {
  const blocks = new Map((layout.obstacles ?? []).map((b) => [keyOf(b), b.claimable ? { ...b, active: true, lastClaimedAt: 0 } : b]));
  const changes: Change[] = [];
  let standIns = 0;
  for (const g of gold) {
    const key = keyOf(g);
    let block = blocks.get(key);
    if (!block?.claimable) {
      standIns++;
      block = { x: g.x, z: g.z, y: g.y, passable: false, claimable: true, active: true, colorRgb: STAND_IN_RGB };
      blocks.set(key, block);
    }
    for (let i = 0; i < g.spent.length; i += 2) {
      const [from, to] = [g.spent[i]!, g.spent[i + 1]!];
      changes.push([from, { type: "obstaclesDelta", add: [{ ...block, active: false, lastClaimedAt: from, cooldownMs: to - from }] }]);
      changes.push([to, { type: "obstaclesDelta", add: [block] }]);
    }
  }
  changes.sort((a, b) => a[0] - b[0]);
  return { roomId, layout: { ...layout, obstacles: [...blocks.values()] }, changes, standIns };
}
