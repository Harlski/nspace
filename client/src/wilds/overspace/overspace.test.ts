// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZONES } from "../../../../server/src/wilds/layout.js";
import * as server from "../../../../server/src/wilds/overspace.js";
import { setSystemBar } from "./systemBar.js";
import { rattle } from "./haptics.js";
import { OVERSPACE_LOOK_IDS, OVERSPACE_LOOK_NAMES, overspaceLook, type OverspaceLookId } from "./looks/index.js";
import { JAM_Y, LAUNCH, landingPose, launchPose, PORTAL_REST } from "./launch.js";
import { ISLAND, OVERSPACE_ROOM_ID, PORTAL, SCENERY, SPAWN } from "./layout.js";
import { REPLAY, replayAt, replayLength } from "./replay.js";
import { forgetKnockout, keepKnockout, recallKnockout } from "./saved.js";
import { Sheet } from "./sheet.js";
import { takeSpot, type Thing } from "./spot.js";
import type { Knockout } from "./story.js";
import { ARRIVAL, compose } from "./view.js";
import { ZONE_LOOKS } from "./zones.js";

const key = (t: { x: number; z: number }): string => `${t.x},${t.z}`;

describe("the island", () => {
  it("is the one the server walks players on", () => {
    const b = server.OVERSPACE_BOUNDS;
    const floor = new Set(server.overspaceExtraFloor().map(key));
    for (let x = b.minX; x <= b.maxX; x++) for (let z = b.minZ; z <= b.maxZ; z++) floor.add(key({ x, z }));
    expect(ISLAND.map(key).sort()).toEqual([...floor].sort());
    expect(OVERSPACE_ROOM_ID).toBe(server.OVERSPACE_ROOM_ID);
    expect(PORTAL).toEqual(server.OVERSPACE_PORTAL);
    expect(SCENERY).toEqual(server.OVERSPACE_SCENERY);
    expect(SPAWN).toEqual(server.OVERSPACE_SPAWNS[0]);
  });
});

describe("the style of the zone you fell in", () => {
  /** How far apart two colours are, 0..441. */
  const apart = (a: number, b: number): number => Math.hypot(...[16, 8, 0].map((s) => ((a >> s) & 255) - ((b >> s) & 255)));

  it("has the floor of every zone of the server", () => {
    expect(ZONE_LOOKS.map(({ floor, bank }) => ({ floor, bank }))).toEqual(ZONES.map(({ palette: p }) => ({ floor: p.ground, bank: p.bank })));
  });

  it.each(ZONES.map((z) => [z.name, z.index] as const))("is another place for %s", (name, zone) => {
    const look = overspaceLook(0, zone);
    const others = ZONES.filter((z) => z.index !== zone).map((z) => overspaceLook(0, z.index));
    expect(others).not.toContain(look);
    // The lab shows the same one under the name of the zone.
    const id = (10 + zone) as OverspaceLookId;
    expect(OVERSPACE_LOOK_NAMES[id]).toBe(name);
    expect(overspaceLook(id, 0)).toBe(look);
  });

  it.each(ZONES.map((z) => [z.name, z.index] as const))("keeps the tile to stand on easy to find in %s", (_name, zone) => {
    const look = overspaceLook(0, zone);
    const light = parseInt(look.portal.light.slice(1), 16);
    for (let x = PORTAL.x - 1; x <= PORTAL.x; x++) for (let z = PORTAL.z - 1; z <= PORTAL.z + 1; z++) expect(apart(light, look.floor(x, z))).toBeGreaterThan(110);
  });

  it("still has a place for those who fell nobody knows where, and for every pick in the lab", () => {
    expect(overspaceLook(0, 0)).toBe(overspaceLook(1, 3));
    expect(new Set(OVERSPACE_LOOK_IDS.map((id) => overspaceLook(id, 1))).size).toBe(OVERSPACE_LOOK_IDS.length - 1);
  });
});

describe("the portal", () => {
  const at = (k: number) => launchPose(k, 0.4);

  it("comes down, and holds the player stuck through three pulls that get harder", () => {
    expect(at(0).mouthY).toBe(PORTAL_REST);
    expect(at(LAUNCH.down).mouthY).toBe(0);
    const strongest = LAUNCH.pulls.map((p) => at((p.from + p.to) / 2).shake);
    expect(strongest).toEqual([...strongest].sort((a, b) => a - b));
    for (let k = LAUNCH.jam; k < LAUNCH.pop; k += 0.005) {
      expect(Math.abs(at(k).riderY - JAM_Y)).toBeLessThan(0.6);
      expect(at(k).climb).toBe(0);
    }
  });

  it("goes quiet before it gives", () => {
    const hush = at((LAUNCH.pulls.at(-1)!.to + LAUNCH.pop) / 2);
    expect(hush.shake).toBe(0);
    expect(hush.pull).toBe(0);
  });

  it("then shoots the player up, faster and faster, without ever turning back", () => {
    let last = -Infinity;
    for (let k = LAUNCH.pop + 0.01; k <= 1; k += 0.01) {
      const y = at(k).riderY;
      expect(y).toBeGreaterThan(last);
      last = y;
    }
    expect(last).toBeGreaterThan(60);
    expect(at(0.99).climb - at(0.94).climb).toBeGreaterThan(at(0.85).climb - at(0.8).climb);
  });

  it("only glides with reduced motion", () => {
    for (let k = 0; k <= 1; k += 0.01) {
      const pose = launchPose(k, 0.4, true);
      expect(pose.shake).toBe(0);
      expect(pose.climb).toBe(0);
    }
  });

  it("sets the player down on the ground, never in it", () => {
    for (let k = 0; k <= 1; k += 0.02) {
      const pose = landingPose(k, 0.4);
      expect(pose.y).toBeGreaterThan(0);
      if (pose.touched) expect(pose.y).toBeLessThanOrEqual(0.4);
    }
    expect(landingPose(1, 0.4).stretch).toBeCloseTo(1, 1);
  });
});

describe("the attack, played again", () => {
  const two = [{ windupMs: 900 }, { windupMs: 800 }];

  it("winds up each stage in turn, and only the last puts the player down", () => {
    expect(replayAt(100, two)).toMatchObject({ stage: -1, down: -1, sinceHit: [-1, -1] });
    expect(replayAt(REPLAY.restMs + 450, two)).toMatchObject({ stage: 0, windup: 0.5, down: -1 });
    const second = replayAt(REPLAY.restMs + 900 + 400, two);
    expect(second).toMatchObject({ stage: 1, windup: 0.5, down: -1 });
    expect(second.sinceHit[0]).toBe(400);
    expect(replayAt(REPLAY.restMs + 1700 + 250, two)).toMatchObject({ stage: -1, down: 250 });
  });

  it("starts over, with the player out of sight in between", () => {
    const length = replayLength(two);
    expect(replayAt(length + 1200, two)).toEqual(replayAt(1200, two));
    expect(replayAt(length, two).there).toBe(0);
    expect(replayAt(length - 1, two).there).toBeLessThan(0.01);
  });

  it("gives very short and very long wind-ups a pace one can follow", () => {
    expect(replayLength([{ windupMs: 200 }])).toBe(REPLAY.restMs + 650 + REPLAY.downMs);
    expect(replayLength([{ windupMs: 5000 }])).toBe(REPLAY.restMs + 1400 + REPLAY.downMs);
  });

  it("leaves a player without an attacker standing", () => {
    for (let t = 0; t < 8000; t += 100) expect(replayAt(t, []).down).toBe(-1);
  });
});

describe("the place of the fall", () => {
  const blow = (x: number, z: number, tiles: Array<[number, number]>) => ({ enemyId: "s1", kind: "slime" as const, x, z, strikes: [{ tiles, windupMs: 750 }] });

  it("holds the player, the enemy and the tiles it struck, around their middle", () => {
    const spot = takeSpot({ at: { x: 10, z: 5 }, blow: blow(12, 5, [[10, 5], [11, 5]]), colorAt: () => 0x334455, things: [] });
    expect(spot.victim).toEqual({ x: -1, z: 0 });
    expect(spot.foe).toEqual({ x: 1, z: 0, kind: "slime", id: "s1" });
    expect(spot.strikes).toEqual([{ windupMs: 750, tiles: [{ x: -1, z: 0 }, { x: 0, z: 0 }] }]);
    const ground = new Set(spot.tiles.map(key));
    for (const t of [spot.victim, spot.foe!, ...spot.strikes[0]!.tiles]) expect(ground.has(key(t))).toBe(true);
  });

  it("has the floor of the zone, and ends where the zone does", () => {
    // The zone starts at x = 0; the middle of the piece is at x = 1.
    const spot = takeSpot({ at: { x: 0, z: 0 }, blow: blow(2, 0, [[0, 0], [-1, 0]]), colorAt: (x) => (x < 0 ? null : 100 + x), things: [] });
    expect(spot.tiles.every((t) => t.x >= -1 && t.color === 101 + t.x)).toBe(true);
    expect(spot.strikes[0]!.tiles).toEqual([{ x: -1, z: 0 }]);
  });

  it("stays small enough to see the enemy when the attack is huge", () => {
    const huge = Array.from({ length: 13 }, (_, i): [number, number] => [i - 6, 0]);
    expect(takeSpot({ at: { x: 0, z: 0 }, blow: blow(1, 0, huge), colorAt: () => 1, things: [] }).radius).toBeLessThanOrEqual(3.7);
  });

  it("leaves out what would stand in front of the player or the enemy", () => {
    const tree = (x: number, z: number): Thing => ({ kind: "node", node: "tree", x, z });
    const spot = takeSpot({ at: { x: 0, z: 0 }, blow: blow(1, 0, [[0, 0]]), colorAt: () => 1, things: [tree(1, 1), tree(0, -2), tree(0, 0), tree(40, 40)] });
    // Only the one behind them: middle at x = 1.
    expect(spot.things).toEqual([tree(-1, -2)]);
  });

  it("still shows where it was without knowing who did it", () => {
    const spot = takeSpot({ at: { x: 3, z: 3 }, blow: null, colorAt: () => 7, things: [] });
    expect(spot.foe).toBeNull();
    expect(spot.victim).toEqual({ x: 0, z: 0 });
    expect(spot.tiles.length).toBeGreaterThan(12);
  });
});

describe("the picture", () => {
  const FLAT = 1 / Math.sqrt(3);

  it.each([
    ["a tall phone", 4.3, 9.3, 3.6],
    ["a tall phone with a full sheet", 4.3, 9.3, 5.8],
    ["a small phone", 4, 7.1, 3.7],
  ])("on %s has both islands above the sheet, one under the other", (_name, halfW, halfH, cover) => {
    const c = compose(halfW, halfH, cover);
    const middle = ARRIVAL.up + c.offset.up;
    expect(c.fall.right).toBe(0);
    expect(c.half).toBeLessThanOrEqual(halfW);
    // The middle of it, where the enemy and the player are, clears the sheet.
    expect(c.fall.up - 0.6).toBeGreaterThan(middle - halfH + cover);
    // The player stays inside the picture, name and all.
    expect(ARRIVAL.up + 2).toBeLessThan(middle + halfH);
  });

  it.each([
    ["a desktop window", 14.5, 8.2],
    ["a phone on its side", 7.3, 4.1],
  ])("on %s has it beside the island, whole", (_name, halfW, halfH) => {
    const c = compose(halfW, halfH, 1);
    const right = ARRIVAL.right + c.offset.right;
    expect(c.fall.right + c.half).toBeLessThanOrEqual(right + halfW);
    expect(c.fall.right - c.half).toBeGreaterThan(right);
    expect(c.fall.up - c.half * FLAT).toBeGreaterThan(ARRIVAL.up + c.offset.up - halfH + 1);
  });
});

describe("in the hand", () => {
  it("rattles harder the harder the portal pulls, for as long as the pull lasts", () => {
    const total = (p: number[]): number => p.reduce((a, b) => a + b, 0);
    const [soft, hard] = [rattle(0.35, 800), rattle(1, 800)];
    expect(hard[0]!).toBeGreaterThan(soft[0]!);
    expect(hard[1]!).toBeLessThan(soft[1]!);
    for (const p of [soft, hard]) {
      expect(total(p)).toBeLessThanOrEqual(800);
      expect(total(p)).toBeGreaterThan(700);
    }
  });

  it("colours the system bar only while it is asked to", () => {
    const meta = (): string | undefined => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content;
    setSystemBar("#000000");
    setSystemBar("#4a97e3");
    expect(meta()).toBe("#4a97e3");
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
    setSystemBar(null);
    expect(meta()).toBeUndefined();
  });
});

const knockout: Knockout = { enemy: "slime", zoneIndex: 1, zone: "Meadow", level: 3, lost: { wood: 2 }, defs: null, ranked: null, spot: null };

describe("after the page was loaded again", () => {
  beforeEach(() => sessionStorage.clear());

  it("still knows what happened, but tells it only to the same player", () => {
    keepKnockout("A", knockout);
    expect(recallKnockout("A")).toEqual(knockout);
    expect(recallKnockout("B")).toBeNull();
    forgetKnockout();
    expect(recallKnockout("A")).toBeNull();
  });

  it("copes with whatever is in the storage", () => {
    sessionStorage.setItem("nspace_wildsKnockout", "{oops");
    expect(recallKnockout("A")).toBeNull();
  });
});

describe("the sheet", () => {
  const APP = "nspace-overspace-app";
  const root = (): HTMLElement => document.querySelector(".wos-app")!;
  const go = (): HTMLButtonElement => root().querySelector(".go")!;

  function open(what: Knockout | null = null) {
    document.body.innerHTML = '<div class="hud"></div>';
    const actions = { walk: vi.fn(), leave: vi.fn() };
    const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
    const sheet = new Sheet(what, actions);
    sheet.update(true, true, false);
    return { sheet, actions, now };
  }

  it("sits with the game's bars, takes their place, and gives it back", () => {
    const { sheet } = open();
    expect(root().parentElement?.className).toBe("hud");
    expect(document.documentElement.classList.contains(APP)).toBe(true);
    root().querySelector<HTMLButtonElement>(".menu")!.click();
    expect(document.documentElement.classList.contains(APP)).toBe(false);
    root().querySelector<HTMLButtonElement>(".menu")!.click();
    expect(document.documentElement.classList.contains(APP)).toBe(true);
    sheet.dispose();
    expect(document.documentElement.classList.contains(APP)).toBe(false);
  });

  it("walks to the portal first and leaves only from there, not on the tap that arrives with it", () => {
    const { sheet, actions, now } = open();
    go().click();
    expect(actions.walk).toHaveBeenCalledTimes(1);
    sheet.update(true, true, true);
    go().click();
    expect(actions.leave).not.toHaveBeenCalled();
    now.mockReturnValue(10_900);
    go().click();
    expect(actions.leave).toHaveBeenCalledTimes(1);
    expect(actions.walk).toHaveBeenCalledTimes(1);
    sheet.dispose();
  });

  it("keeps its words on the way out", () => {
    const { sheet } = open();
    sheet.update(true, true, true);
    const said = go().textContent;
    sheet.leave();
    sheet.update(true, true, false);
    expect(go().textContent).toBe(said);
    sheet.dispose();
  });

  it("stays away on anything but an upright phone", () => {
    const { sheet } = open();
    sheet.update(false, true, false);
    expect(root().hidden).toBe(true);
    expect(sheet.height()).toBe(0);
    expect(document.documentElement.classList.contains(APP)).toBe(false);
    sheet.dispose();
  });
});
