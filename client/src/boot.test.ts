import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = dirname(fileURLToPath(import.meta.url));

/** Every module that has to be there before `entry` runs, with the module that asks for it. */
function staticImports(entry: string): Map<string, string> {
  const seen = new Map<string, string>([[entry, ""]]);
  const queue = [entry];
  for (let file = queue.pop(); file; file = queue.pop()) {
    const code = readFileSync(resolve(SRC, file), "utf8");
    for (const [, clause, from] of code.matchAll(/^(?:import|export)\s+([^;"']*?)(?:from\s+)?"([^"]+)";/gm)) {
      if (clause!.startsWith("type ")) continue;
      const path = resolve(dirname(resolve(SRC, file)), from!.replace(/\.js$/, ".ts"));
      const next = from!.startsWith(".") && existsSync(path) ? path.slice(SRC.length + 1) : from!;
      if (seen.has(next)) continue;
      seen.set(next, file);
      if (next.endsWith(".ts") && !next.startsWith(".")) queue.push(next);
    }
  }
  return seen;
}

describe("what the login screen waits for", () => {
  const needs = staticImports("boot.ts");

  it("sees the imports", () => {
    expect([...needs.keys()]).toEqual(expect.arrayContaining(["lobby.ts", "ui/mainMenu.ts", "@nimiq/hub-api"]));
    expect([...staticImports("main.ts").keys()]).toContain("three");
  });

  it.each(["three", "main.ts", "game/Game.ts", "ui/hud.ts", "ui/loginScene.ts", "patchnotes/patchnoteData.ts", "@nspace/i18n/all"])(
    "is not %s",
    (heavy) => {
      expect(needs.get(heavy)).toBeUndefined();
    }
  );
});
