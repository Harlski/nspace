import type { Game } from "../game/Game.js";
import type { ServerMessage } from "../net/ws.js";
import type { GameCall } from "../ui/gameCallCards.js";
import type { HallCue, HallGameId } from "./hallTypes.js";
import type { Desk } from "./worlds/ear.js";

export type WorldPanel = "friends" | "homes" | "atlas" | "courses" | "hall";

/** Which of them are open to this player. The server says so on arrival and when a switch changes. */
export type WorldFeatures = Record<WorldPanel, boolean>;
export type WorldFeaturesMsg = { type: "connectedFeatures"; /** Games of the hall that are open to this player. */ hallGames?: HallGameId[] } & WorldFeatures;

export interface WorldHost {
  parent: HTMLElement;
  notices?: HTMLElement;
  game: Game;
  self(): string;
  token(): string;
  send(msg: object): boolean;
  toast(text: string): void;
  join(roomId: string): void;
  follow(address: string): void;
  publicRoom?(id: string): boolean;
  /** What is still missing before this player can open the room to everybody. */
  publicNeeds?(id: string): { n: number; need: number } | null;
  /** Rooms this player owns, for going there to build. */
  ownRooms?(): Array<{ id: string; name: string }>;
  openRooms?(): void;
  /** Where a room gets its name, its code and whether it is public. */
  roomSettings?(id: string): void;
  /** Friends can be asked, invited and chosen for things. */
  friendsOpen?(): boolean;
  /** Missing while homes are closed. */
  readonly visitHome?: ((address: string) => void) | undefined;
  /** Games of the Experience Hall that this player can play. */
  games?(): readonly HallGameId[];
  /** To the experiences that players build. Missing while those are closed. */
  readonly playerMade?: (() => void) | undefined;
  /** They play without an account, and this asks them to sign in. Missing for everybody else. */
  signIn?(): void;
  /** Sounds of a game in the Experience Hall. */
  cue?(what: HallCue): void;
  /** For sounds that a game makes itself. Null while none can be heard. */
  desk?(): Desk | null;
  /** In a game: the music and the notices of Space wait. */
  elsewhere?(yes: boolean): void;
  /** 3, 2, 1, go. `key` is for this one count, and null calls it off. */
  countIn?(key: string, leftMs: number | null): void;
  /** Out of the room of a game, through the banner that this player came in by. `over`: what lies over the room. */
  outOf?(banner: string, over: HTMLCanvasElement | null): void;
  /** The way into a room, or out of it, covers the window. */
  covered?(): boolean;
  /** They are in a room, and see it. Not while they learn the first steps. */
  arrived?(): boolean;
  opened(close: () => void): void;
  closed(): void;
}

export interface WorldController {
  open(): void;
  close(): void;
  /** It was closed to this player: put away what is on screen and what is known. */
  reset(): void;
  dispose(): void;
  receive(msg: ServerMessage): void;
  openPlayer?(address: string): void;
  frame?(now: number): void;
  /** Something covers all of the room, and for a while: it does not have to be drawn. */
  hidesRoom?(): boolean;
  /** Something covers it that goes away by itself once the next room is whole (`roomShown`). */
  covers?(): boolean;
  roomShown?(roomId: string): void;
  /** They are in the middle of a game. */
  playing?(): boolean;
  /** Cards over the heads of players, and what was pressed on one of them. */
  calls?(): GameCall[];
  called?(action: string, id: number): void;
}
