import type { HallWorldId } from "../../../server/src/hall/catalog.js";
import type { EndScreen, Ending } from "../connected/hallOver.js";
import type { Desk } from "../connected/worlds/ear.js";
import type { Insets } from "../connected/worlds/stage.js";

export type FirstGameId = HallWorldId | "big-bounce";
/** One of the first games with its window, as `firstGame.ts` knows it. */
export type Table = {
  readonly id: FirstGameId;
  readonly root: HTMLElement;
  readonly over: EndScreen;
  /** Another run, or their first one. */
  start(): void;
  /** One picture. True as soon as there is something to see. */
  frame(clock: number): boolean;
  dispose(): void;
};

export type TableHost = {
  parent: HTMLElement;
  me: string;
  /** What the card of the front page leaves of the window. */
  free(): Insets;
  /** Null without sound. */
  sound(): Desk | null;
  ended(points: number, ending: Ending): void;
  leave(): void;
  /** Another game out of its picture, from within one that has no end. */
  other(): HTMLElement | null;
};
/** `behind`: it goes on behind the card first, until it starts. Null when it cannot be shown here. */
export type OpenTable = (host: TableHost, behind: boolean) => Promise<Table | null>;
