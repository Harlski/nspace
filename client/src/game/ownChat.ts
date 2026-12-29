/**
 * The player's own words: they show at once, go out one at a time at the pace the server takes,
 * and are marked as not sent when the server says no.
 *
 * The server stays in charge. Its line takes the place of ours, in its own words (the filter may
 * have changed them). Lines still on their way stay below everything the server has sent, so the
 * order on screen is the order everybody else sees.
 */

/** The server takes a line or whisper per 800 ms (`RATE_CHAT_MS` in `rooms.ts`); the rest is slack for jitter. */
const GAP_MS = 850;
/** More than this many wait: the text stays in the field. */
const MAX_LINES = 5;
/** After a longer time without a connection a line is no longer sent: the talk has moved on. */
const STALE_MS = 60_000;

export type OwnLine = {
  /** Where it is said. Null for a whisper, which does not belong to a room. */
  room: string | null;
  /** False without a connection. */
  send: (seq?: number) => boolean;
  /** Adds the line to the log and returns how to take it away again. */
  show: (state: "sending" | "said" | "notSent") => () => void;
  /** Shows it over our head. */
  bubble?: () => void;
};

type Pending = OwnLine & {
  seq: number;
  at: number;
  sent: boolean;
  hide: () => void;
};

export class OwnChat {
  /** Oldest first. Only the first can be on its way: the next one waits for the answer. */
  private lines: Pending[] = [];
  /** Not from 0: the server still knows the last number from before a reload of the page. */
  private seq = Date.now();
  private numbered = false;
  private online = false;
  private nextAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** `takeBubble`: the words over our head were not said after all. */
  constructor(private readonly takeBubble: () => void) {}

  /** Our lines show before the server repeats them. */
  get showsAtOnce(): boolean {
    return this.numbered;
  }

  /** False when too many wait already. */
  say(line: OwnLine): boolean {
    if (!this.numbered) {
      // An older server: it does not say what became of a line, so nothing shows before it does.
      line.send();
      return true;
    }
    if (this.lines.length >= MAX_LINES) return false;
    this.seq += 1;
    this.lines.push({
      ...line,
      seq: this.seq,
      at: performance.now(),
      sent: false,
      hide: line.show("sending"),
    });
    line.bubble?.();
    this.run();
    return true;
  }

  /**
   * The server repeats our line: ours makes way for it. True if we have said more in the room
   * since, which is what shows over our head.
   */
  heard(): boolean {
    const [line, ...later] = this.lines;
    if (!line?.sent) return false;
    line.hide();
    return later.some((l) => l.room !== null);
  }

  /** The server is done with a line. If it was said, `heard` came first. */
  answered(seq: number, said: boolean, waitMs?: number): void {
    const line = this.lines[0];
    if (line?.seq !== seq) return;
    if (waitMs !== undefined) {
      // Two came in closer together than we sent them.
      line.sent = false;
      this.nextAt = performance.now() + waitMs;
    } else {
      this.lines.shift();
      if (!said) this.notSent(line);
    }
    this.run();
  }

  /** A new connection is being made: the old one will not answer any more. */
  reconnecting(): void {
    this.online = false;
  }

  /**
   * In a room, after its recent lines were added to the log. `lastSeq`: the last line the server
   * has from us, undefined if it does not answer numbered lines.
   */
  entered(room: string, lastSeq: number | undefined): void {
    const cameBack = !this.online;
    this.online = true;
    this.numbered = lastSeq !== undefined;
    const now = performance.now();
    const lines = this.lines;
    this.lines = [];
    for (const line of lines) {
      line.hide();
      if (cameBack && line.sent && line.seq === lastSeq) {
        // It got there. A room line is among the recent lines, a whisper is nowhere else.
        if (line.room === null) line.show("said");
        continue;
      }
      if (cameBack) line.sent = false;
      const tooLate =
        !line.sent &&
        ((line.room !== null && line.room !== room) || (cameBack && now - line.at > STALE_MS));
      if (tooLate || !this.numbered) {
        this.notSent(line);
        continue;
      }
      line.hide = line.show("sending");
      this.lines.push(line);
    }
    this.run();
  }

  clear(): void {
    this.lines = [];
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private notSent(line: Pending): void {
    line.hide();
    line.show("notSent");
    if (line.room !== null && !this.lines.some((l) => l.room !== null)) this.takeBubble();
  }

  private run(): void {
    const line = this.lines[0];
    if (!line || line.sent || !this.online || this.timer !== null) return;
    const wait = this.nextAt - performance.now();
    if (wait > 0) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.run();
      }, wait);
      return;
    }
    // Without a connection it waits for `entered`.
    if (!line.send(line.seq)) return;
    line.sent = true;
    this.nextAt = performance.now() + GAP_MS;
  }
}
