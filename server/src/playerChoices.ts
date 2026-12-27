/**
 * What a player chose about their name and their messages: whether an AI service may get them
 * (yes until they say no) and whether they may appear in videos (no until they say yes).
 */
import { asMap, jsonStore } from "./replay/jsonStore.js";

export type PlayerChoices = {
  /** Name and messages never go to an AI service. */
  noAi: boolean;
  /** Name, identicon and messages may be shown in videos we publish. */
  inVideos: boolean;
};

type Row = Partial<PlayerChoices> & { at: number };

const store = jsonStore("player-choices.json", "PLAYER_CHOICES_STORE_FILE", (raw) => ({ choices: asMap<Row>(raw.choices) }));

function key(wallet: string): string {
  return wallet.replace(/\s+/g, "").toUpperCase();
}

const isGuest = (wallet: string): boolean => /^guest:/i.test(wallet.trim());

export function playerChoices(wallet: string): PlayerChoices {
  // A guest has no place to choose, so nothing of theirs is handed on.
  if (isGuest(wallet)) return { noAi: true, inVideos: false };
  const row = store.read().choices[key(wallet)];
  return { noAi: row?.noAi === true, inVideos: row?.inVideos === true };
}

export function setPlayerChoices(wallet: string, change: Partial<PlayerChoices>): PlayerChoices {
  if (isGuest(wallet)) return playerChoices(wallet);
  store.change(({ choices }) => {
    const row: Row = { ...choices[key(wallet)], at: Date.now() };
    for (const k of ["noAi", "inVideos"] as const) {
      if (typeof change[k] !== "boolean") continue;
      if (change[k]) row[k] = true;
      else delete row[k];
    }
    choices[key(wallet)] = row;
  });
  return playerChoices(wallet);
}

/** Everybody whose name and messages must not reach an AI service. */
export function walletsWithoutAi(): string[] {
  return Object.entries(store.read().choices)
    .filter(([, row]) => row.noAi === true)
    .map(([wallet]) => wallet);
}
