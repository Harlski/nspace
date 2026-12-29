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
import {
  BallKicks,
  BLOCK_PITCH,
  CueLimiter,
  PITCH_STEPS,
  ROUND_BREATH_MS,
  ROUND_CLOSING_MS,
  Wear,
  distanceGain,
  isNight,
  trackForRoom,
} from "./rules.js";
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
  let round: { endsAt: number; timers: ReturnType<typeof setTimeout>[] } | null = null;
  const building = new Wear(8, 0.5, 60_000);
  const mining = new Wear(3, 1, 300_000);
  let knockGain = 1;

  /** `gapMs`: this effect stays silent if it played less than this long ago. */
  function cue(clip: ClipId, gapMs: number, o: { gain?: number; rate?: number; delayMs?: number; key?: string } = {}): void {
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

  /** The same sound again, but never quite the same. */
  const almost = (rate: number): number => rate * (0.98 + Math.random() * 0.04);
  const nextPitch = (): number => PITCH_STEPS[pitch++ % PITCH_STEPS.length]!;

  function chooseTrack(fadeSec: number, arriving = false): void {
    if (!roomId) return;
    const night = sky !== null && isNight(sky.state, performance.now() - sky.atMs);
    engine?.setTrack(trackForRoom(roomId, night), fadeSec, arriving);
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
      chooseTrack(WARP_TOTAL_MS / 1000, true);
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

    /** In the world of a game, which has sounds of its own, or back from there. */
    elsewhere(yes: boolean): void {
      engine?.hold(yes ? "away" : "full");
    },
    /** A move in a community game. */
    gameMove(): void {
      cue("block-place", 120, { rate: nextPitch() });
    },
    gameWon(): void {
      cue("goal", 1500);
    },
    /** A game in the Experience Hall: a new round, the floor falls, and how that went for this player. */
    hall(what: "call" | "fall" | "held" | "fell" | "won" | "step" | "land"): void {
      if (what === "call") cue("countdown-1", 300, { gain: 0.5, rate: 1.2 });
      else if (what === "fall") cue("block-remove", 300, { rate: 0.6 });
      else if (what === "held") cue("block-place", 300, { rate: nextPitch(), delayMs: 180 });
      else if (what === "fell") cue("portal-pull", 300, { rate: 0.7, delayMs: 120 });
      // The results: a tile on a tower or on a head, and a cloud that catches somebody.
      else if (what === "step") cue("block-place", 60, { gain: 0.6, rate: nextPitch() });
      else if (what === "land") cue("ball-kick", 300, { gain: 0.6, rate: 0.7 });
      else cue("goal", 1500);
    },
    /** Rock paper scissors over the heads of players. */
    gameShow(what: "shake" | "open" | "smash" | "snip" | "wrap" | "clash" | "win"): void {
      if (what === "smash" || what === "clash") cue("ball-kick", 200);
      else if (what === "snip" || what === "wrap") cue("block-place", 150, { rate: nextPitch() });
      else if (what === "open") cue("countdown-go", 500);
    },

    /** A block of this player lands, `delayMs` from now. `pitch`: 0 to 2, higher for a high or small block. */
    blockPlaced(pitch: number, delayMs = 0): void {
      const gain = building.next(performance.now());
      cue("block-place", 40, { gain, rate: almost(BLOCK_PITCH[pitch] ?? 1), delayMs });
    },
    /** This player took a block away. */
    blockRemoved(pitch: number): void {
      cue("block-remove", 40, { rate: almost(BLOCK_PITCH[pitch] ?? 1) });
    },
    /** This player knocks on a gold block. Every block they mine in a row is a little quieter. */
    goldKnock(first: boolean, delayMs: number): void {
      if (first) knockGain = 0.7 * mining.next(performance.now());
      cue("gold-knock", 200, { gain: knockGain * (0.9 + Math.random() * 0.2), rate: almost(1), delayMs });
    },
    /** Seconds on the clock of the music, or null while none can be heard. */
    musicAt: () => engine?.musicAt() ?? null,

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

    /** The balls of the room the player comes to, so that the very first kick counts. */
    ballsHere(list: Parameters<BallKicks["update"]>[0]): void {
      kicks.reset();
      kicks.update(list);
    },
    /** Where the balls are now. Returns those that were kicked; a hard kick is louder and deeper. */
    balls(list: Parameters<BallKicks["update"]>[0]): ReturnType<BallKicks["update"]> {
      const kicked = kicks.update(list);
      const me = kicked.length ? opts.selfPosition() : null;
      if (me) {
        const [near] = kicked
          .map(({ x, z, hard }) => ({ hard, gain: distanceGain(Math.hypot(x - me.x, z - me.z)) }))
          .sort((a, b) => b.gain - a.gain);
        const gain = near!.gain * (0.5 + 0.5 * near!.hard);
        if (gain > 0.01) cue("ball-kick", 250, { gain, rate: almost(1.12 - 0.2 * near!.hard) });
      }
      return kicked;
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

    /**
     * The end of a round this player is in. Nothing is added: the music draws back for the last
     * seconds and is silent when time is up, until `roundOver`. Call as often as the server says
     * how long is left.
     */
    roundEndsIn(remainingMs: number): void {
      const endsAt = performance.now() + remainingMs;
      if (round && Math.abs(round.endsAt - endsAt) < 250) return;
      round?.timers.forEach(clearTimeout);
      round = {
        endsAt,
        timers: [
          later(Math.max(0, remainingMs - ROUND_CLOSING_MS), () => engine?.hold("thin")),
          later(remainingMs, () => engine?.hold("silent")),
        ],
      };
    },
    /** `breath`: the result is in, and the music comes back after a moment of silence. */
    roundOver(breath: boolean): void {
      if (!round) return;
      round.timers.forEach(clearTimeout);
      round = null;
      if (breath) engine?.hold("silent");
      later(breath ? ROUND_BREATH_MS : 0, () => {
        if (!round) engine?.hold("full");
      });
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
    /** Off the ground, towards the banner of a game. `near`: 0..1. */
    leapt(near = 1): void {
      cue("ball-kick", 90, { gain: 0.42 * near, rate: almost(0.82) });
    },
    /** Through the picture on the banner, in or out. */
    splashed(near = 1, out = false): void {
      cue("portal-pop", 120, { gain: 0.8 * near, rate: almost(out ? 1.16 : 0.92) });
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
