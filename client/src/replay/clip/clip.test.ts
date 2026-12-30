import { describe, expect, it } from "vitest";
import type { Change, Mark, Track } from "../api.js";
import { Person } from "../people.js";
import type { Scene } from "../scenes.js";
import { ClipCamera } from "./camera.js";
import { Disguise } from "./disguise.js";
import { mp4 } from "./mp4.js";
import { drawTitle } from "./title.js";

const MIRA = "NQ11 MIRA";
const BOB = "NQ22 BOB";
const ADMIN = "NQ33 ADMIN";

function person(address: string, displayName: string, more: { inVideos?: boolean; hidden?: true; bot?: true; said?: string[] } = {}): Person {
  const marks = (more.said ?? []).map((text, i): Mark => ({ t: 100 + i * 10_000, k: "chat", roomId: "hub", text }));
  const track: Track = { parts: [{ roomId: "hub", t0: 0, t1: 99_000, x: 1, z: 2, layer: 0 }], walks: [], marks, look: { displayName }, ...(more.hidden ? { hidden: true } : {}), ...(more.bot ? { bot: true } : {}) };
  return new Person(address, { displayName, username: null, profilePath: null, ...(more.inVideos ? { inVideos: true } : {}) }, track);
}

function scene(people: Person[], shown: Change[] = []): Scene {
  return { world: { roomId: "hub", layout: { roomId: "hub" } as never, changes: [] }, people: new Map(people.map((p) => [p.address, p])), recorded: true, t0: 0, t1: 99_000, shown, gaps: [], notes: [] };
}

describe("who is in a Clip", () => {
  const all = scene(
    [
      person(MIRA, "Mira 2001", { said: ["hello"] }),
      person(BOB, "BobTheOak", { inVideos: true, said: ["nice day", "well done mira2001", "ask NQ11 AAAA BBBB"] }),
      person(ADMIN, "Boss", { hidden: true, inVideos: true }),
      person("NQ FAKENPC", "Wanderer", { bot: true }),
    ],
    [
      [1, { type: "goalScored", scorerAddress: MIRA, scorerName: "Mira 2001", goalId: "g" }],
      [2, { type: "achievementCelebration", address: BOB }],
      [3, { type: "achievementCelebration", address: ADMIN }],
    ]
  );

  it("keeps the play of everybody and the names of those who agreed", () => {
    const d = new Disguise();
    const out = d.scene(all);
    expect([...out.people.values()].map((p) => [p.address, p.name])).toEqual([["guest:clip-1", ""], [BOB, "BobTheOak"], ["NQ FAKENPC", "Wanderer"]]);
    expect(out.people.get("guest:clip-1")!.poseAt(500, "hub")).toMatchObject({ x: 1, z: 2 });
    expect(out.people.get("guest:clip-1")!.saidAt(200, 5000)).toBeNull();
    const bob = out.people.get(BOB)!;
    expect([100, 10_100, 20_100].map((t) => bob.saidAt(t, 5000)?.text)).toEqual(["nice day", undefined, undefined]);
    expect(out.shown).toEqual([
      [1, { type: "goalScored", scorerAddress: "guest:clip-1", scorerName: "", goalId: "g" }],
      [2, { type: "achievementCelebration", address: BOB }],
    ]);
    expect(JSON.stringify([out.shown, [...out.people.keys()]])).not.toMatch(/mira/i);
    expect(d.scene(all)).toBe(out);
    expect([...d.withoutName]).toEqual(["guest:clip-1"]);
  });

  it("keeps every line of a game in the Experience Hall, for each one is about the one before", () => {
    const room = scene([person(MIRA, "Mira 2001"), person(BOB, "BobTheOak", { inVideos: true }), person(ADMIN, "Boss", { hidden: true })], [
      [1, { type: "hallRun", n: 0, run: { players: [{ address: MIRA }, { address: BOB }, { address: ADMIN }], view: { lost: { [MIRA]: 2 } } } }],
      [2, { type: "hallNews", n: 1, news: { players: { 2: { address: [ADMIN] } }, view: { lost: { [MIRA]: [1], [ADMIN]: [3] } } } }],
      [3, { type: "hallAct", address: ADMIN, act: { a: "want", d: 1 } }],
    ] as Change[]);
    expect(new Disguise().scene(room).shown).toEqual([
      [1, { type: "hallRun", n: 0, run: { players: [{ address: "guest:clip-1" }, { address: BOB }, { address: "guest:clip-2" }], view: { lost: { "guest:clip-1": 2 } } } }],
      [2, { type: "hallNews", n: 1, news: { players: { 2: { address: ["guest:clip-2"] } }, view: { lost: { "guest:clip-1": [1], "guest:clip-2": [3] } } } }],
      [3, { type: "hallAct", address: "guest:clip-2", act: { a: "want", d: 1 } }],
    ]);
  });

  it("also takes out who is only named inside a line, in the room or not", () => {
    const owner = `NQ44${"A1B2".repeat(8)}`;
    const zone = { id: 1, owner, ownerName: "Somebody Else", name: "Their garden", parts: [] };
    const room = scene(
      [person(MIRA, "Mira 2001"), person(BOB, "BobTheOak", { inVideos: true }), person(ADMIN, "Boss", { hidden: true })],
      [
        [1, { type: "landZones", zones: [zone, { ...zone, id: 2, owner: BOB }] }],
        [2, { type: "addonShow", gameId: "g", players: [MIRA, BOB], show: { stage: "choose" } }],
        [3, { type: "addonShow", gameId: "h", players: [MIRA, ADMIN], show: null }],
      ]
    );
    expect(new Disguise().scene(room).shown).toEqual([
      [1, { type: "landZones", zones: [{ id: 1, owner: "guest:clip-2", ownerName: "", name: "", parts: [] }, { id: 2, owner: BOB, ownerName: "", name: "", parts: [] }] }],
      [2, { type: "addonShow", gameId: "g", players: ["guest:clip-1", BOB], show: { stage: "choose" } }],
    ]);
  });

  it("can leave out every name", () => {
    const d = new Disguise();
    d.setShowAgreed(false);
    const out = d.scene(all);
    expect([...out.people.values()].map((p) => p.name)).toEqual(["", "", "Wanderer"]);
    expect(d.alias(BOB)).toBe("guest:clip-2");
    d.setShowAgreed(true);
    expect(d.scene(all).people.has(BOB)).toBe(true);
    expect(d.alias(BOB)).toBe(BOB);
  });
});

describe("the camera of a Clip", () => {
  it("begins where it was left, and takes changes by hand along", () => {
    const c = new ClipCamera({ x: 0, z: 0, yaw: 1, tilt: 1, size: 20 });
    expect(c.at(0.5, { yaw: 1, size: 20 })).toEqual({ yaw: 1, size: 20 });
    c.move = "in";
    expect(c.at(0, { yaw: 1, size: 20 })).toEqual({ yaw: 1, size: 20 });
    const end = c.at(1, { yaw: 1, size: 20 });
    expect(end.size).toBeCloseTo(12);
    // Zoomed by hand at the end: the beginning follows.
    expect(c.at(1, { yaw: 1.5, size: 6 })).toEqual({ yaw: 1.5, size: 6 });
    expect(c.at(0, { yaw: 1.5, size: 6 }).size).toBeCloseTo(10);
    c.move = "turn";
    expect(c.at(1, { yaw: 1.5, size: 10 }).yaw).toBeGreaterThan(2.9);
  });
});

describe("the video file", () => {
  it("has boxes that add up, and the pictures where the index says", async () => {
    const samples = [5, 3, 4].map((n, i) => ({ data: new Uint8Array(n).fill(i + 1), key: i === 0 }));
    const bytes = new Uint8Array(await mp4(samples, { width: 1080, height: 1920, fps: 30, avcC: new Uint8Array([1, 100, 0, 40]) }).arrayBuffer());
    const view = new DataView(bytes.buffer);
    const kids = (from: number, to: number): Record<string, [number, number]> => {
      const out: Record<string, [number, number]> = {};
      for (let at = from; at < to; at += view.getUint32(at)) out[String.fromCharCode(...bytes.slice(at + 4, at + 8))] = [at + 8, at + view.getUint32(at)];
      return out;
    };
    const top = kids(0, bytes.length);
    expect(Object.keys(top)).toEqual(["ftyp", "moov", "mdat"]);
    expect(top["mdat"]![1]).toBe(bytes.length);
    let at = kids(...top["moov"]!);
    for (const name of ["trak", "mdia", "minf", "stbl"]) at = kids(...at[name]!);
    const offset = view.getUint32(at["stco"]![0] + 8);
    expect([...bytes.slice(offset)]).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3]);
    expect(at["stsz"]![1] - at["stsz"]![0]).toBe(12 + 3 * 4);
  });
});

describe("the title of a Clip", () => {
  const linesOf = (text: string, below: boolean): number[] => {
    const at: number[] = [];
    const g = { save() {}, restore() {}, strokeText() {}, fillText: (_: string, __: number, y: number) => at.push(y), measureText: (s: string) => ({ width: s.length * 45 }) };
    drawTitle(g as unknown as CanvasRenderingContext2D, text, below);
    return at;
  };
  it("is at the top, and in a game of the hall below what is played", () => {
    expect([linesOf("A good run", false), linesOf("A good run", true)]).toEqual([[250], [1660]]);
    const long = "Nobody thought that this would still work out in the end";
    expect([linesOf(long, false), linesOf(long, true)]).toEqual([[250, 350, 450], [1540, 1640, 1740]]);
  });
});
