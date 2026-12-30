import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { HallGameId, HallRun } from "../hallTypes.js";
import { GAMES } from "../hallGames.js";
import { Show } from "./show.js";

const insets = () => ({ top: 0, right: 0, bottom: 0, left: 0 });
const WORLDS = (Object.keys(GAMES) as HallGameId[]).filter((id) => GAMES[id].world);

describe("what goes on behind the title of a game", () => {
  it("is there for each game with a world of its own, and for nothing else", () => {
    expect(readdirSync(join(__dirname, "shows")).sort()).toEqual(WORLDS.map((id) => `${id}.json`).sort());
  });

  it.each(WORLDS)("%s: a whole run with the face of whoever looks, and then from the beginning", async (id) => {
    const show = (await Show.load(id, "ADA", insets))!;
    const lines = JSON.parse(readFileSync(join(__dirname, "shows", `${id}.json`), "utf8")) as Array<[number, unknown]>;
    const seen: HallRun[] = [];
    const take = (run: HallRun): void => void seen.push(run);
    const end = lines.at(-1)![0];
    for (let t = 0; t <= end + 20; t += 20) show.feed(1000 + t, take);
    expect(seen.length).toBe(lines.filter((l) => l[1] !== null).length);
    expect(seen.every((r) => r.game === id && r.watching && r.id === seen[0]!.id && r.id < 0)).toBe(true);
    expect(seen.at(-1)!.players.map((p) => [p.address, p.me])).toEqual([["ADA", true]]);
    expect(JSON.stringify(seen)).not.toContain("@me");
    expect(show.feed(1000 + end + 100, take).turning).toBe(true);
    show.feed(1000 + end + 400, take);
    expect(seen.at(-1)!.id, "another run, so nothing of the last one stays").not.toBe(seen[0]!.id);
  });
});
