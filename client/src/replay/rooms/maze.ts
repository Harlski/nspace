import type { Game } from "../../game/Game.js";
import type { Scene } from "../scenes.js";
import { countdown, type Line, type RoomPart } from "./part.js";

/** The maze on the Canvas: whose tiles are whose, and how long there is. */
export class MazePart implements RoomPart {
  private claims = new Map<string, string>();
  private drawn = new Map<string, string>();
  private ends = 0;
  private starts: { text: string; until: number } | null = null;
  private roomId = "";

  constructor(private readonly game: Game) {}

  clear({ world: { roomId } }: Scene): void {
    // The game takes the tiles away with the room.
    if (roomId !== this.roomId) this.drawn.clear();
    this.roomId = roomId;
    this.claims = new Map();
    this.ends = 0;
    this.starts = null;
  }

  take(m: Line, at: number): void {
    if (m.type === "canvasClaims") {
      this.claims = new Map((m.claims as { x: number; z: number; address: string }[]).map((c) => [`${c.x},${c.z}`, c.address]));
    } else if (m.type === "canvasClaim") {
      if (m.address) this.claims.set(`${m.x},${m.z}`, String(m.address));
      else if (m.x === -1 && m.z === -1) this.claims.clear();
      else this.claims.delete(`${m.x},${m.z}`);
    } else if (m.type === "canvasTimer") {
      this.ends = at + Number(m.timeRemaining);
      this.starts = null;
    } else if (m.type === "canvasCountdown") this.starts = { text: String(m.text), until: at + Number(m.msRemaining) };
  }

  draw(): void {
    const { claims, drawn } = this;
    const tile = (key: string): [number, number] => key.split(",").map(Number) as [number, number];
    if (claims.size === 0 && drawn.size > 0) this.game.clearAllCanvasClaims();
    else {
      for (const key of drawn.keys()) if (!claims.has(key)) this.game.applyCanvasClaim(...tile(key), "");
      for (const [key, address] of claims) if (drawn.get(key) !== address) this.game.applyCanvasClaim(...tile(key), address);
    }
    this.drawn = new Map(claims);
  }

  board(t: number): string {
    if (this.starts && t < this.starts.until) return this.starts.text;
    return this.ends > t ? `Maze · ${countdown(this.ends - t)}` : "";
  }
}
