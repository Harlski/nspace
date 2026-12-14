import { describe, expect, it } from "vitest";
import { PlacedObjectMap } from "./placedObjectMap.js";

type P = { teleporter?: unknown; saleDisplayId?: string; c?: number };

describe("PlacedObjectMap", () => {
  it("indexes block keys by 32×32 chunk, including negative tiles", () => {
    const m = new PlacedObjectMap<P>();
    m.set("0,0,0", {});
    m.set("31,31,1", {});
    m.set("32,0,0", {});
    m.set("-1,-1,0", {});
    expect([...m.keysInChunk("0,0")].sort()).toEqual(["0,0,0", "31,31,1"]);
    expect([...m.keysInChunk("1,0")]).toEqual(["32,0,0"]);
    expect([...m.keysInChunk("-1,-1")]).toEqual(["-1,-1,0"]);
    expect(m.keysInChunk("5,5").size).toBe(0);
  });

  it("drops keys from the chunk index on delete and clear", () => {
    const m = new PlacedObjectMap<P>();
    m.set("1,1,0", {});
    m.set("2,2,0", {});
    expect(m.delete("1,1,0")).toBe(true);
    expect(m.delete("9,9,0")).toBe(false);
    expect([...m.keysInChunk("0,0")]).toEqual(["2,2,0"]);
    m.clear();
    expect(m.keysInChunk("0,0").size).toBe(0);
    expect(m.size).toBe(0);
  });

  it("tracks teleporters per floor tile across stack levels and replacements", () => {
    const m = new PlacedObjectMap<P>();
    m.set("4,5,0", { teleporter: { pending: true } });
    m.set("4,5,1", { teleporter: { targetRoomId: "hub" } });
    m.set("6,6,0", {});
    expect([...m.teleporterKeysAtTile(4, 5)].sort()).toEqual(["4,5,0", "4,5,1"]);
    expect([...m.teleporterKeys()].sort()).toEqual(["4,5,0", "4,5,1"]);
    // Replacing a teleporter block with a plain block removes it from the index.
    m.set("4,5,0", { c: 1 });
    expect([...m.teleporterKeysAtTile(4, 5)]).toEqual(["4,5,1"]);
    m.delete("4,5,1");
    expect(m.teleporterKeysAtTile(4, 5).size).toBe(0);
    // A plain block that becomes a teleporter joins the index.
    m.set("6,6,0", { teleporter: { targetRoomId: "x" } });
    expect([...m.teleporterKeysAtTile(6, 6)]).toEqual(["6,6,0"]);
  });

  it("tracks sale display blocks", () => {
    const m = new PlacedObjectMap<P>();
    m.set("1,0,0", { saleDisplayId: "a" });
    m.set("2,0,0", {});
    expect([...m.saleDisplayKeys()]).toEqual(["1,0,0"]);
    m.set("1,0,0", {});
    expect(m.saleDisplayKeys().size).toBe(0);
  });

  it("is still a plain Map for readers", () => {
    const m = new PlacedObjectMap<P>();
    m.set("3,3,0", { c: 7 });
    const asMap: ReadonlyMap<string, P> = m;
    expect(asMap.get("3,3,0")).toEqual({ c: 7 });
    expect([...asMap.keys()]).toEqual(["3,3,0"]);
    expect(m instanceof Map).toBe(true);
  });
});
