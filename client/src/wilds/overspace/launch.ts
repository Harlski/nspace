/**
 * Leaving the Overspace: the portal comes down over you and pulls you in, you get stuck, it shakes
 * harder with each pull, everything goes still for a moment, and then you come free and shoot into
 * the sky.
 *
 * Plain numbers over time, no drawing. `k` runs 0..1 over the time the server gives the launch.
 */

/** When each part begins or ends, as parts of the whole. */
export const LAUNCH = {
  /** The portal has come down over the player. */
  down: 0.06,
  /** Pulled in as far as they fit. */
  jam: 0.13,
  /** The pulls that do not work, each harder than the last. */
  pulls: [
    { from: 0.15, to: 0.27, force: 0.35 },
    { from: 0.32, to: 0.46, force: 0.65 },
    { from: 0.5, to: 0.67, force: 1 },
  ],
  /** Free. */
  pop: 0.7,
  /** The view starts to close. */
  veil: 0.91,
} as const;

/** How far over the ground the portal hangs while nobody uses it. */
export const PORTAL_REST = 1.75;
/** Height of the stuck player's middle over the ground. */
export const JAM_Y = 1.55;
/** How far up the view follows. */
export const CLIMB = 78;

export type LaunchPose = {
  /** Height of the portal's mouth over its lowest point. */
  mouthY: number;
  /** Height of the player's middle over the ground. */
  riderY: number;
  /** Stretch: below 1 wide and flat, above 1 long and thin. */
  stretch: number;
  /** 0..1: how hard the portal shakes. */
  shake: number;
  /** 0..1: how hard it pulls (light rushing up the portal). */
  pull: number;
  /** 0..1: how tight the player sits in the portal. */
  grip: number;
  /** How far the view has gone up with the player. */
  climb: number;
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const span = (k: number, from: number, to: number): number => clamp01((k - from) / (to - from));

/** 0..1..0 over a pull: it builds up, holds and gives out quickly. */
function pullAt(k: number): number {
  for (const p of LAUNCH.pulls) {
    if (k < p.from || k > p.to) continue;
    const t = span(k, p.from, p.to);
    return p.force * smooth(t / 0.35) * (1 - smooth((t - 0.86) / 0.14));
  }
  return 0;
}

export function launchPose(k: number, standY: number, calm = false): LaunchPose {
  const pose: LaunchPose = { mouthY: 0, riderY: standY, stretch: 1, shake: 0, pull: 0, grip: 0, climb: 0 };
  if (k < LAUNCH.down) {
    pose.mouthY = PORTAL_REST * (1 - smooth(k / LAUNCH.down));
    return pose;
  }
  if (calm) {
    // Reduced motion: one slow, steady ride up the portal and out of view.
    const t = smooth(span(k, LAUNCH.down, LAUNCH.veil));
    pose.riderY = standY + t * 9;
    pose.pull = 0.3;
    pose.grip = 1;
    return pose;
  }
  if (k < LAUNCH.jam) {
    // In with a jerk, and squashed against the narrow part.
    const t = span(k, LAUNCH.down, LAUNCH.jam);
    const jerk = 1 - (1 - t) ** 3;
    pose.riderY = standY + (JAM_Y - standY) * jerk;
    pose.stretch = 1 + 0.35 * Math.sin(t * Math.PI) - 0.18 * smooth((t - 0.7) / 0.3);
    pose.pull = 1 - t;
    pose.shake = 0.25 * smooth((t - 0.7) / 0.3);
    pose.grip = smooth(t * 1.6);
    return pose;
  }
  pose.grip = 1;
  if (k < LAUNCH.pop) {
    const pull = pullAt(k);
    const last = LAUNCH.pulls[LAUNCH.pulls.length - 1]!;
    // Up a little with every pull, and most of it lost again.
    const slack = LAUNCH.pulls.reduce((n, p) => n + (k > p.to ? 0.06 * p.force : 0), 0);
    const hush = span(k, last.to, LAUNCH.pop);
    pose.riderY = JAM_Y + slack + 0.34 * pull - 0.12 * hush;
    pose.stretch = 0.82 + 0.3 * pull - 0.14 * hush;
    pose.shake = pull;
    pose.pull = pull;
    return pose;
  }
  const u = span(k, LAUNCH.pop, 1);
  // The view is left behind at first, then catches up and travels along.
  pose.climb = CLIMB * span(u, 0.07, 1) ** 1.7;
  const ahead = 13 * smooth(u / 0.11) * (1 - smooth((u - 0.2) / 0.4)) + 1.2 * smooth((u - 0.2) / 0.4);
  pose.riderY = JAM_Y + pose.climb + ahead;
  pose.stretch = 1.6 - 0.35 * smooth(u / 0.7);
  pose.shake = 0.9 * Math.exp(-u * 9);
  pose.pull = 1 - smooth(u / 0.25);
  pose.grip = 1 - smooth(u / 0.02);
  return pose;
}

/** How long coming down in the Meadow takes. */
export const LANDING_MS = 900;

/** Falling back in: `k` 0..1 over {@link LANDING_MS}. Down fast, flat for a moment, up again. */
export function landingPose(k: number, standY: number): { y: number; stretch: number; touched: boolean } {
  const touch = 0.55;
  if (k < touch) {
    const t = k / touch;
    return { y: standY + 15 * (1 - t * t), stretch: 1.4, touched: false };
  }
  const t = span(k, touch, 1);
  const squash = Math.exp(-t * 4) * Math.cos(t * Math.PI * 3);
  const stretch = 1 - 0.45 * squash;
  // Squashed on the ground, not into it.
  return { y: standY * Math.min(1, stretch), stretch, touched: true };
}
