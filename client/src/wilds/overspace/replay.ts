/**
 * The attack that knocked the player out, again and again: wind-up, blow, down. Plain numbers over
 * time, no drawing.
 */
export const REPLAY = {
  /** Everybody on their feet, nothing happening yet. */
  restMs: 800,
  /** The player lies there after the last blow. */
  downMs: 3000,
  /** The player leaves the picture, to stand there again in the next round. */
  fadeMs: 400,
} as const;

/** Wind-ups run at their own speed, unless that is too short to see or too long to wait for. */
const paced = (ms: number): number => Math.min(1400, Math.max(650, ms));

export type ReplayPose = {
  /** The stage that is winding up; -1 between attacks. */
  stage: number;
  /** 0..1 through that wind-up. */
  windup: number;
  /** For each stage: how long ago its blow landed; -1 before that. */
  sinceHit: number[];
  /** How long the player has been down; -1 while they stand. */
  down: number;
  /** 0..1: how much of the player is there. */
  there: number;
};

export function replayLength(strikes: readonly { windupMs: number }[]): number {
  return REPLAY.restMs + strikes.reduce((n, s) => n + paced(s.windupMs), 0) + REPLAY.downMs;
}

export function replayAt(ms: number, strikes: readonly { windupMs: number }[]): ReplayPose {
  const length = replayLength(strikes);
  const t = ((ms % length) + length) % length;
  const pose: ReplayPose = {
    stage: -1,
    windup: 0,
    sinceHit: strikes.map(() => -1),
    down: -1,
    there: Math.min(1, t / REPLAY.fadeMs, (length - t) / REPLAY.fadeMs),
  };
  let from: number = REPLAY.restMs;
  strikes.forEach((s, i) => {
    const lands = from + paced(s.windupMs);
    if (t >= lands) pose.sinceHit[i] = t - lands;
    else if (t >= from) {
      pose.stage = i;
      pose.windup = (t - from) / (lands - from);
    }
    from = lands;
  });
  if (strikes.length > 0) pose.down = pose.sinceHit[strikes.length - 1]!;
  return pose;
}
