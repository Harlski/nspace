import { fetchIdenticon, fetchSession, fetchTrace, findVisit, ReplayError, type Moment, type SessionReplay, type Trace } from "./api.js";
import { TraceView } from "./pointerTrail.js";
import type { RoomTime } from "./roomReplay.js";
import { Recordings, Scenes } from "./scenes.js";
import { Timeline } from "./timeline.js";

export type VisitId = { id: string; day: string | null };

/** What is being watched, with everything that belongs to it: a visit, or a time in a room. */
export type Watched = {
  /** Null for a time in a room: then nobody's log is behind it. */
  id: VisitId | null;
  room: RoomTime | null;
  moment: Moment | null;
  replay: SessionReplay;
  timeline: Timeline;
  traced: TraceView | null;
  scenes: Scenes;
  picture: Promise<string | null>;
};

/** Visits kept, so going back to one takes no time. */
const MAX_KEPT = 6;
/** Two logs do not agree to the second on when somebody left. */
const SLACK_MS = 5000;

/** Loads visits, a little ahead where it can be guessed which one is next. */
export class Visits {
  private readonly recordings = new Recordings();
  private readonly loaded = new Map<string, Promise<Watched>>();
  private readonly seen = new Map<string, Watched>();

  /** A time in a room as something to watch. */
  room(replay: SessionReplay, room: RoomTime, moment: Moment | null): Watched {
    return this.make(replay, null, { id: null, room, moment });
  }

  visit({ id, day }: VisitId): Promise<Watched> {
    let p = this.loaded.get(id);
    if (!p) {
      p = this.load(id, day);
      // One that failed may be tried again.
      p.catch(() => this.loaded.delete(id));
    }
    // The last one used goes to the end.
    this.loaded.delete(id);
    this.loaded.set(id, p);
    for (const old of [...this.loaded.keys()].slice(0, -MAX_KEPT)) {
      this.loaded.delete(old);
      this.seen.delete(old);
    }
    return p;
  }

  /** The visit in which this player was in the game at `t`. */
  async of(address: string, t: number): Promise<Watched> {
    const covers = (w: Watched): boolean => t >= w.timeline.start - SLACK_MS && t <= w.timeline.end + SLACK_MS;
    for (const w of this.seen.values()) if (w.replay.session.address === address && covers(w)) return this.visit(w.id!);
    const found = await findVisit(address, t);
    const w = found && (await this.visit({ id: found.sessionId, day: found.day }));
    if (!w || !covers(w)) throw new ReplayError("The logs have no visit of theirs at this time.");
    return w;
  }

  private async load(id: string, day: string | null): Promise<Watched> {
    const [replay, trace] = await Promise.all([fetchSession(id, day), fetchTrace(id, day).catch(() => null)]);
    if (!replay) throw new ReplayError("This visit is not in the logs.");
    const w = this.make(replay, trace, { id: { id, day }, room: null, moment: null });
    this.seen.set(id, w);
    return w;
  }

  private make(replay: SessionReplay, trace: Trace | null, what: Pick<Watched, "id" | "room" | "moment">): Watched {
    const timeline = new Timeline(replay, trace);
    const { address } = replay.session;
    return {
      ...what,
      replay,
      timeline,
      traced: trace && new TraceView(trace),
      scenes: new Scenes(replay, timeline, what.id, this.recordings, what.room?.momentId),
      picture: address ? fetchIdenticon(address) : Promise.resolve(null),
    };
  }
}

/** Resolves when `t` can be drawn with everybody in it, or after `maxMs`. */
export async function readyAt(w: Watched, t: number, speed: number, maxMs: number): Promise<void> {
  const until = performance.now() + maxMs;
  const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
  await Promise.race([w.scenes.settled, wait(maxMs)]);
  while (!w.scenes.at(t, speed) && performance.now() < until) await wait(30);
}
