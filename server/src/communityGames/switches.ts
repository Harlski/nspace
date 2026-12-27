/** Which community games are on, and where. Kept in a file, so a restart does not switch one back on. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** `room`: only in one test room. */
export type GameSwitch = { state: "off" | "room" | "all"; roomId?: string };

const FILE = process.env.COMMUNITY_GAMES_FILE
  ? path.resolve(process.env.COMMUNITY_GAMES_FILE)
  : path.join(path.dirname(fileURLToPath(import.meta.url)), "../../data/community-games.json");

export function parseSwitch(v: unknown): GameSwitch | null {
  const s = v as { state?: unknown; roomId?: unknown } | null;
  if (s?.state === "off" || s?.state === "all") return { state: s.state };
  if (s?.state === "room" && typeof s.roomId === "string" && /^[\w-]{1,64}$/.test(s.roomId.trim())) {
    return { state: "room", roomId: s.roomId.trim().toLowerCase() };
  }
  return null;
}

export class GameSwitches {
  private readonly all = new Map<string, GameSwitch>();
  /** The file could not be read: everything stays off rather than guessing. */
  private broken = false;

  /** `fallback` is for addons nobody has switched yet: off in production. */
  constructor(
    private readonly fallback: GameSwitch["state"],
    private readonly file = FILE
  ) {
    try {
      const data = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
      for (const [id, v] of Object.entries(data)) this.all.set(id, parseSwitch(v) ?? { state: "off" });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
      this.broken = true;
      console.error("[games] switches unreadable, all community games are off", e);
    }
  }

  get(id: string): GameSwitch {
    return this.all.get(id) ?? { state: this.broken || this.fallback === "room" ? "off" : this.fallback };
  }

  /** Saved before it takes effect: a switch that could not be kept throws and changes nothing. */
  set(id: string, value: GameSwitch): void {
    const next = new Map(this.all).set(id, value);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(Object.fromEntries(next), null, 2));
    fs.renameSync(`${this.file}.tmp`, this.file);
    this.all.set(id, value);
  }

  /** Until the next restart. */
  setUnsaved(id: string, value: GameSwitch): void {
    this.all.set(id, value);
  }

  allows(id: string, roomId: string): boolean {
    const s = this.get(id);
    return s.state === "all" || (s.state === "room" && s.roomId === roomId.toLowerCase());
  }
}
