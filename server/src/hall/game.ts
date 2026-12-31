/** What a game of the hall has to be able to do. The hall looks after rooms, lines, places and boards. */
import type { HallLayout, Tile } from "./rooms.js";
import type { ColorCallView } from "./colorCall.js";
import type { HallRules } from "./shared/rules.js";

export type HallView = ColorCallView;

/** A tile gets a color, or is gone. */
export type Paint = Tile & { rgb: number | null };

/** What a game can do to its room and to the people in it. */
export type GameHost = {
  /** Change floor outside of the base of the room. */
  paint(tiles: readonly Paint[]): void;
  /** Put a player on a tile at once. They stop walking. */
  put(address: string, at: Tile): void;
  /** The tile a player is on, or null while they are away. */
  tile(address: string): Tile | null;
  /** A free tile outside of the floor for somebody who is out, as close to this one as there is. */
  seat(near: Tile): Tile;
};

export type GameSetup = {
  host: GameHost;
  seed: string;
  /** Against each other, also when only one is left. */
  together: boolean;
  /** The one layout of the day, which everybody gets. */
  daily: boolean;
  /** Alone: the most points they ever had, or null. */
  best: number | null;
  players: readonly string[];
  /** With others: what whoever invited made of it. */
  rules?: HallRules;
};

export type GameResult = {
  address: string;
  /** 1 for whoever won. The same place for people who went out together. */
  place: number;
  points: number;
  /** Where the points are rooms: with fewer of these, one of two equal results is ahead. */
  moves?: number;
  left: boolean;
  /** How far they got, counted along `trail`. */
  steps: number;
  /** Color of the tile they went down with, if there was one. */
  tile: number | null;
};

/** `trail`: a color for every step somebody got past, such as a round. `dropped`: too few were left, so nobody won. */
export type GameOver = { dropped: boolean; results: GameResult[]; trail: number[] };

export interface HallGame {
  /** Everybody may start. Called once, after the countdown. */
  go(now: number): void;
  tick(now: number): void;
  /** Something a player did, for games that do not go by where they walk in the room. */
  act?(address: string, msg: Record<string, unknown>, now: number): void;
  /** Tiles a player reached, in order. */
  walked(address: string, tiles: readonly Tile[], now: number): void;
  /** Gone for good, also in the middle of it. */
  leave(address: string): void;
  /** They have to stay where they are right now. */
  holds(address: string): boolean;
  /** Where to put somebody who starts, or who comes back after losing the connection. */
  spot(address: string): Tile;
  /** `address` null: for a recording. What everybody sees, and nothing that only one player is told. */
  view(address: string | null, now: number): HallView;
  /** Goes up whenever there is something new to tell. */
  readonly version: number;
  /** `gained`: points for what was decided last. */
  standing(): Array<{ address: string; out: boolean; points: number; gained: number }>;
  /** Null while it goes on. */
  readonly over: GameOver | null;
}

export type GameMaker = {
  /** `together`: the floor with room for people beside it, who wait and watch. */
  layout(together: boolean): HallLayout;
  create(setup: GameSetup): HallGame;
};
