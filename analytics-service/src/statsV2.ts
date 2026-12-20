/**
 * Analytics 2.0: range stats built from one cached summary per Event Log day-file.
 *
 * Each day-file is read once and reduced to a small per-day summary (per-wallet totals,
 * rooms, hourly and 5-minute activity). Closed days never change, so a range of any length
 * (a day, a month, all time) is a merge of cached summaries plus a re-read of today's file
 * when it has grown. First-seen dates come from every retained file, not a fixed lookback.
 *
 * Active play time uses the same capped-gap rule as the overview, counted within a file:
 * a session that crosses UTC midnight starts a fresh gap chain in the new day.
 */
import path from "node:path";
import fs from "node:fs";
import {
  ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS,
  ANALYTICS_EVENT_KINDS,
  kindContributesToActivePlay,
  listAllEventFiles,
  streamEventFile,
} from "./eventLogAnalytics.js";

const DAY_MS = 86_400_000;
const SLOT_MS = 5 * 60 * 1000;
/** Today's file grows constantly; re-read it at most this often. */
const TODAY_REFRESH_MS = 30_000;

/** Editing the world: placing, painting, moving and removing things. `move_to` is walking. */
const BUILD_KIND = /^(place|recolor|remove|move|set|restore|paint|clear|configure|update)_/;

export function isBuildKind(kind: string): boolean {
  return kind !== "move_to" && (BUILD_KIND.test(kind) || kind === "design_stamped");
}

function walletKey(address: string): string {
  const t = String(address ?? "").trim();
  if (!t) return "";
  if (t.startsWith("guest:")) return t;
  return t.replace(/\s+/g, "").toUpperCase();
}

function isGuest(key: string): boolean {
  return key.startsWith("guest:");
}

type WalletDay = {
  activeMs: number;
  sessions: number;
  payouts: number;
  payoutLuna: bigint;
  mined: number;
  built: number;
  chats: number;
  /** Had a `session_start` this day (signed in, not only background events). */
  signedIn: boolean;
  /** Any of the day's sign-ins came through Nimiq Pay. */
  pay: boolean;
};

type DaySummary = {
  day: string;
  size: number;
  mtimeMs: number;
  readAt: number;
  wallets: Map<string, WalletDay>;
  sessionStarts: number;
  endedSessions: number;
  endedWallMs: number;
  payouts: number;
  payoutLuna: bigint;
  deadLetters: number;
  mined: number;
  built: number;
  chats: number;
  whispers: number;
  designsPublished: number;
  /** Distinct players (not guests) with any event in each UTC hour. */
  hourPlayers: number[];
  /** Most distinct players active inside one 5-minute slot, and when. */
  peakActive: number;
  peakAt: number | null;
  rooms: Map<string, { activeMs: number; players: Set<string> }>;
};

function emptyWalletDay(): WalletDay {
  return {
    activeMs: 0,
    sessions: 0,
    payouts: 0,
    payoutLuna: 0n,
    mined: 0,
    built: 0,
    chats: 0,
    signedIn: false,
    pay: false,
  };
}

async function readDaySummary(filePath: string, size: number, mtimeMs: number): Promise<DaySummary> {
  const day = path.basename(filePath).slice("events-".length, "events-".length + 10);
  const wallets = new Map<string, WalletDay>();
  const rooms = new Map<string, { activeMs: number; players: Set<string> }>();
  const hourSets = Array.from({ length: 24 }, () => new Set<string>());
  const slotSets = new Map<number, Set<string>>();
  const lastTsBySession = new Map<string, number>();
  /** Raw log address -> wallet key; the same few hundred addresses repeat millions of times. */
  const keyByAddress = new Map<string, string>();
  const keyOf = (address: string): string => {
    let k = keyByAddress.get(address);
    if (k === undefined) {
      k = walletKey(address);
      keyByAddress.set(address, k);
    }
    return k;
  };
  let slot = -1;
  let slotSet = new Set<string>();
  const closeSlot = (): void => {
    if (slotSet.size > sum.peakActive) {
      sum.peakActive = slotSet.size;
      sum.peakAt = slot * SLOT_MS;
    }
  };
  const sum: DaySummary = {
    day,
    size,
    mtimeMs,
    readAt: Date.now(),
    wallets,
    sessionStarts: 0,
    endedSessions: 0,
    endedWallMs: 0,
    payouts: 0,
    payoutLuna: 0n,
    deadLetters: 0,
    mined: 0,
    built: 0,
    chats: 0,
    whispers: 0,
    designsPublished: 0,
    hourPlayers: [],
    peakActive: 0,
    peakAt: null,
    rooms,
  };
  const w = (key: string): WalletDay => {
    let row = wallets.get(key);
    if (!row) {
      row = emptyWalletDay();
      wallets.set(key, row);
    }
    return row;
  };
  const credit = (key: string, roomId: string, gap: number): void => {
    if (gap <= 0) return;
    const ms = Math.min(gap, ANALYTICS_ACTIVE_PLAY_IDLE_CAP_MS);
    w(key).activeMs += ms;
    const room = String(roomId ?? "").trim();
    if (!room || isGuest(key)) return;
    let r = rooms.get(room);
    if (!r) {
      r = { activeMs: 0, players: new Set() };
      rooms.set(room, r);
    }
    r.activeMs += ms;
    r.players.add(key);
  };

  await streamEventFile(filePath, (rec) => {
    if (!Number.isFinite(rec.ts)) return;
    const kind = rec.kind;
    if (kind === ANALYTICS_EVENT_KINDS.nimPayoutSent) {
      const p = rec.payload ?? {};
      if (typeof p.txHash !== "string" || !p.txHash) return;
      const key = keyOf(rec.address);
      sum.payouts += 1;
      const luna =
        typeof p.amountLuna === "string" && /^\d+$/.test(p.amountLuna) ? BigInt(p.amountLuna) : 0n;
      sum.payoutLuna += luna;
      if (key) {
        const row = w(key);
        row.payouts += 1;
        row.payoutLuna += luna;
      }
      return;
    }
    if (kind === ANALYTICS_EVENT_KINDS.nimPayoutDeadLetter) {
      sum.deadLetters += 1;
      return;
    }
    const key = keyOf(rec.address);
    if (!key) return;

    if (!isGuest(key)) {
      hourSets[Math.floor((rec.ts % DAY_MS) / 3_600_000)]!.add(key);
      // Lines are appended in time order, so 5-minute slots arrive one after another.
      const s5 = Math.floor(rec.ts / SLOT_MS);
      if (s5 !== slot) {
        if (s5 < slot) {
          (slotSets.get(s5) ?? slotSets.set(s5, new Set()).get(s5)!).add(key);
        } else {
          closeSlot();
          slotSets.set(slot, slotSet);
          slot = s5;
          slotSet = slotSets.get(s5) ?? new Set();
          slotSet.add(key);
        }
      } else {
        slotSet.add(key);
      }
    }

    const sid = rec.sessionId;
    if (kind === ANALYTICS_EVENT_KINDS.sessionStart) {
      sum.sessionStarts += 1;
      const row = w(key);
      row.sessions += 1;
      row.signedIn = true;
      if ((rec.payload as { nimiqPay?: unknown } | undefined)?.nimiqPay === true) row.pay = true;
      if (sid) lastTsBySession.set(sid, rec.ts);
      return;
    }
    if (kind === ANALYTICS_EVENT_KINDS.sessionEnd) {
      if (sid) {
        const last = lastTsBySession.get(sid);
        if (last != null) credit(key, rec.roomId, rec.ts - last);
        lastTsBySession.delete(sid);
      }
      const wall = Number(rec.durationMs);
      if (Number.isFinite(wall) && wall >= 0) {
        sum.endedSessions += 1;
        sum.endedWallMs += wall;
      }
      return;
    }
    if (sid && kindContributesToActivePlay(kind)) {
      const last = lastTsBySession.get(sid);
      if (last != null) credit(key, rec.roomId, rec.ts - last);
      lastTsBySession.set(sid, rec.ts);
    }
    if (kind === ANALYTICS_EVENT_KINDS.claimBlock) {
      sum.mined += 1;
      w(key).mined += 1;
    } else if (kind === ANALYTICS_EVENT_KINDS.chat) {
      sum.chats += 1;
      w(key).chats += 1;
    } else if (kind === ANALYTICS_EVENT_KINDS.whisper) {
      sum.whispers += 1;
    } else if (kind === "design_published") {
      sum.designsPublished += 1;
    } else if (isBuildKind(kind)) {
      sum.built += 1;
      w(key).built += 1;
    }
  });

  sum.hourPlayers = hourSets.map((s) => s.size);
  slotSets.set(slot, slotSet);
  for (const [slot, set] of slotSets) {
    if (set.size > sum.peakActive) {
      sum.peakActive = set.size;
      sum.peakAt = slot * SLOT_MS;
    }
  }
  return sum;
}

const summaryCache = new Map<string, DaySummary>();
const summaryInflight = new Map<string, Promise<DaySummary | null>>();

async function getDaySummary(filePath: string, today: string): Promise<DaySummary | null> {
  let st: fs.Stats;
  try {
    st = await fs.promises.stat(filePath);
  } catch {
    return null;
  }
  const hit = summaryCache.get(filePath);
  if (hit && hit.size === st.size && hit.mtimeMs === st.mtimeMs) return hit;
  if (hit && hit.day === today && Date.now() - hit.readAt < TODAY_REFRESH_MS) return hit;
  let pending = summaryInflight.get(filePath);
  if (!pending) {
    pending = readDaySummary(filePath, st.size, st.mtimeMs)
      .then((s) => {
        summaryCache.set(filePath, s);
        return s;
      })
      .finally(() => summaryInflight.delete(filePath));
    summaryInflight.set(filePath, pending);
  }
  return pending;
}

/** All retained day summaries, oldest first, keyed by `YYYY-MM-DD`. */
async function allDaySummaries(): Promise<Map<string, DaySummary>> {
  const today = utcDay(Date.now());
  const out = new Map<string, DaySummary>();
  for (const f of listAllEventFiles()) {
    const s = await getDaySummary(f, today);
    if (s) out.set(s.day, s);
  }
  return out;
}

/** Test helper. */
export function clearStatsV2Cache(): void {
  summaryCache.clear();
  summaryInflight.clear();
  rangeCache.clear();
}

/** Read every closed day-file once so the first page load is not a full history scan. */
export async function warmStatsV2(): Promise<{ files: number; ms: number }> {
  const t0 = Date.now();
  const days = await allDaySummaries();
  return { files: days.size, ms: Date.now() - t0 };
}

export function utcDay(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function dayMs(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = dayMs(from); t <= dayMs(to) && out.length < 1000; t += DAY_MS) out.push(utcDay(t));
  return out;
}

function lunaToNim(luna: bigint): string {
  const whole = luna / 100000n;
  const frac = (luna % 100000n).toString().padStart(5, "0");
  return `${whole}.${frac}`;
}

export type StatsTotals = {
  /** Distinct signed-in wallets (guests excluded). */
  players: number;
  /** Players whose first-ever sign-in in the retained logs is inside the range. */
  newPlayers: number;
  returningPlayers: number;
  guests: number;
  sessions: number;
  activeMs: number;
  /** Mean signed-in length of sessions that ended in the range (wall time). */
  avgSessionMs: number | null;
  avgActiveMsPerPlayer: number | null;
  /** Mean of daily player counts over the range's days. */
  avgDailyPlayers: number;
  peakActive: number;
  peakAt: number | null;
  payouts: number;
  payoutNim: string;
  payoutRecipients: number;
  deadLetters: number;
  blocksMined: number;
  buildActions: number;
  chats: number;
  designsPublished: number;
  /** Players with at least one Nimiq Pay sign-in in the range. */
  payPlayers: number;
  /** Players who signed in on two or more days of the range. */
  multiDayPlayers: number;
};

export type StatsDailyPoint = {
  day: string;
  players: number;
  newPlayers: number;
  activeMs: number;
  sessions: number;
  payoutNim: string;
  blocksMined: number;
  buildActions: number;
  chats: number;
  peakActive: number;
};

export type StatsPlayerRow = {
  walletId: string;
  displayName: string;
  activeMs: number;
  daysActive: number;
  sessions: number;
  payoutNim: string;
  blocksMined: number;
  buildActions: number;
  chats: number;
  firstSeen: string | null;
  isNew: boolean;
  pay: boolean;
  /** 0–100, see `shortStayScore`. */
  shortStay: number;
};

/**
 * How long players stay. A "short stay" is a player who signed in on one day only, spent
 * under `SHORT_STAY_ACTIVE_MS` active, and has not been back for `SHORT_STAY_SETTLE_DAYS`.
 */
export type StatsLifespan = {
  /** New players in the range whose first day is at least `settleDays` old. */
  cohort: number;
  shortStays: number;
  oneDay: number;
  upToWeek: number;
  longer: number;
  shortStayBlocksMined: number;
  /** NIM paid, all time, to the range's short stays. */
  shortStayPayoutNim: string;
  settleDays: number;
};

export type PlayerLifespan = {
  walletId: string;
  firstSeen: string | null;
  lastSeen: string | null;
  daysActive: number;
  sessions: number;
  activeMs: number;
  blocksMined: number;
  buildActions: number;
  chats: number;
  payoutNim: string;
  /** 0–100: higher means the player looks like a brief, one-off visit. */
  shortStay: number;
  /** True once the player has had `settleDays` to come back. */
  settled: boolean;
  isShortStay: boolean;
  dataStart: string | null;
  settleDays: number;
};

export type StatsV2 = {
  generatedAt: number;
  from: string;
  to: string;
  days: number;
  previous: { from: string; to: string; totals: StatsTotals };
  totals: StatsTotals;
  daily: StatsDailyPoint[];
  /** `[weekday 0=Sun][hourUtc]`: mean distinct players active in that hour, over range days. */
  heatmap: number[][];
  rooms: { roomId: string; activeMs: number; players: number }[];
  /** Top players by active time (wallets; for operators, never for sharing). */
  players: StatsPlayerRow[];
  /**
   * New players in the range who came back on the next UTC day / within 7 days.
   * Only cohorts old enough to have had the chance count toward each rate.
   */
  retention: {
    nextDay: { cohort: number; returned: number };
    within7Days: { cohort: number; returned: number };
  };
  lifespan: StatsLifespan;
  /** Oldest retained day-file; first-seen dates cannot reach further back. */
  dataStart: string | null;
};

type FirstSeen = Map<string, string>;

function buildFirstSeen(all: Map<string, DaySummary>): FirstSeen {
  const first: FirstSeen = new Map();
  for (const [day, s] of all) {
    for (const [key, row] of s.wallets) {
      if (row.signedIn && !isGuest(key) && !first.has(key)) first.set(key, day);
    }
  }
  return first;
}

export const SHORT_STAY_ACTIVE_MS = 15 * 60 * 1000;
export const SHORT_STAY_SETTLE_DAYS = 3;

type Lifetime = WalletDay & { daysActive: number; firstSeen: string | null; lastSeen: string | null };

/** All-time totals for the given wallets (or every signed-in wallet when `keys` is omitted). */
function lifetimesFor(all: Map<string, DaySummary>, keys?: Set<string>): Map<string, Lifetime> {
  const out = new Map<string, Lifetime>();
  for (const [day, s] of all) {
    for (const [key, row] of s.wallets) {
      if (isGuest(key) || (keys && !keys.has(key))) continue;
      let acc = out.get(key);
      if (!acc) {
        acc = { ...emptyWalletDay(), daysActive: 0, firstSeen: null, lastSeen: null };
        out.set(key, acc);
      }
      acc.activeMs += row.activeMs;
      acc.sessions += row.sessions;
      acc.payouts += row.payouts;
      acc.payoutLuna += row.payoutLuna;
      acc.mined += row.mined;
      acc.built += row.built;
      acc.chats += row.chats;
      if (row.signedIn) {
        acc.signedIn = true;
        acc.daysActive += 1;
        if (!acc.firstSeen) acc.firstSeen = day;
        acc.lastSeen = day;
      }
    }
  }
  return out;
}

function daysAgo(day: string | null, today: string): number {
  return day ? Math.round((dayMs(today) - dayMs(day)) / DAY_MS) : 0;
}

/**
 * 0–100 blend of: few days signed in, little active time, nothing besides mining (no chat,
 * no building), and not back since. Each part is coarse on purpose so the number stays easy
 * to read: established players sit near 0, a single brief visit near 100.
 */
export function shortStayScore(a: Lifetime, today: string): number {
  const days = a.daysActive <= 1 ? 1 : a.daysActive === 2 ? 0.6 : a.daysActive <= 4 ? 0.3 : 0;
  const min = a.activeMs / 60_000;
  const time = min <= 5 ? 1 : min <= 15 ? 0.7 : min <= 60 ? 0.35 : 0;
  const breadth = a.chats > 0 && a.built > 0 ? 0 : a.chats > 0 || a.built > 0 ? 0.4 : 1;
  const away = daysAgo(a.lastSeen, today);
  const gone = away >= SHORT_STAY_SETTLE_DAYS ? 1 : away >= 1 ? 0.6 : 0.3;
  return Math.round((days * 0.35 + time * 0.3 + breadth * 0.2 + gone * 0.15) * 100);
}

function isShortStay(a: Lifetime, today: string): boolean {
  return (
    a.daysActive <= 1 &&
    a.activeMs < SHORT_STAY_ACTIVE_MS &&
    daysAgo(a.lastSeen, today) >= SHORT_STAY_SETTLE_DAYS
  );
}

function isSettled(a: Lifetime, today: string): boolean {
  return daysAgo(a.firstSeen, today) >= SHORT_STAY_SETTLE_DAYS;
}

/** All-time lifespan for one wallet across the retained Event Log. */
export async function getPlayerLifespan(address: string): Promise<PlayerLifespan> {
  const key = walletKey(address);
  const all = await allDaySummaries();
  const today = utcDay(Date.now());
  const a =
    lifetimesFor(all, new Set([key])).get(key) ??
    ({ ...emptyWalletDay(), daysActive: 0, firstSeen: null, lastSeen: null } as Lifetime);
  const settled = isSettled(a, today);
  return {
    walletId: key,
    firstSeen: a.firstSeen,
    lastSeen: a.lastSeen,
    daysActive: a.daysActive,
    sessions: a.sessions,
    activeMs: a.activeMs,
    blocksMined: a.mined,
    buildActions: a.built,
    chats: a.chats,
    payoutNim: lunaToNim(a.payoutLuna),
    shortStay: a.daysActive ? shortStayScore(a, today) : 0,
    settled,
    isShortStay: settled && a.daysActive > 0 && isShortStay(a, today),
    dataStart: all.keys().next().value ?? null,
    settleDays: SHORT_STAY_SETTLE_DAYS,
  };
}

function totalsFor(
  dayList: string[],
  all: Map<string, DaySummary>,
  firstSeen: FirstSeen
): { totals: StatsTotals; perWallet: Map<string, WalletDay & { daysActive: number }> } {
  const per = new Map<string, WalletDay & { daysActive: number }>();
  const guests = new Set<string>();
  const recipients = new Set<string>();
  let sessions = 0;
  let activeMs = 0;
  let endedSessions = 0;
  let endedWallMs = 0;
  let payouts = 0;
  let payoutLuna = 0n;
  let deadLetters = 0;
  let mined = 0;
  let built = 0;
  let chats = 0;
  let designs = 0;
  let peakActive = 0;
  let peakAt: number | null = null;
  let dailyPlayerSum = 0;
  for (const day of dayList) {
    const s = all.get(day);
    if (!s) continue;
    sessions += s.sessionStarts;
    endedSessions += s.endedSessions;
    endedWallMs += s.endedWallMs;
    payouts += s.payouts;
    payoutLuna += s.payoutLuna;
    deadLetters += s.deadLetters;
    mined += s.mined;
    built += s.built;
    chats += s.chats;
    designs += s.designsPublished;
    if (s.peakActive > peakActive) {
      peakActive = s.peakActive;
      peakAt = s.peakAt;
    }
    let dayPlayers = 0;
    for (const [key, row] of s.wallets) {
      if (row.payouts > 0) recipients.add(key);
      if (isGuest(key)) {
        if (row.signedIn) guests.add(key);
        activeMs += row.activeMs;
        continue;
      }
      if (row.signedIn) dayPlayers += 1;
      activeMs += row.activeMs;
      let acc = per.get(key);
      if (!acc) {
        acc = { ...emptyWalletDay(), daysActive: 0 };
        per.set(key, acc);
      }
      acc.activeMs += row.activeMs;
      acc.sessions += row.sessions;
      acc.payouts += row.payouts;
      acc.payoutLuna += row.payoutLuna;
      acc.mined += row.mined;
      acc.built += row.built;
      acc.chats += row.chats;
      if (row.signedIn) {
        acc.signedIn = true;
        acc.daysActive += 1;
      }
      if (row.pay) acc.pay = true;
    }
    dailyPlayerSum += dayPlayers;
  }
  const range = new Set(dayList);
  let players = 0;
  let newPlayers = 0;
  let payPlayers = 0;
  let multiDayPlayers = 0;
  for (const [key, acc] of per) {
    if (!acc.signedIn) continue;
    players += 1;
    if (acc.daysActive >= 2) multiDayPlayers += 1;
    if (acc.pay) payPlayers += 1;
    const f = firstSeen.get(key);
    if (f && range.has(f)) newPlayers += 1;
  }
  const playerActive = [...per.values()]
    .filter((a) => a.signedIn)
    .reduce((n, a) => n + a.activeMs, 0);
  return {
    perWallet: per,
    totals: {
      players,
      newPlayers,
      returningPlayers: players - newPlayers,
      guests: guests.size,
      sessions,
      activeMs,
      avgSessionMs: endedSessions ? Math.round(endedWallMs / endedSessions) : null,
      avgActiveMsPerPlayer: players ? Math.round(playerActive / players) : null,
      avgDailyPlayers: dayList.length ? Math.round((dailyPlayerSum / dayList.length) * 10) / 10 : 0,
      peakActive,
      peakAt,
      payouts,
      payoutNim: lunaToNim(payoutLuna),
      payoutRecipients: recipients.size,
      deadLetters,
      blocksMined: mined,
      buildActions: built,
      chats,
      designsPublished: designs,
      payPlayers,
      multiDayPlayers,
    },
  };
}

function signedInPlayers(s: DaySummary | undefined): Set<string> {
  const out = new Set<string>();
  if (!s) return out;
  for (const [key, row] of s.wallets) if (row.signedIn && !isGuest(key)) out.add(key);
  return out;
}

async function buildStatsV2(requestedFrom: string, to: string): Promise<StatsV2> {
  const all = await allDaySummaries();
  // Nothing exists before the oldest retained file; start there so "all time" and its
  // previous-period comparison mean something.
  const dataStart: string | undefined = all.keys().next().value;
  const from = dataStart && requestedFrom < dataStart && dataStart <= to ? dataStart : requestedFrom;
  const firstSeen = buildFirstSeen(all);
  const today = utcDay(Date.now());
  const dayList = daysBetween(from, to);
  const span = dayList.length;
  const prevTo = utcDay(dayMs(from) - DAY_MS);
  const prevFrom = utcDay(dayMs(from) - span * DAY_MS);
  const cur = totalsFor(dayList, all, firstSeen);
  const prev = totalsFor(daysBetween(prevFrom, prevTo), all, firstSeen);

  const daily: StatsDailyPoint[] = dayList.map((day) => {
    const s = all.get(day);
    const players = signedInPlayers(s);
    let newPlayers = 0;
    let activeMs = 0;
    for (const key of players) if (firstSeen.get(key) === day) newPlayers += 1;
    if (s) for (const row of s.wallets.values()) activeMs += row.activeMs;
    return {
      day,
      players: players.size,
      newPlayers,
      activeMs,
      sessions: s?.sessionStarts ?? 0,
      payoutNim: lunaToNim(s?.payoutLuna ?? 0n),
      blocksMined: s?.mined ?? 0,
      buildActions: s?.built ?? 0,
      chats: s?.chats ?? 0,
      peakActive: s?.peakActive ?? 0,
    };
  });

  const heatSum = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const heatDays = Array.from({ length: 7 }, () => 0);
  for (const day of dayList) {
    const s = all.get(day);
    if (!s) continue;
    const wd = new Date(dayMs(day)).getUTCDay();
    heatDays[wd] += 1;
    s.hourPlayers.forEach((n, h) => {
      heatSum[wd]![h] += n;
    });
  }
  const heatmap = heatSum.map((row, wd) =>
    row.map((n) => (heatDays[wd] ? Math.round((n / heatDays[wd]!) * 10) / 10 : 0))
  );

  const roomAgg = new Map<string, { activeMs: number; players: Set<string> }>();
  for (const day of dayList) {
    const s = all.get(day);
    if (!s) continue;
    for (const [roomId, r] of s.rooms) {
      let acc = roomAgg.get(roomId);
      if (!acc) {
        acc = { activeMs: 0, players: new Set() };
        roomAgg.set(roomId, acc);
      }
      acc.activeMs += r.activeMs;
      for (const p of r.players) acc.players.add(p);
    }
  }
  const rooms = [...roomAgg.entries()]
    .map(([roomId, r]) => ({ roomId, activeMs: r.activeMs, players: r.players.size }))
    .sort((a, b) => b.activeMs - a.activeMs)
    .slice(0, 15);

  const rangeSet = new Set(dayList);
  const topRows = [...cur.perWallet.entries()]
    .filter(([, a]) => a.signedIn)
    .sort((a, b) => b[1].activeMs - a[1].activeMs)
    .slice(0, 100);
  const cohortKeys = new Set<string>();
  for (const [key, f] of firstSeen) if (rangeSet.has(f)) cohortKeys.add(key);
  for (const [key] of topRows) cohortKeys.add(key);
  const lifetimes = lifetimesFor(all, cohortKeys);
  const players: StatsPlayerRow[] = topRows.map(([walletId, a]) => {
      const f = firstSeen.get(walletId) ?? null;
      const life = lifetimes.get(walletId);
      return {
        walletId,
        displayName: walletId,
        activeMs: a.activeMs,
        daysActive: a.daysActive,
        sessions: a.sessions,
        payoutNim: lunaToNim(a.payoutLuna),
        blocksMined: a.mined,
        buildActions: a.built,
        chats: a.chats,
        firstSeen: f,
        isNew: f != null && rangeSet.has(f),
        pay: a.pay,
        shortStay: life ? shortStayScore(life, today) : 0,
      };
    });

  const lifespan: StatsLifespan = {
    cohort: 0,
    shortStays: 0,
    oneDay: 0,
    upToWeek: 0,
    longer: 0,
    shortStayBlocksMined: 0,
    shortStayPayoutNim: "0.00000",
    settleDays: SHORT_STAY_SETTLE_DAYS,
  };
  let shortStayLuna = 0n;
  for (const key of cohortKeys) {
    const f = firstSeen.get(key);
    const life = lifetimes.get(key);
    if (!f || !rangeSet.has(f) || !life || !isSettled(life, today)) continue;
    lifespan.cohort += 1;
    const span = daysAgo(life.firstSeen, life.lastSeen ?? today) + 1;
    if (isShortStay(life, today)) {
      lifespan.shortStays += 1;
      lifespan.shortStayBlocksMined += life.mined;
      shortStayLuna += life.payoutLuna;
    } else if (life.daysActive <= 1) lifespan.oneDay += 1;
    else if (span <= 7) lifespan.upToWeek += 1;
    else lifespan.longer += 1;
  }
  lifespan.shortStayPayoutNim = lunaToNim(shortStayLuna);

  const retention = {
    nextDay: { cohort: 0, returned: 0 },
    within7Days: { cohort: 0, returned: 0 },
  };
  const presence = new Map<string, Set<string>>();
  const present = (day: string): Set<string> => {
    let set = presence.get(day);
    if (!set) {
      set = signedInPlayers(all.get(day));
      presence.set(day, set);
    }
    return set;
  };
  for (const [key, f] of firstSeen) {
    if (!rangeSet.has(f)) continue;
    const t = dayMs(f);
    if (utcDay(t + DAY_MS) < today) {
      retention.nextDay.cohort += 1;
      if (present(utcDay(t + DAY_MS)).has(key)) retention.nextDay.returned += 1;
    }
    if (utcDay(t + 7 * DAY_MS) < today) {
      retention.within7Days.cohort += 1;
      for (let i = 1; i <= 7; i++) {
        if (present(utcDay(t + i * DAY_MS)).has(key)) {
          retention.within7Days.returned += 1;
          break;
        }
      }
    }
  }

  return {
    generatedAt: Date.now(),
    from,
    to,
    days: span,
    previous: { from: prevFrom, to: prevTo, totals: prev.totals },
    totals: cur.totals,
    daily,
    heatmap,
    rooms,
    players,
    retention,
    lifespan,
    dataStart: dataStart ?? null,
  };
}

const rangeCache = new Map<string, { expiresAt: number; value: StatsV2 }>();
const RANGE_CACHE_MAX = 64;

/** Range stats for UTC days `from`..`to` inclusive (`YYYY-MM-DD`). */
export async function getStatsV2(from: string, to: string): Promise<StatsV2> {
  const key = `${from}|${to}`;
  const now = Date.now();
  const hit = rangeCache.get(key);
  if (hit && hit.expiresAt > now) return hit.value;
  const value = await buildStatsV2(from, to);
  const live = to >= utcDay(now);
  for (const [k, v] of rangeCache) if (v.expiresAt <= now) rangeCache.delete(k);
  while (rangeCache.size >= RANGE_CACHE_MAX) {
    const oldest = rangeCache.keys().next().value;
    if (oldest === undefined) break;
    rangeCache.delete(oldest);
  }
  rangeCache.set(key, { expiresAt: now + (live ? TODAY_REFRESH_MS : 6 * 60 * 60 * 1000), value });
  return value;
}

export function isUtcDayString(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(dayMs(v));
}
