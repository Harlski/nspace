/** What people have reached in the open places: their best ever, their best today, and how they did it. */
const DAY_MS = 86_400_000;
/** So many people for each place. After that the lowest go first. */
const MOST_PEOPLE = 3000;
/** So many runs are kept to be shown again. */
const MOST_RUNS = 40;
/** And not longer than that. */
const RUN_DAYS = 30;
const MOST_MARKS = 12;

export type Row = { ever: number; today: number; day: number; at: number; run?: { points: number; at: number; how: unknown } };
export type Rows = Record<string, Record<string, Row>>;

/** `days`: 0 is today. */
export type Mark = { address: string; points: number; ever: boolean };
export type Earlier = { address: string; points: number; days: number; run: unknown };

/** Where it is kept. On the server: `placeStore.ts`. */
export type PlaceRows = { all(): Readonly<Rows>; set(id: string, rows: Record<string, Row>): void };

function inMemory(): PlaceRows {
  const all: Rows = {};
  return { all: () => all, set: (id, rows) => void (all[id] = rows) };
}

const dayOf = (now: number): number => Math.floor(now / DAY_MS);

export class PlaceBook {
  /** Without `saved` it forgets everything with the process. */
  constructor(private readonly saved: PlaceRows = inMemory()) {}

  private rows(id: string): Record<string, Row> {
    return this.saved.all()[id] ?? {};
  }

  private keep(id: string, address: string, change: (row: Row) => Row, now: number): void {
    const rows = { ...this.rows(id) };
    const old = rows[address] ?? { ever: 0, today: 0, day: 0, at: now };
    rows[address] = change(old.day === dayOf(now) ? old : { ...old, today: 0, day: dayOf(now) });
    const all = Object.entries(rows);
    if (all.length > MOST_PEOPLE) delete rows[all.reduce((low, e) => (e[0] !== address && e[1].ever < low[1].ever ? e : low), [address, { ever: Infinity } as Row])[0]];
    const runs = all.filter(([, r]) => r.run).sort((a, b) => b[1].run!.at - a[1].run!.at);
    for (const [a, r] of runs.slice(MOST_RUNS)) {
      const { run: _old, ...rest } = r;
      rows[a] = rest;
    }
    this.saved.set(id, rows);
  }

  /** They are here today, also when they get nowhere. */
  visit(id: string, address: string, now: number): void {
    if (this.rows(id)[address]?.day !== dayOf(now)) this.keep(id, address, (r) => r, now);
  }

  visitors(id: string, now: number): number {
    return Object.values(this.rows(id)).filter((r) => r.day === dayOf(now)).length;
  }

  /** Whether that changes what others see. */
  points(id: string, address: string, points: number, now: number): boolean {
    const old = this.best(id, address, now);
    if (points <= old.today) return false;
    this.keep(id, address, (r) => ({ ...r, ever: Math.max(r.ever, points), today: points, at: now }), now);
    return true;
  }

  /** The best run of the last weeks. */
  run(id: string, address: string, points: number, how: unknown, now: number): void {
    const old = this.rows(id)[address]?.run;
    if (old && old.points > points && now - old.at < RUN_DAYS * DAY_MS) return;
    this.keep(id, address, (r) => ({ ...r, run: { points, at: now, how } }), now);
  }

  best(id: string, address: string, now: number): { ever: number; today: number } {
    const r = this.rows(id)[address];
    return { ever: r?.ever ?? 0, today: r?.day === dayOf(now) ? r.today : 0 };
  }

  /** The best of today, and the best there ever was. */
  marks(id: string, now: number): Mark[] {
    const all = Object.entries(this.rows(id));
    const out: Mark[] = all
      .filter(([, r]) => r.day === dayOf(now) && r.today > 0)
      .sort((a, b) => b[1].today - a[1].today)
      .slice(0, MOST_MARKS)
      .map(([address, r]) => ({ address, points: r.today, ever: false }));
    const top = all.reduce<[string, Row] | null>((best, e) => (e[1].ever > (best?.[1].ever ?? 0) ? e : best), null);
    if (top) {
      const known = out.find((m) => m.address === top[0] && m.points === top[1].ever);
      if (known) known.ever = true;
      else out.push({ address: top[0], points: top[1].ever, ever: true });
    }
    return out;
  }

  /** Runs to jump along with: two a little better than `points`, one that is not (your own, when you have one), and the newest. */
  earlier(id: string, points: number, now: number, not: (address: string) => boolean, most = 4): Earlier[] {
    const all = Object.entries(this.rows(id))
      .filter(([address, r]) => r.run && now - r.run.at < RUN_DAYS * DAY_MS && !not(address))
      .map(([address, r]) => ({ address, points: r.run!.points, at: r.run!.at, run: r.run!.how }))
      .sort((a, b) => a.points - b.points);
    const above = all.filter((r) => r.points > points);
    const below = all.filter((r) => r.points <= points).reverse();
    const newest = [...all].sort((a, b) => b.at - a.at);
    const picked = new Set([...above.slice(0, 2), ...below.slice(0, 1), ...newest]);
    return [...picked].slice(0, most).map(({ at, ...r }) => ({ ...r, days: dayOf(now) - dayOf(at) }));
  }
}
