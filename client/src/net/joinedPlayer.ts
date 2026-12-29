/**
 * Add the player from `playerJoined` to the ones in the room, once. The room may know them
 * already: a `stateDelta` comes first when they unlock an achievement as they arrive.
 */
export function withJoinedPlayer<
  T extends { address: string; y: number; vx: number; vz: number },
>(players: readonly T[], joined: T): T[] {
  return [
    ...players.filter((p) => p.address !== joined.address),
    { ...joined, y: Number.isFinite(joined.y) ? joined.y : 0, vx: 0, vz: 0 },
  ];
}
