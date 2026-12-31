/**
 * One run as it went, to be looked at again: what a Room Recording would keep of it (`kept.ts`), and beside it
 * where people walked, for a game on the floor of a room. It is there while they play and is thrown away
 * afterwards, unless the run was one of the best (`HallStore.keepReplay`).
 */
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import type { KeptLine } from "./kept.js";
import type { Tile } from "./rooms.js";

/** `put`: at once, and not on foot. */
export type WalkLine = { type: "hallWalk"; address: string; to: Tile[]; put?: true };
export type TapeLine = KeptLine | WalkLine;

/** So much of it at most, before it is packed. Longer than anybody plays. */
const MOST = 4_000_000;

export class Tape {
  private lines: string[] | null = [];
  private size = 0;

  constructor(private readonly from: number) {}

  put(line: TapeLine, now: number): void {
    if (!this.lines) return;
    const said = JSON.stringify([now - this.from, line]);
    this.size += said.length;
    // Half a run is worth nothing.
    if (this.size > MOST) this.lines = null;
    else this.lines.push(said);
  }

  /** All of it in one piece, or null when it was too long. */
  async pack(): Promise<Buffer | null> {
    const { lines } = this;
    this.lines = null;
    return lines?.length ? pack(`[${lines.join(",")}]`) : null;
  }
}

const pack = promisify<string, Buffer>(gzip);
const unpack = promisify<Buffer, Buffer>(gunzip);
export const readTape = async (tape: Buffer): Promise<Array<[ms: number, line: TapeLine]>> => JSON.parse((await unpack(tape)).toString("utf8")) as Array<[number, TapeLine]>;
