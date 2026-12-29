import { resolveWebSocketOrigin } from "./apiBase.js";

/**
 * Notices a connection that died without a word: the phone changed network, the computer slept, a
 * tunnel. The browser can keep such a socket open for many minutes, and nothing arrives any more.
 *
 * Silence alone proves nothing: the server may be busy, or a big message may still be on its way
 * down a slow line. So the connection only counts as dead when the server answers on a new one and
 * keeps quiet on this one. While it answers on neither, a new connection would not help, and if
 * the server only stands still, everybody coming in again at once would keep it busy for longer.
 */

/** Quiet rooms send nothing for minutes, so ask after this much silence. */
const ASK_AFTER_MS = 3000;
/** Nobody touches the game: there is no hurry, and a phone can rest its radio in between. */
const ASK_IDLE_AFTER_MS = 20_000;
/** No answer after this: see whether a new connection gets one. */
const PROBE_AFTER_MS = 1000;
const PROBE_TIMEOUT_MS = 5000;
const PROBE_PAUSE_MS = 2000;
/** The answer was asked for first, so it may be this much later than the one on a new connection. */
const LATE_ANSWER_MS = 3000;
/** Tell the player after this. */
const NOTICE_AFTER_MS = 2000;
/** And offer a way out after this. */
const OFFER_AFTER_MS = 30_000;
/**
 * The checks come every second. After a longer gap the page was asleep, or too busy to take in an
 * answer that had arrived. Shorter than `LATE_ANSWER_MS`, so that such a gap never counts as one.
 */
const SLEPT_MS = 2500;
/** Going in is answered at once, the size of the room first. */
const ENTRY_PATIENCE_MS = 2500;

/** A player who did something this recently waits for an answer to it. */
export const PLAYER_ACTIVE_MS = 10_000;

/**
 * How long an announced message may take: as on a line of 80 kbit/s, and some time to spare. A
 * compressed room is about 15 times smaller; counting on 4 leaves room for other downloads.
 */
export function bigMessageMs(chars: number, compressed: boolean): number {
  const bytesPerMs = 10;
  return 8000 + chars / (compressed ? 4 : 1) / bytesPerMs;
}

/** `unreachable`: silent for long, with no answer on a new connection either. */
export type ConnectionHealth = "ok" | "silent" | "unreachable" | "dead";

export class ConnectionWatch {
  private heardAt: number;
  private checkedAt: number;
  /** When the question went out that has no answer yet. */
  private askedAt: number | null = null;
  /** The question a probe is running for, or has succeeded for. */
  private probedFor: number | null = null;
  private probeAgainAt = 0;
  private answeredElsewhereAt: number | null = null;
  private patientUntil = 0;
  private announcesBigMessages = false;

  constructor(
    private readonly io: { now(): number; ask(): void; probe(): Promise<boolean> }
  ) {
    this.heardAt = this.checkedAt = io.now();
  }

  /** A new connection, maybe to another version of the server. */
  opened(): void {
    this.announcesBigMessages = false;
    this.heard();
  }

  /** Anything that arrives is a sign of life. */
  heard(): void {
    this.heardAt = this.io.now();
    this.askedAt = this.answeredElsewhereAt = null;
    this.patientUntil = 0;
  }

  /** The next message may take this long. The browser does not show how far it is. */
  bigMessageNext(ms: number): void {
    this.announcesBigMessages = true;
    this.patientUntil = this.io.now() + ms;
  }

  /** Do not wait for the silence to last: the page is shown again, or the network came back. */
  wake(): void {
    const now = this.io.now();
    this.checkedAt = now;
    if (now - this.heardAt >= ASK_AFTER_MS && now >= this.patientUntil) this.ask(now);
  }

  /** Call about once a second while the page is shown and the room is in. */
  check(o: { roomChangePending: boolean; playerActive: boolean }): ConnectionHealth {
    const now = this.io.now();
    const slept = now - this.checkedAt > SLEPT_MS;
    this.checkedAt = now;
    if (now < this.patientUntil) return "ok";
    if (o.roomChangePending && !this.announcesBigMessages) {
      // A server from before the announcement: the silence may be the next room.
      this.heard();
      return "ok";
    }
    const askAfterMs = o.playerActive ? ASK_AFTER_MS : ASK_IDLE_AFTER_MS;
    if (slept || (this.askedAt === null && now - this.heardAt >= askAfterMs)) this.ask(now);
    if (this.askedAt === null) return "ok";
    const waited = now - this.askedAt;
    if (this.answeredElsewhereAt !== null && now - this.answeredElsewhereAt >= LATE_ANSWER_MS) {
      return "dead";
    }
    if (
      waited >= PROBE_AFTER_MS &&
      this.probedFor !== this.askedAt &&
      now >= this.probeAgainAt
    ) {
      void this.probe(this.askedAt);
    }
    if (waited >= OFFER_AFTER_MS) return "unreachable";
    return waited >= NOTICE_AFTER_MS ? "silent" : "ok";
  }

  private ask(now: number): void {
    this.askedAt = now;
    this.answeredElsewhereAt = null;
    this.probeAgainAt = 0;
    this.io.ask();
  }

  private async probe(question: number): Promise<void> {
    this.probedFor = question;
    const answered = await this.io.probe();
    if (this.askedAt !== question) return;
    if (answered) {
      this.answeredElsewhereAt = this.io.now();
    } else {
      this.probedFor = null;
      this.probeAgainAt = this.io.now() + PROBE_PAUSE_MS;
    }
  }
}

/**
 * Whether the server answers on a new connection. It carries no session, so the server opens it
 * and closes it at once: that costs it next to nothing and does not touch the player.
 */
export function serverAnswers(): Promise<boolean> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${resolveWebSocketOrigin()}/ws`);
    const done = (answered: boolean): void => {
      clearTimeout(timer);
      ws.onopen = ws.onclose = null;
      ws.close();
      resolve(answered);
    };
    const timer = setTimeout(() => done(false), PROBE_TIMEOUT_MS);
    ws.onopen = () => done(true);
    ws.onclose = () => done(false);
  });
}

/**
 * For the socket that was opened while the player was still on the login card. The network may have
 * changed since then. True once it is known to be dead: it keeps quiet while a new one gets an
 * answer. False when it answered, or closed by itself.
 */
export async function diedWaiting(ws: WebSocket, answered: () => boolean): Promise<boolean> {
  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const settled = (): boolean => answered() || ws.readyState > WebSocket.OPEN;
  for (;;) {
    await wait(ENTRY_PATIENCE_MS);
    if (settled()) return false;
    if (!(await serverAnswers())) continue;
    await wait(ENTRY_PATIENCE_MS);
    return !settled();
  }
}
