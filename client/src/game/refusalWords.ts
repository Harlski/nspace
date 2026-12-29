/** What the player's own avatar says (message key) when the server refuses a build action. */
export const REFUSAL_WORDS: ReadonlyMap<string, string> = new Map([
  ["place_too_fast", "refused.tooFast"],
  ["place_player", "refused.player"],
  ["place_own_tile", "refused.ownTile"],
  ["place_player_walks", "refused.playerWalks"],
  ["place_own_walk", "refused.ownWalk"],
  ["place_too_far", "refused.tooFar"],
  ["place_blocked", "refused.here"],
  ["object_locked", "refused.locked"],
  ["undo_changed", "build.undo.changed"],
  ["undo_gone", "build.undo.never"],
  ["undo_no_right", "refused.room"],
  ["undo_not_here", "refused.here"],
  ["undo_no_floor", "refused.here"],
  ["ball_place_forbidden", "refused.room"],
  ["ball_place_blocked", "refused.here"],
  ["ball_limit_reached", "refused.balls"],
]);
