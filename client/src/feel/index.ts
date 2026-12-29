/**
 * How the game answers what you do: blocks land and leave, a gold block takes knocks, and the room
 * answers when several people react together. Only drawing and sound. The server has decided before
 * anything here is shown, and an error in here ends these extras, never the game.
 */
import { prefersReducedMotion, type Game } from "../game/Game.js";
import { isOverspaceRoomId } from "../wilds/overspace/layout.js";
import { isWildsRoomId } from "../wilds/types.js";
import type { GameSound } from "../sound/index.js";
import { BEAT_MS } from "../sound/rules.js";
import { BlockMotion, FALL_MS } from "./blocks.js";
import { BallAnswers, type Kick } from "./ball.js";
import { Bodies } from "./bodies.js";
import { BuildLight } from "./finish.js";
import { RoomLike } from "./like.js";
import { Mining, type Claim } from "./mining.js";
import { Reactions } from "./reactions.js";
import { RoomWave } from "./roomWave.js";

/** How long an own edit waits for the server's answer. */
const ASKED_MS = 2000;
/** More blocks than this at once is one big change (a stamp, a cleared room), not many small ones. */
const MANY_BLOCKS = 8;
/** An achievement waits this long after a payout or a block, so that each is seen on its own. */
const AFTER_PAID_MS = 1700;
const AFTER_BUILT_MS = 900;
const WAIT_AT_MOST_MS = 6000;
/** Both hop once the answering wave has been seen. */
const ANSWERED_MS = 450;

type Tile = { x: number; z: number; y?: number; half?: boolean; quarter?: boolean; die?: unknown };

export type Feel = ReturnType<typeof mountFeel>;

export function mountFeel(game: Game, sound: GameSound, me: () => string) {
  const still = prefersReducedMotion;
  const bodies = new Bodies(game);
  const blocks = new BlockMotion(game);
  const wave = new RoomWave(game);
  const mining = new Mining(game, bodies, sound, me, still);
  const reactions = new Reactions();
  const ball = new BallAnswers(game);
  const buildLight = new BuildLight(game);
  const like = new RoomLike(game, still, (x, z) => wave.start(x, z));
  const asked: { x: number; z: number; atMs: number }[] = [];
  const removing = new Map<string, number>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let room = "";
  let paidAt = -Infinity;
  let builtAt = -Infinity;
  let off = false;

  function clear(): void {
    mining.clear();
    blocks.clear();
    wave.clear();
    like.clear();
    ball.clear();
    buildLight.clear();
    bodies.clear();
    asked.length = 0;
    removing.clear();
  }

  function safe(what: () => void): void {
    if (off) return;
    try {
      what();
    } catch (e) {
      console.warn("[feel] off after an error", e);
      off = true;
      try {
        clear();
      } catch {
        /* it is off anyway */
      }
    }
  }

  function later(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  }

  const musicMs = (nowMs: number): number => {
    const at = sound.musicAt();
    return at === null ? nowMs : at * 1000;
  };

  const unhook = game.addFrameHook((dtSec, nowMs) => {
    let busy = false;
    safe(() => {
      if (room !== game.getRoomId()) {
        room = game.getRoomId();
        clear();
      }
      const parts = [
        bodies.update(Math.min(dtSec, 0.05), nowMs, musicMs(nowMs)),
        blocks.update(nowMs),
        mining.update(nowMs),
        like.update(nowMs),
        ball.update(nowMs),
        wave.update(nowMs),
        buildLight.update(nowMs),
      ];
      busy = parts.includes(true);
    });
    return busy;
  });

  /** The higher or the smaller a block, the higher its sound. */
  const pitchOf = (t: { half?: boolean; quarter?: boolean } | null, y: number): number =>
    Math.min(2, y + (t?.quarter ? 2 : t?.half ? 1 : 0));

  function leaving(keys: readonly string[], nowMs: number): void {
    for (const key of keys) {
      const own = nowMs - (removing.get(key) ?? -Infinity) < ASKED_MS;
      removing.delete(key);
      const [x, z, y = 0] = key.split(",").map(Number) as [number, number, number?];
      const block = game.getPlacedAt(x, z, y);
      if (!block) continue;
      if (own) {
        builtAt = nowMs;
        buildLight.removed(key, nowMs);
        sound.blockRemoved(pitchOf(block, y));
      }
      // A die nobody took away has rolled on.
      if (!still() && (own || !block.die)) blocks.leave(key);
    }
  }

  function arrived(tiles: readonly Tile[], nowMs: number): void {
    for (const t of tiles) {
      const y = t.y ?? 0;
      const i = asked.findIndex((a) => a.x === t.x && a.z === t.z && nowMs - a.atMs < ASKED_MS);
      if (i >= 0) {
        asked.splice(i, 1);
        builtAt = nowMs;
        if (!still()) buildLight.placed(`${t.x},${t.z},${y}`, nowMs);
        sound.blockPlaced(pitchOf(t, y), still() ? 0 : FALL_MS);
      }
      // A die that rolls arrives in its own way.
      if (!still() && !t.die) blocks.arrive(`${t.x},${t.z},${y}`, i >= 0);
    }
  }

  return {
    /** The player asked for a block here. It lands, and sounds, when it is in the world. */
    askedBlock(x: number, z: number): void {
      const now = performance.now();
      while (asked.length && now - asked[0]!.atMs > ASKED_MS) asked.shift();
      asked.push({ x, z, atMs: now });
    },
    /** The player asked to take this block away. */
    askedRemoval(x: number, z: number, y: number): void {
      removing.set(`${x},${z},${y}`, performance.now());
    },
    /** Call before blocks change, and what it returns once they have. */
    blocksChange(add: readonly Tile[] = [], remove: readonly string[] = []): () => void {
      const now = performance.now();
      let fresh: readonly Tile[] = [];
      safe(() => {
        fresh = add.filter((t) => !game.getPlacedAt(t.x, t.z, t.y ?? 0));
        const replaced = new Set(add.map((t) => `${t.x},${t.z},${t.y ?? 0}`));
        const gone = remove.filter((k) => !replaced.has(k));
        if (gone.length <= MANY_BLOCKS) leaving(gone, now);
      });
      return () => {
        if (fresh.length <= MANY_BLOCKS) safe(() => arrived(fresh, now));
      };
    },

    /** Every frame while the player stands at a gold block and claims it. */
    mining: (claim: Claim): void => safe(() => mining.progress(claim)),
    miningStopped: (): void => safe(() => mining.stop()),
    /** The server has paid for the block. */
    paid(): void {
      paidAt = performance.now();
      safe(() => mining.stop(true));
    },

    /** Somebody in the room reacted with an emoji. */
    reacted(address: string): void {
      safe(() => {
        // In the Wilds the fight moves the identicons.
        if (still() || isWildsRoomId(room) || isOverspaceRoomId(room)) return;
        bodies.hop(address);
        game.requestRenderFor(300);
        const now = performance.now();
        const group = reactions.add(address, now);
        const at = group?.map((a) => game.getAvatarWorldPosition(a)).filter((p) => p !== null) ?? [];
        if (!at.length) return;
        const mid = (axis: "x" | "z"): number => at.reduce((sum, p) => sum + p[axis], 0) / at.length;
        // On the music's next step: within a fifth of a second it is still clear what it answers.
        const step = BEAT_MS / 4;
        const here = room;
        later(step - (musicMs(now) % step), () => safe(() => here === room && wave.start(mid("x"), mid("z"))));
      });
    },

    /** Somebody waves. When it is an answer, both hop. */
    waved(from: string, answering: string | null): void {
      safe(() => {
        if (still()) return;
        bodies.wave(from);
        const here = room;
        if (answering)
          later(ANSWERED_MS, () =>
            safe(() => {
              if (here !== room) return;
              bodies.hop(from);
              bodies.hop(answering);
              game.requestRenderFor(300);
            })
          );
        game.requestRenderFor(300);
      });
    },

    ballKicked: (kick: Kick): void =>
      safe(() => {
        if (!still()) ball.kicked(kick);
      }),

    /** Somebody likes this room. */
    roomLiked: (x: number, z: number): void => safe(() => like.start(x, z)),

    /** Runs `show` once the player has seen their payout or block; at once if there is none. */
    whenQuiet(show: () => void): void {
      const from = performance.now();
      const look = (): void => {
        const now = performance.now();
        const atWork = !off && (mining.busy || asked.some((a) => now - a.atMs < ASKED_MS));
        const wait = Math.max(paidAt + AFTER_PAID_MS - now, builtAt + AFTER_BUILT_MS - now, atWork ? 250 : 0);
        if (wait <= 0 || now - from > WAIT_AT_MOST_MS) show();
        else later(Math.min(wait, 400), look);
      };
      look();
    },

    destroy(): void {
      unhook();
      timers.forEach(clearTimeout);
      timers.clear();
      clear();
      wave.dispose();
      like.dispose();
      ball.dispose();
      mining.dispose();
    },
  };
}
