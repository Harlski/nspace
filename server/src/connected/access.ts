/**
 * Who friends, homes, experiences, the World map and the Experience Hall are open to. Each has its own switch in `/admin/settings`.
 *
 * Closing one stops everything new about it. It never undoes what somebody chose to protect: a
 * player who hides stays hidden, and a private home still does not open by its code.
 */
import { getConnectedModeSetting, type ConnectedModeKey } from "../adminRuntimeSettingsStore.js";
import { isAdmin } from "../config.js";
import { HALL_GAMES, hallGameSwitch, type HallGameId } from "../hall/catalog.js";

export type ConnectedFeature = "friends" | "homes" | "courses" | "atlas" | "hall";

const KEYS: Record<ConnectedFeature, ConnectedModeKey> = {
  friends: "friendsMode",
  homes: "homesMode",
  courses: "coursesMode",
  atlas: "atlasMode",
  hall: "hallMode",
};

function allowed(key: ConnectedModeKey, address: string): boolean {
  const mode = getConnectedModeSetting(key);
  return mode === "on" || (mode === "admin" && isAdmin(address));
}

/** The Experience Hall also needs a game that is open. */
export function featureOpen(feature: ConnectedFeature, address: string): boolean {
  return allowed(KEYS[feature], address) && (feature !== "hall" || HALL_GAMES.some((g) => allowed(hallGameSwitch(g.id), address)));
}

/** Whether this player can play this game of the Experience Hall. */
export function hallGameOpen(game: HallGameId, address: string): boolean {
  return allowed(KEYS.hall, address) && allowed(hallGameSwitch(game), address);
}

/** Its doorway stands while everybody who comes into the hall can play it. */
export function hallDoorwayStands(game: HallGameId): boolean {
  const mode = getConnectedModeSetting(hallGameSwitch(game));
  return mode === "on" || (mode === "admin" && getConnectedModeSetting(KEYS.hall) === "admin");
}

/** Tells a client which of them to show. Sent on arrival and whenever a switch changes. */
export type ConnectedFeaturesMessage = { type: "connectedFeatures"; /** Games of the hall that are open to them: these can be behind a banner. */ hallGames: HallGameId[] } & Record<ConnectedFeature, boolean>;

export function featuresFor(address: string): ConnectedFeaturesMessage {
  return {
    type: "connectedFeatures",
    friends: featureOpen("friends", address),
    homes: featureOpen("homes", address),
    courses: featureOpen("courses", address),
    atlas: featureOpen("atlas", address),
    hall: featureOpen("hall", address),
    hallGames: HALL_GAMES.filter((g) => hallGameOpen(g.id, address)).map((g) => g.id),
  };
}
