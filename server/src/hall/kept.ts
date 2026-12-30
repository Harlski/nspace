/** Runs as a recording keeps them: how each room stood when it was last written down, and what is new since. */
import { newsOf, type Kept, type News, type State } from "./shared/news.js";
import type { HallRun } from "./wire.js";

export type KeptLine = Kept<HallRun>;

export class KeptRuns {
  private readonly rooms = new Map<string, { n: number; is: State<HallRun> }>();

  constructor(private readonly write: (roomId: string, line: KeptLine) => void) {}

  /** All of it: a recording begins, or goes on after a gap. What comes next is about this. */
  whole(roomId: string, state: State<HallRun>): Extract<KeptLine, { type: "hallRun" }> {
    const n = this.rooms.get(roomId)?.n ?? 0;
    const is = frozen(state);
    this.rooms.set(roomId, { n, is });
    return { type: "hallRun", n, ...is };
  }

  /** `again`: players were told once more how it stands, and mostly only the clock went on. */
  news(roomId: string, state: State<HallRun>, again = false): void {
    const had = this.rooms.get(roomId);
    if (!had) return this.write(roomId, this.whole(roomId, state));
    const is = frozen(state);
    const news = newsOf(had.is, is);
    if (!news || (again && onlyTime(news))) return;
    const n = had.n + 1;
    this.rooms.set(roomId, { n, is });
    this.write(roomId, { type: "hallNews", n, news });
  }

  forget(roomId: string): void {
    this.rooms.delete(roomId);
  }
}

const TIMES: ReadonlySet<string> = new Set(["t", "leftMs"]);
const onlyTime = (news: News): boolean => !Array.isArray(news) && Object.entries(news).every(([k, v]) => TIMES.has(k) || (v !== 0 && onlyTime(v as News)));

/** A game goes on changing what its view is made of. */
const frozen = (state: State<HallRun>): State<HallRun> => JSON.parse(JSON.stringify(state)) as State<HallRun>;
