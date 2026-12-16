/**
 * Wilds notices: the server sends a key plus params, and the client shows the
 * `wilds.notice.<key>` string in the player's language. `text` (English, built here) is the
 * fallback for clients without the key. Params named `node`, `item`, `itemLower`, `ability`,
 * `gate`, `waystone` and `recipe` carry ids that the client turns into localized names; the
 * English text uses the names passed in `en` (or the node / item / ability tables).
 */
import { ABILITIES, ITEMS, NODES } from "./defs.js";

export const NOTICE_EN = {
  pickAtCamp: "Pick abilities at camp",
  abilityPicked: "{icon} {ability}",
  ownBlocksOnly: "Only your own blocks",
  nodeDepleted: "{node} depleted",
  notYourBag: "Not your bag",
  cantReach: "Can't reach that",
  outOf: "Out of {itemLower}",
  noneToCook: "No {itemLower} to cook",
  bagFull: "Bag full for that item",
  stronger: "✨ You feel stronger",
  gateOpenBagAhead: "{gate} open · bag ahead",
  gateOpened: "{gate} opened",
  waystoneAttuned: "{waystone} attuned",
  summit: "🏔️ Summit conquered",
  standInCamp: "Stand in camp to use it",
  noTravelRanked: "No travel in ranked runs",
  bagFirst: "Get your bag back first",
  zoneNotReached: "Zone not reached yet",
  rankedInMeadow: "Ranked runs start in Meadow",
  rankedStarted: "🏁 Ranked run started",
  rankedAlreadyOn: "Ranked run already on",
  rankedTomorrow: "Next ranked run at 00:00 UTC",
  stackFull: "Stack full",
  cookAtCampfire: "Cook fish at a campfire",
  nothingToEat: "Nothing to eat",
  fullHealth: "Already at full health",
  secondWind: "🌬️ Second Wind!",
  cantAfford: "{recipe}: {cost}",
  cantBuildThere: "Can't build there",
  keepExitClear: "Keep the exit clear",
  keepArrivalClear: "Keep the arrival clear",
  somethingInWay: "Something's in the way",
  bagThere: "A bag is there",
  stepOff: "Step off that tile first",
  someoneThere: "Someone is standing there",
} as const;

export type NoticeKey = keyof typeof NOTICE_EN;
export type NoticeParams = Record<string, string>;

/** A notice ready to send: key, id params for the client, and the English fallback. */
export type Notice = { key: NoticeKey; params?: NoticeParams; en?: NoticeParams };

/** English text for a notice. Ids in `params` resolve through the tables unless `en` names them. */
export function noticeText(key: NoticeKey, params: NoticeParams = {}, en: NoticeParams = {}): string {
  return NOTICE_EN[key].replace(/\{(\w+)\}/g, (_, name: string) => {
    if (en[name] !== undefined) return en[name];
    const v = params[name] ?? "";
    if (name === "node") return NODES[v as keyof typeof NODES]?.name ?? v;
    if (name === "item") return ITEMS[v as keyof typeof ITEMS]?.name ?? v;
    if (name === "itemLower") return (ITEMS[v as keyof typeof ITEMS]?.name ?? v).toLowerCase();
    if (name === "ability") return ABILITIES[v as keyof typeof ABILITIES]?.name ?? v;
    return v;
  });
}

/** Notes shown over a node or bag when a gather yields nothing (`wildsGain.noteKey`). */
export const GAIN_NOTE_EN = {
  nothingBit: "Nothing bit",
  nothing: "Nothing",
  recovered: "Recovered",
} as const;
export type GainNoteKey = keyof typeof GAIN_NOTE_EN;
