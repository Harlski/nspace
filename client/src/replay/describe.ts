import type { Mark, MarkKind, RoomPart, Stretch } from "./api.js";

export type EventGroup = "story" | "snags" | "did" | "said" | "rooms";

export const EVENT_GROUPS: readonly { id: EventGroup; label: string }[] = [
  { id: "story", label: "In short" },
  { id: "snags", label: "Snags" },
  { id: "did", label: "Actions" },
  { id: "said", label: "Chat" },
  { id: "rooms", label: "Rooms" },
];

const GROUP: Record<MarkKind, EventGroup | null> = {
  blocked: "snags",
  repeat: "snags",
  mine_left: "snags",
  mine_empty: "snags",
  refused: "snags",
  mine: "did",
  build: "did",
  earn: "did",
  play: "did",
  other: "did",
  gate: "did",
  chat: "said",
  whisper: "said",
  arrive: "rooms",
  // On the map only: far too many to read as a list.
  click: null,
  mine_start: null,
};

export function groupOf(m: Mark): EventGroup | null {
  return GROUP[m.k];
}

function words(kind: string | undefined): string {
  const t = (kind ?? "").replace(/[-_]/g, " ").trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : "Something else";
}

function nim(luna: string | undefined): string {
  const n = Number(luna);
  return Number.isFinite(n) && n > 0 ? ` (${n / 100_000} NIM)` : "";
}

export function describeMark(m: Mark): string {
  switch (m.k) {
    case "click":
      return "Clicked to walk";
    case "blocked":
      return `Clicked a tile with no way to it${(m.n ?? 1) > 1 ? `, ${m.n} times` : ""}`;
    case "repeat":
      return `Clicked the same tile ${m.n ?? 3} times`;
    case "mine_start":
      return "Started mining";
    case "mine_left":
      return "Started mining and did not finish";
    case "mine_empty":
      return `Clicked a block with no NIM left${(m.n ?? 1) > 1 ? `, ${m.n} times` : ""}`;
    case "refused":
      return `Was told no${m.kind ? ` (${m.kind})` : ""}: ${/^[a-z0-9_-]+$/.test(m.text ?? "") ? words(m.text) : (m.text ?? "no reason given")}`;
    case "mine":
      return `Mined a block${nim(m.luna)}`;
    case "earn":
      return `Earned${nim(m.luna) || " NIM"}`;
    case "other":
      // Named after the code: "rooms-modal", "bag-menu".
      if (m.kind === "window") return `Opened the ${(m.text ?? "").replace(/-(modal|dialog|panel|menu|window|sheet|popup)$/, "").replace(/-/g, " ")} window`;
      return m.text || words(m.kind);
    case "play":
      return m.text || words(m.kind);
    case "build":
      return words(m.kind);
    case "chat":
      return `${m.by ? `${m.by}: ` : ""}${m.text ? `“${m.text}”` : "Said something"}`;
    case "whisper":
      return "Sent a private message";
    case "gate":
      return "Went through a gate";
    case "arrive":
      return m.again ? "Connected again" : "Teleported";
  }
}

/** `40 s`, `12 min`, `1 h 5 min` */
export function howLong(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

export function describeStretch(s: Stretch): string {
  const n = (one: string, many: string): string => `${s.n.toLocaleString("en")} ${s.n === 1 ? one : many}`;
  const did = {
    mine: s.n > 0 ? `Mined ${n("block", "blocks")}` : "Tried to mine",
    build: `Built, ${n("change", "changes")}`,
    play: "Played",
    talk: `Said ${n("thing", "things")}`,
    walk: "Walked around",
    idle: "Did nothing",
  }[s.k];
  const snags = s.snags ? `, ${s.snags} ${s.snags === 1 ? "snag" : "snags"}` : "";
  return `${did} in ${howLong(s.t1 - s.t0)}${snags}`.replace(/^(Played|Walked around|Did nothing) in/, "$1 for");
}

export type EventRow = { t: number; text: string; roomId: string };

/** The events of one group, in order. Rooms come from the visit's rooms: older logs have no arrivals. */
export function eventRows(
  group: EventGroup,
  marks: readonly Mark[],
  rooms: readonly RoomPart[],
  stretches: readonly Stretch[] = []
): EventRow[] {
  if (group === "story") return stretches.map((s) => ({ t: s.t0, text: describeStretch(s), roomId: s.roomId }));
  const rows = marks
    .filter((m) => groupOf(m) === group && !(m.k === "arrive" && rooms.some((r) => r.t0 === m.t)))
    .map((m) => ({ t: m.t, text: describeMark(m), roomId: m.roomId }));
  if (group !== "rooms") return rows;
  const entered = rooms.map((r, i) => ({ t: r.t0, text: i === 0 ? "Started here" : "Entered", roomId: r.roomId }));
  return [...entered, ...rows].sort((a, b) => a.t - b.t);
}
