/**
 * Music and sound effects. The rest of the game only says what happened; which sound that makes,
 * how often and how loud is decided here. Nothing in here may ever stop the game.
 */
import { skyPreviewOverride, type DayNightState } from "../dayNight/sky.js";
import { DIE_KNOCKS, type DieWire } from "../dice/die.js";
import { normalizeRoomId } from "../game/roomLayouts.js";
import { WARP_TOTAL_MS } from "../game/roomWarp.js";
import { SoundEngine, type ClipId } from "./engine.js";
import type { SoundSample } from "./feedbackCatalog.js";
import { BallKicks, CueLimiter, PITCH_STEPS, distanceGain, isNight, trackForRoom } from "./rules.js";
import { getSoundSettings, onSoundSettings } from "./settings.js";

const COUNTDOWN: readonly (readonly [msLeft: number, clip: ClipId])[] = [
  [3000, "countdown-3"],
  [2000, "countdown-2"],
  [1000, "countdown-1"],
  [0, "countdown-go"],
];
const GESTURES = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
/** The sky turns slowly, and so does the music with it. */
const DUSK_FADE_SEC = 6;
const PLACED_WAIT_MS = 2000;

export type GameSound = ReturnType<typeof mountGameSound>;

export function mountGameSound(opts: {
  selfPosition: () => { x: number; z: number } | null;
  /** Stream observers run unattended: no sound. */
  muted: boolean;
}) {
  const engine = opts.muted || typeof AudioContext === "undefined" ? null : new SoundEngine(getSoundSettings());
  const limiter = new CueLimiter();
  const kicks = new BallKicks();
  const skyOverride = skyPreviewOverride(location.search);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let roomId = "";
  let ringDue = false;
  let sky: { state: DayNightState; atMs: number } | null = null;
  let pitch = 0;
  let countdown: { key: string; endsAt: number; timers: ReturnType<typeof setTimeout>[] } | null = null;
  /** Blocks this player asked for, waiting for the server to place them. */
  let placed: { x: number; z: number; atMs: number }[] = [];

  /** `gapMs`: this effect stays silent if it played less than this long ago. */
  function cue(clip: ClipId, gapMs: number, o: { gain?: number; rate?: number; key?: string } = {}): void {
    if (!engine || !limiter.allow(o.key ?? clip, gapMs, performance.now())) return;
    void engine.play(clip, o);
  }

  function later(ms: number, fn: () => void): ReturnType<typeof setTimeout> {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  const nextPitch = (): number => PITCH_STEPS[pitch++ % PITCH_STEPS.length]!;

  function chooseTrack(fadeSec: number): void {
    if (!roomId) return;
    const night = sky !== null && isNight(sky.state, performance.now() - sky.atMs);
    engine?.setTrack(trackForRoom(roomId, night), fadeSec);
  }

  /** `undefined` = a room without day and night. */
  function setSky(state: DayNightState | null | undefined): void {
    const shown = state === undefined ? null : skyOverride === undefined ? state : skyOverride;
    sky = shown && { state: shown, atMs: performance.now() };
  }

  const onGesture = (): void => {
    try {
      engine?.unlock();
    } catch (e) {
      console.warn("[sound] off", e);
      unlisten();
    }
  };
  const onVisibility = (): void => engine?.setHidden(document.hidden);
  function unlisten(): void {
    for (const g of GESTURES) window.removeEventListener(g, onGesture, true);
  }
  let offSettings = (): void => {};
  let skyTimer: ReturnType<typeof setInterval> | undefined;
  if (engine) {
    // Stay on: a phone call or another app can pause the sound, and the next tap brings it back.
    for (const g of GESTURES) window.addEventListener(g, onGesture, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    offSettings = onSoundSettings((s) => engine.applySettings(s));
    skyTimer = setInterval(() => chooseTrack(DUSK_FADE_SEC), 5000);
    // The press on Enter was a gesture already.
    if (navigator.userActivation?.hasBeenActive) onGesture();
  }

  return {
    /** On the way to a room: its music can load behind the portal. */
    headingTo(id: string): void {
      if (id) engine?.prepareTrack(trackForRoom(id, false));
    },
    /** The new room starts to show. */
    roomShown(id: string, dayNight: DayNightState | null | undefined): void {
      const next = normalizeRoomId(id);
      ringDue = roomId !== "" && next !== roomId;
      roomId = next;
      setSky(dayNight);
      kicks.reset();
      chooseTrack(WARP_TOTAL_MS / 1000);
    },
    /** The blocks of the new room start to grow in. */
    roomGrowsIn(): void {
      if (!ringDue) return;
      ringDue = false;
      cue("room-warp", 500);
    },
    skyChanged(state: DayNightState | null): void {
      setSky(state);
      chooseTrack(DUSK_FADE_SEC);
    },

    nimReceived(delayMs = 0): void {
      later(delayMs, () => cue("nim-received", 300));
    },
    achievement(): void {
      cue("achievement", 3000);
    },
    whisper(from: string): void {
      cue("whisper", 3000, { key: `whisper:${from}` });
    },
    goal(): void {
      cue("goal", 1500);
    },
    mosquitoPassed(): void {
      cue("mosquito-pass", 300);
    },

    /** A move in a community game. */
    gameMove(): void {
      cue("block-place", 120, { rate: nextPitch() });
    },
    gameWon(): void {
      cue("goal", 1500);
    },
    /** Rock paper scissors over the heads of players. */
    gameShow(what: "shake" | "open" | "smash" | "snip" | "wrap" | "clash" | "win"): void {
      if (what === "smash" || what === "clash") cue("ball-kick", 200);
      else if (what === "snip" || what === "wrap") cue("block-place", 150, { rate: nextPitch() });
      else if (what === "open") cue("countdown-go", 500);
    },

    /** This player asked for a block; it sounds once the server has placed it. */
    blockAsked(x: number, z: number): void {
      const now = performance.now();
      placed = placed.filter((p) => now - p.atMs < PLACED_WAIT_MS);
      placed.push({ x, z, atMs: now });
    },
    blocksAdded(tiles: readonly { x: number; z: number }[] | undefined): void {
      if (!placed.length || !tiles?.length) return;
      const now = performance.now();
      const i = placed.findIndex(
        (p) => now - p.atMs < PLACED_WAIT_MS && tiles.some((t) => t.x === p.x && t.z === p.z)
      );
      if (i < 0) return;
      placed.splice(i, 1);
      cue("block-place", 200, { rate: nextPitch() });
    },

    /** Knocks on the floor with every hop, quieter with distance. */
    diceRolled(tiles: readonly { x: number; z: number; die?: DieWire }[] | undefined): void {
      const me = tiles?.length ? opts.selfPosition() : null;
      if (!me) return;
      for (const { x, z, die } of tiles!) {
        const ms = die?.roll?.from?.ms;
        const gain = distanceGain(Math.hypot(x - me.x, z - me.z)) * 0.7;
        if (!ms || gain < 0.01) continue;
        DIE_KNOCKS.forEach((at, i) =>
          later(at * ms, () =>
            cue("block-place", 60, { key: "die", gain: gain / (i + 1), rate: (1.4 + i * 0.15) * nextPitch() })
          )
        );
      }
    },

    balls(list: Parameters<BallKicks["update"]>[0]): void {
      const kicked = kicks.update(list);
      const me = kicked.length ? opts.selfPosition() : null;
      if (!me) return;
      const nearest = Math.min(...kicked.map((b) => Math.hypot(b.x - me.x, b.z - me.z)));
      const gain = distanceGain(nearest);
      if (gain > 0.01) cue("ball-kick", 250, { gain, rate: nextPitch() });
    },

    /** 3, 2, 1, go: call as often as the server says how long is left. */
    countdown(key: string, remainingMs: number): void {
      const endsAt = performance.now() + remainingMs;
      if (countdown?.key === key && Math.abs(countdown.endsAt - endsAt) < 250) return;
      countdown?.timers.forEach(clearTimeout);
      countdown = {
        key,
        endsAt,
        timers: COUNTDOWN.filter(([left]) => remainingMs - left > -50).map(([left, clip]) =>
          later(Math.max(0, remainingMs - left), () => cue(clip, 500))
        ),
      };
    },
    /** Called off. In the last moment it is simply over, and "go" still sounds. */
    countdownOff(key: string): void {
      if (countdown?.key !== key || countdown.endsAt - performance.now() < 400) return;
      countdown.timers.forEach(clearTimeout);
      countdown = null;
    },

    /** An attack is coming down on these tiles. */
    wildsWarning(tiles: readonly (readonly [number, number])[]): void {
      const me = opts.selfPosition();
      if (!me) return;
      const x = Math.round(me.x);
      const z = Math.round(me.z);
      if (tiles.some((t) => t[0] === x && t[1] === z)) cue("wilds-warning", 400);
    },
    wildsHit(): void {
      cue("wilds-hit", 150, { rate: nextPitch() });
    },
    wildsLevelUp(): void {
      cue("level-up", 500);
    },
    /** Stuck in the portal on the way out of the Overspace. `force` 0..1: harder is louder and higher. */
    portalPull(force: number): void {
      cue("portal-pull", 200, { gain: 0.35 + 0.65 * force, rate: 0.82 + 0.3 * force });
    },
    portalPop(): void {
      cue("portal-pop", 500);
    },
    /** Out of the sky and onto the ground. */
    landed(): void {
      cue("block-place", 200, { rate: 0.7 });
    },

    /** Sound window: hear a sound to judge it. Null without audio. */
    preview: (sample: SoundSample, onEnd: () => void) => engine?.preview(sample, onEnd) ?? null,

    /** Dev console: `__nspaceDev.sound.try("goal")`. */
    try: (clip: ClipId) => engine?.play(clip),
    status: () => engine?.status(),

    destroy(): void {
      unlisten();
      document.removeEventListener("visibilitychange", onVisibility);
      offSettings();
      clearInterval(skyTimer);
      timers.forEach(clearTimeout);
      timers.clear();
      engine?.dispose();
    },
  };
}
