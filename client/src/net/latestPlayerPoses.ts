type Pose = { address: string; x: number; y: number; z: number; vx: number; vz: number };

/**
 * Put newer server positions (`moveAbort`, `poseHeartbeat`) into the last-known snapshot.
 *
 * A `stateDelta` leaves out the position of players on a walk, so the snapshot keeps the one
 * from before it. Once playback had let go of such a player (a walk cut short), the next
 * snapshot, for anybody in the room, put them back where that walk began until the following
 * heartbeat.
 */
export function withLatestPoses<T extends Pose>(players: T[], poses: readonly Pose[]): T[] {
  const byAddress = new Map(poses.map((p) => [p.address, p]));
  return players.map((player) => {
    const pose = byAddress.get(player.address);
    if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return player;
    const y = Number.isFinite(pose.y) ? pose.y : 0;
    return { ...player, x: pose.x, y, z: pose.z, vx: pose.vx, vz: pose.vz };
  });
}
