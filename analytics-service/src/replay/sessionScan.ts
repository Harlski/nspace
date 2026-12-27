/**
 * One session (one connection to the game), read record by record: totals for the list, and
 * (when asked) the walks and marks for playback. The day index and the replay endpoint share it,
 * so both count the same way. `replayIndex.ts` joins sessions into visits.
 *
 * Snags are moments where the game may have stood in the player's way:
 *  - `blocked`: clicked somewhere with no way to get there (newer logs only)
 *  - `repeat`: clicked the same tile three times or more in quick succession
 *  - `mine_left`: started mining a block and never got it
 *  - `mine_empty`: clicked a block with no NIM left in it (newer logs only)
 *  - `refused`: the server said no, with its reason (newer logs only)
 */
import {
  ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS,
  ANALYTICS_EVENT_KINDS,
  type EventRecord,
} from "../eventLogAnalytics.js";
import { isBuildKind } from "../statsV2.js";
import { deedWords } from "./deedWords.js";
import type { HeatMap } from "./heat.js";
import { isPitchRoom, Motion, num, tilesOf, type Stand, type Walk } from "./motion.js";

const REPEAT_CLICKS = 3;
/** Longest pause between two clicks of the same burst. */
const REPEAT_GAP_MS = 1500;
export type MarkKind =
  | "click"
  | "blocked"
  | "repeat"
  | "mine_start"
  | "mine"
  | "mine_left"
  | "mine_empty"
  | "refused"
  | "build"
  | "chat"
  | "whisper"
  | "arrive"
  | "gate"
  | "earn"
  /** Something in a game or in the Wilds: `text` says what. */
  | "play"
  | "other";

export type Mark = {
  t: number;
  k: MarkKind;
  roomId: string;
  x?: number;
  z?: number;
  /** How many clicks a snag stands for, when more than one. */
  n?: number;
  y?: number;
  /** Chat line, why something was refused, or what was done (`deedWords`). Whispers never carry their text here. */
  text?: string;
  /** Raw event kind for `build`, `play` and `other`, what was asked for with `refused`. */
  kind?: string;
  luna?: string;
  fromRoomId?: string;
  /** `arrive` on a new connection in the same room: a reload, or the connection was lost. */
  again?: true;
};

export type SessionRow = {
  sessionId: string;
  address: string;
  startedAt: number;
  /** Null when no sign-out was logged (still connected, or the server stopped). */
  endedAt: number | null;
  lastAt: number;
  /** False when the visit began before the files that were read. */
  hasStart: boolean;
  nimiqPay: boolean;
  device: string | null;
  rooms: string[];
  activeMs: number;
  tiles: number;
  clicks: number;
  blocked: number;
  repeats: number;
  mineStarts: number;
  mined: number;
  mineLeft: number;
  mineEmpty: number;
  refused: number;
  built: number;
  chats: number;
  snags: number;
  lastSnagAt: number | null;
};

export type ScanOutput = {
  heat?: HeatMap;
  onWalk?: (w: Walk) => void;
  onStand?: (s: Stand) => void;
  onMark?: (m: Mark) => void;
  onRoom?: (roomId: string, atMs: number) => void;
  /** The room of the session before this one in the same visit. */
  cameFrom?: string;
};

/** Kinds written after the fact, under a session that may be long over. */
export function isPlayerEvent(rec: EventRecord): boolean {
  return (
    Boolean(rec.sessionId) &&
    Number.isFinite(rec.ts) &&
    rec.kind !== ANALYTICS_EVENT_KINDS.nimPayoutSent &&
    rec.kind !== ANALYTICS_EVENT_KINDS.nimPayoutDeadLetter &&
    // Goals are credited under one shared id, not the scorer's visit.
    rec.sessionId !== "gameplay-earn"
  );
}

type Burst = { key: string; n: number; lastAt: number; mark: Mark | null };

export class SessionScan {
  readonly sessionId: string;
  readonly address: string;
  /** `?stream=1` viewers are not playing. */
  streamObserver = false;

  private readonly motion: Motion;
  private readonly rooms = new Set<string>();
  private roomId = "";
  private startedAt: number;
  private endedAt: number | null = null;
  private lastAt: number;
  private lastActiveAt: number;
  private hasStart = false;
  private nimiqPay = false;
  private device: string | null = null;
  private activeMs = 0;
  private tiles = 0;
  private clicks = 0;
  private blocked = 0;
  private repeats = 0;
  private mineStarts = 0;
  private mined = 0;
  private mineLeft = 0;
  private mineEmpty = 0;
  private refused = 0;
  private built = 0;
  private chats = 0;
  private lastSnagAt = -Infinity;
  private burst: Burst = { key: "", n: 0, lastAt: 0, mark: null };
  private mining: { claimId: string; at: number; roomId: string; x: number | null; z: number | null } | null = null;

  constructor(first: EventRecord, private readonly out: ScanOutput = {}) {
    this.sessionId = first.sessionId;
    this.address = first.address;
    this.startedAt = first.ts;
    this.lastAt = first.ts;
    this.lastActiveAt = first.ts;
    this.motion = new Motion({
      onWalk: (w) => {
        this.tiles += tilesOf(w);
        out.heat?.walk(w, this.address);
        out.onWalk?.(w);
      },
      onStand: (s) => {
        out.heat?.stand(s, this.address);
        out.onStand?.(s);
      },
      onRoom: (roomId, at) => {
        this.roomId = roomId;
        this.rooms.add(roomId);
        out.onRoom?.(roomId, at);
      },
    });
  }

  push(rec: EventRecord): void {
    const p = rec.payload ?? {};
    const ts = rec.ts;
    this.lastAt = Math.max(this.lastAt, ts);
    if (rec.kind !== ANALYTICS_EVENT_KINDS.sessionStart) {
      this.activeMs += Math.min(ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS, Math.max(0, ts - this.lastActiveAt));
    }
    this.lastActiveAt = ts;
    this.motion.push(rec);

    const x = num(p.x);
    const z = num(p.z);
    switch (rec.kind) {
      case ANALYTICS_EVENT_KINDS.sessionStart:
        this.startedAt = ts;
        this.hasStart = true;
        this.nimiqPay = p.nimiqPay === true;
        this.device = typeof p.device === "string" ? p.device : null;
        this.streamObserver = p.streamObserver === true;
        if ((x !== null && z !== null) || this.out.cameFrom) {
          this.mark({
            t: ts,
            k: "arrive",
            roomId: rec.roomId,
            ...at(x, z),
            ...(this.out.cameFrom === rec.roomId ? { again: true as const } : {}),
            ...(this.out.cameFrom && this.out.cameFrom !== rec.roomId ? { fromRoomId: this.out.cameFrom } : {}),
          });
        }
        return;
      case ANALYTICS_EVENT_KINDS.sessionEnd:
        this.endedAt = ts;
        this.leaveMining();
        return;
      case "move_to": {
        this.clicks += 1;
        const toX = num(p.toX);
        const toZ = num(p.toZ);
        if (toX === null || toZ === null) return;
        this.mark({ t: ts, k: "click", roomId: rec.roomId, x: toX, z: toZ });
        this.out.heat?.point(rec.roomId, "click", toX, toZ, this.address);
        // On the pitch a held joystick sends the same target again and again. That is steering.
        if (p.free !== true && !isPitchRoom(rec.roomId)) this.countClick(rec, toX, toZ);
        return;
      }
      case "walk_blocked": {
        if (x === null || z === null) return;
        const n = 1 + (num(p.skipped) ?? 0);
        this.blocked += n;
        this.lastSnagAt = ts;
        this.mark({ t: ts, k: "blocked", roomId: rec.roomId, x, z, ...(n > 1 ? { n } : {}) });
        this.out.heat?.point(rec.roomId, "blocked", x, z, this.address, n);
        return;
      }
      case "mine_empty": {
        if (x === null || z === null) return;
        const n = 1 + (num(p.skipped) ?? 0);
        this.mineEmpty += n;
        this.lastSnagAt = ts;
        this.mark({ t: ts, k: "mine_empty", roomId: rec.roomId, x, z, ...(n > 1 ? { n } : {}) });
        this.out.heat?.point(rec.roomId, "mine_miss", x, z, this.address, n);
        return;
      }
      case "refused": {
        const n = 1 + (num(p.skipped) ?? 0);
        this.refused += n;
        this.lastSnagAt = ts;
        this.mark({
          t: ts,
          k: "refused",
          roomId: rec.roomId,
          ...at(x, z),
          ...(typeof p.why === "string" ? { text: p.why } : {}),
          ...(typeof p.what === "string" ? { kind: p.what } : {}),
          ...(n > 1 ? { n } : {}),
        });
        return;
      }
      case ANALYTICS_EVENT_KINDS.beginBlockClaim:
        this.leaveMining();
        this.mineStarts += 1;
        this.mining = { claimId: String(p.claimId ?? ""), at: ts, roomId: rec.roomId, x, z };
        this.mark({ t: ts, k: "mine_start", roomId: rec.roomId, ...at(x, z), ...level(p.y) });
        return;
      case ANALYTICS_EVENT_KINDS.claimBlock:
        if (this.mining?.claimId === String(p.claimId ?? "")) this.mining = null;
        this.mined += 1;
        this.mark({
          t: ts,
          k: "mine",
          roomId: rec.roomId,
          ...at(x, z),
          ...level(p.y),
          ...(typeof p.amountLuna === "string" ? { luna: p.amountLuna } : {}),
        });
        if (x !== null && z !== null) this.out.heat?.point(rec.roomId, "mine", x, z, this.address);
        return;
      case ANALYTICS_EVENT_KINDS.gameplayNimEarned:
        this.mark({
          t: ts,
          k: "earn",
          roomId: rec.roomId,
          ...(typeof p.amountLuna === "string" ? { luna: p.amountLuna } : {}),
        });
        return;
      case ANALYTICS_EVENT_KINDS.chat:
        this.chats += 1;
        this.mark({ t: ts, k: "chat", roomId: rec.roomId, ...(typeof p.text === "string" ? { text: p.text } : {}) });
        return;
      case ANALYTICS_EVENT_KINDS.whisper:
        this.mark({ t: ts, k: "whisper", roomId: rec.roomId });
        return;
      case "player_arrive":
        this.mark({
          t: ts,
          k: "arrive",
          roomId: rec.roomId,
          ...at(x, z),
          ...(typeof p.fromRoomId === "string" ? { fromRoomId: p.fromRoomId } : {}),
        });
        return;
      case "open_gate":
        this.mark({ t: ts, k: "gate", roomId: rec.roomId, ...at(num(p.gx), num(p.gz)) });
        return;
      case ANALYTICS_EVENT_KINDS.chatBacklogDelivered:
      case "walk_auto":
      case "walk_stop":
        return;
    }
    const bx = x ?? num(p.toX) ?? num(p.srcX) ?? num(p.anchorX);
    const bz = z ?? num(p.toZ) ?? num(p.srcZ) ?? num(p.anchorZ);
    if (isBuildKind(rec.kind)) {
      this.built += 1;
      this.mark({ t: ts, k: "build", kind: rec.kind, roomId: rec.roomId, ...at(bx, bz) });
      if (bx !== null && bz !== null) this.out.heat?.point(rec.roomId, "build", bx, bz, this.address);
      return;
    }
    const deed = deedWords(rec.kind, p);
    this.mark({ t: ts, k: deed?.play ? "play" : "other", kind: rec.kind, roomId: rec.roomId, ...at(bx, bz), ...(deed ? { text: deed.text } : {}) });
  }

  /** Call once after the last record when the walks and marks are wanted for playback. */
  finish(at = this.lastAt): void {
    if (this.endedAt === null) this.motion.finish(Math.max(at, this.lastAt));
  }

  row(): SessionRow {
    return {
      sessionId: this.sessionId,
      address: this.address,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      lastAt: this.lastAt,
      hasStart: this.hasStart,
      nimiqPay: this.nimiqPay,
      device: this.device,
      rooms: [...this.rooms],
      activeMs: this.activeMs,
      tiles: Math.round(this.tiles),
      clicks: this.clicks,
      blocked: this.blocked,
      repeats: this.repeats,
      mineStarts: this.mineStarts,
      mined: this.mined,
      mineLeft: this.mineLeft,
      mineEmpty: this.mineEmpty,
      refused: this.refused,
      built: this.built,
      chats: this.chats,
      snags: this.blocked + this.repeats + this.mineLeft + this.mineEmpty + this.refused,
      lastSnagAt: this.lastSnagAt === -Infinity ? null : this.lastSnagAt,
    };
  }

  /** The room the player is in after the records so far. */
  currentRoom(): string {
    return this.roomId;
  }

  private mark(m: Mark): void {
    this.out.onMark?.(m);
  }

  private countClick(rec: EventRecord, x: number, z: number): void {
    const b = this.burst;
    const key = `${rec.roomId}:${x},${z}`;
    if (b.key !== key || rec.ts - b.lastAt > REPEAT_GAP_MS) {
      this.burst = { key, n: 1, lastAt: rec.ts, mark: null };
    } else {
      b.n += 1;
      b.lastAt = rec.ts;
    }
    const now = this.burst;
    if (now.n < REPEAT_CLICKS) return;
    this.lastSnagAt = rec.ts;
    if (now.mark) {
      now.mark.n = now.n;
      return;
    }
    now.mark = { t: rec.ts, k: "repeat", roomId: rec.roomId, x, z, n: now.n };
    this.repeats += 1;
    this.mark(now.mark);
    this.out.heat?.point(rec.roomId, "blocked", x, z, this.address);
  }

  private leaveMining(): void {
    const m = this.mining;
    if (!m) return;
    this.mining = null;
    this.mineLeft += 1;
    this.lastSnagAt = Math.max(this.lastSnagAt, m.at);
    this.mark({ t: m.at, k: "mine_left", roomId: m.roomId, ...at(m.x, m.z) });
    if (m.x !== null && m.z !== null) this.out.heat?.point(m.roomId, "mine_miss", m.x, m.z, this.address);
  }
}

function at(x: number | null, z: number | null): { x?: number; z?: number } {
  return x !== null && z !== null ? { x, z } : {};
}

/** Height in the stack, left out on the floor. */
function level(y: unknown): { y?: number } {
  const n = num(y);
  return n ? { y: n } : {};
}
