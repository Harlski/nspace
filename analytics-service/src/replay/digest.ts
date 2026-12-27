/**
 * A visit in as few lines as it can be told, for an AI service to read (ADR 0033). This side
 * gives addresses and texts as they are in the log. The game server, which knows names and what
 * each player chose, takes out what may not be handed on.
 */
import { getSurroundings } from "./around.js";
import { getFirstSteps, type FirstSteps } from "./firstSteps.js";
import { getSessionReplay, listReplaySessions, type SessionList, type SessionQuery, type SessionReplay, type VisitRow } from "./replayIndex.js";
import type { Mark } from "./sessionScan.js";

/** Most lines for a visit that is looked at by itself, and for one of many. */
const LINES_ALONE = 400;
const LINES_OF_MANY = 24;
export const MAX_VISITS = 40;
/** Said by others close enough in time to be about this visit. */
const MAX_OVERHEARD = 80;

export type DigestLine = {
  /** Ms after the visit began. */
  t: number;
  what: string;
  roomId: string;
  /** How long it went on. */
  ms?: number;
  n?: number;
  snags?: number;
  /** Something a player wrote, a reason that may quote one, or what they did in a game. */
  text?: string;
  /** Who said it, when it was somebody else. */
  by?: string;
};

export type Digest = {
  visit: Pick<
    VisitRow,
    | "address" | "sessionId" | "day" | "startedAt" | "device" | "nimiqPay" | "rooms" | "activeMs"
    | "clicks" | "mined" | "built" | "chats" | "blocked" | "repeats" | "mineLeft" | "mineEmpty" | "refused" | "leftAfterSnag"
  > & { lastedMs: number };
  lines: DigestLine[];
  /** Lines that were left out. */
  cut: number;
};

/** Lower is kept first when there are too many lines. */
const KEEP: Record<string, number> = { refused: 0, chat: 0, enter: 0, blocked: 1, repeat: 1, mine_left: 1, mine_empty: 1 };

function markLine(m: Mark, start: number): DigestLine | null {
  const line = { t: m.t - start, what: m.k as string, roomId: m.roomId, ...(m.n ? { n: m.n } : {}) };
  switch (m.k) {
    case "blocked":
    case "repeat":
    case "mine_left":
    case "mine_empty":
      return line;
    case "refused":
      return { ...line, what: m.kind ? `refused: ${m.kind}` : "refused", text: m.text ?? "" };
    case "chat":
      return { ...line, text: m.text ?? "" };
    case "play":
      return { ...line, text: m.text ?? "" };
    case "other":
      return { ...line, what: m.kind ?? "other", ...(m.text ? { text: m.text } : {}) };
    default:
      return null;
  }
}

/** The same thing again and again in one room is one line with a count. */
function joinRepeats(lines: DigestLine[]): DigestLine[] {
  const out: DigestLine[] = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (last && !l.by && last.what === l.what && last.roomId === l.roomId && last.text === l.text && l.what !== "chat") {
      last.n = (last.n ?? 1) + (l.n ?? 1);
    } else out.push({ ...l });
  }
  return out;
}

export function digestOf(replay: SessionReplay, maxLines: number, overheard: DigestLine[] = []): Digest {
  const v = replay.session;
  const start = v.startedAt;
  const all = joinRepeats(
    [
      ...replay.rooms.map((r) => ({ t: r.t0 - start, what: "enter", roomId: r.roomId, ms: r.t1 - r.t0 })),
      ...replay.stretches.map((s) => ({
        t: s.t0 - start,
        what: `stretch: ${s.k}`,
        roomId: s.roomId,
        ms: s.t1 - s.t0,
        n: s.n,
        ...(s.snags ? { snags: s.snags } : {}),
      })),
      ...replay.marks.flatMap((m) => markLine(m, start) ?? []),
      ...overheard,
    ].sort((a, b) => a.t - b.t)
  );
  const rank = (l: DigestLine): number => (l.by ? 2 : (KEEP[l.what.split(":")[0]!] ?? 1));
  let lines = all;
  if (all.length > maxLines) {
    const kept = new Set([...all].sort((a, b) => rank(a) - rank(b) || a.t - b.t).slice(0, maxLines));
    lines = all.filter((l) => kept.has(l));
  }
  const { address, sessionId, day, startedAt, device, nimiqPay, rooms, activeMs, clicks, mined, built, chats, blocked, repeats, mineLeft, mineEmpty, refused, leftAfterSnag } = v;
  return {
    visit: {
      address, sessionId, day, startedAt, device, nimiqPay, rooms, activeMs, clicks, mined, built, chats, blocked, repeats, mineLeft, mineEmpty, refused, leftAfterSnag,
      lastedMs: Math.max(v.endedAt ?? v.lastAt, startedAt) - startedAt,
    },
    lines,
    cut: all.length - lines.length,
  };
}

/** One visit, with what others said around it. */
export async function getVisitDigest(sessionId: string, day?: string): Promise<Digest | null> {
  const replay = await getSessionReplay(sessionId, day);
  if (!replay) return null;
  const start = replay.session.startedAt;
  const around = await getSurroundings(sessionId, day);
  const overheard = (around?.players ?? [])
    .flatMap((p) => p.marks.filter((m) => m.k === "chat").map((m) => ({ ...markLine(m, start)!, by: p.address })))
    .sort((a, b) => a.t - b.t)
    .slice(0, MAX_OVERHEARD);
  return digestOf(replay, LINES_ALONE, overheard);
}

export type ManyDigests = {
  /** Over every visit that matches, not only the ones below. */
  summary: SessionList["summary"] | Omit<FirstSteps, "visits">;
  total: number;
  visits: Digest[];
};

/** Up to {@link MAX_VISITS} visits spread evenly over all that match. `newOnly`: first visits. */
export async function getManyDigests(q: SessionQuery & { newOnly?: boolean }): Promise<ManyDigests> {
  let rows: VisitRow[];
  let summary: ManyDigests["summary"];
  if (q.newOnly) {
    const { visits, ...rest } = await getFirstSteps(q.from, q.to, { device: q.device });
    [rows, summary] = [visits, rest];
  } else {
    const list = await listReplaySessions({ ...q, offset: 0, limit: Number.MAX_SAFE_INTEGER });
    [rows, summary] = [list.sessions, list.summary];
  }
  const n = Math.min(MAX_VISITS, rows.length);
  const visits: Digest[] = [];
  for (let i = 0; i < n; i++) {
    const row = rows[Math.floor((i * rows.length) / n)]!;
    const replay = await getSessionReplay(row.sessionId, row.day);
    if (replay) visits.push(digestOf(replay, LINES_OF_MANY));
  }
  return { summary, total: rows.length, visits };
}
