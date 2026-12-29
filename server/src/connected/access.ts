/**
 * Who friends, homes, experiences and the World map are open to. Each has its own switch in `/admin/settings`.
 *
 * Closing one stops everything new about it. It never undoes what somebody chose to protect: a
 * player who hides stays hidden, and a private home still does not open by its code.
 */
import { getConnectedModeSetting, type ConnectedModeKey } from "../adminRuntimeSettingsStore.js";
import { isAdmin } from "../config.js";

export type ConnectedFeature = "friends" | "homes" | "courses" | "atlas";

const KEYS: Record<ConnectedFeature, ConnectedModeKey> = {
  friends: "friendsMode",
  homes: "homesMode",
  courses: "coursesMode",
  atlas: "atlasMode",
};

export function featureOpen(feature: ConnectedFeature, address: string): boolean {
  const mode = getConnectedModeSetting(KEYS[feature]);
  return mode === "on" || (mode === "admin" && isAdmin(address));
}

/** Tells a client which of them to show. Sent on arrival and whenever a switch changes. */
export type ConnectedFeaturesMessage = { type: "connectedFeatures" } & Record<ConnectedFeature, boolean>;

export function featuresFor(address: string): ConnectedFeaturesMessage {
  return {
    type: "connectedFeatures",
    friends: featureOpen("friends", address),
    homes: featureOpen("homes", address),
    courses: featureOpen("courses", address),
    atlas: featureOpen("atlas", address),
  };
}
