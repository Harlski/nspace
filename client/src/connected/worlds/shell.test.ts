import { afterEach, describe, expect, it, vi } from "vitest";
import type { HallRun } from "../hallTypes.js";
import { WorldShell } from "./shell.js";
import type { WorldGame, WorldKit } from "./world.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));
vi.mock("./stage.js", async (real) => ({
  ...(await real<object>()),
  Stage: class {
    canvas = document.createElement("canvas");
    watch(): void {}
    render(): void {}
    pace(): void {}
    dispose(): void {}
  },
}));

const run = (phase: string): HallRun => ({ id: 1, game: "long-run", mode: "alone", phase, leftMs: 0, players: [], view: {} }) as unknown as HallRun;

describe("the window of a world", () => {
  afterEach(() => document.body.replaceChildren());

  it("hears a key also right after news of the server, before the next picture", async () => {
    let kit!: WorldKit;
    const world = { ended: null, ink: "", take: () => {}, frame: () => (kit.steer.on = true), timeLeft: () => null, meters: () => ({}), dispose: () => {} };
    const make = (k: WorldKit): WorldGame => {
      kit = k;
      return world as unknown as WorldGame;
    };
    const shell = new WorldShell("long-run", () => Promise.resolve({ default: { make } as never }), { parent: document.body, play: { act: () => {}, leave: () => {}, desk: () => null } });
    shell.update(run("go"), 0);
    await vi.waitFor(() => expect(kit).toBeDefined());
    shell.frame(16);
    shell.update(run("go"), 20);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyD" }));
    expect(kit.steer.peek(performance.now())).toBe(1);
    shell.update(null, 40);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA" }));
    expect(kit.steer.on).toBe(false);
  });
});
