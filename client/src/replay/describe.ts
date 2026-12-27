import type { Mark, MarkKind, RoomPart } from "./api.js";

export type EventGroup = "snags" | "did" | "said" | "rooms";

export const EVENT_GROUPS: readonly { id: EventGroup; label: string }[] = [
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
  mine: "did",
  build: "did",
  earn: "did",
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
  const t = (kind ?? "").replace(/_/g, " ").trim();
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
    case "mine":
      return `Mined a block${nim(m.luna)}`;
    case "earn":
      return `Earned${nim(m.luna) || " NIM"}`;
    case "build":
    case "other":
      return words(m.kind);
    case "chat":
      return m.text ? `“${m.text}”` : "Said something";
    case "whisper":
      return "Sent a private message";
    case "gate":
      return "Went through a gate";
    case "arrive":
      return m.again ? "Connected again" : "Teleported";
  }
}

export type EventRow = { t: number; text: string; roomId: string };

/** The events of one group, in order. Rooms come from the visit's rooms: older logs have no arrivals. */
export function eventRows(group: EventGroup, marks: readonly Mark[], rooms: readonly RoomPart[]): EventRow[] {
  const rows = marks
    .filter((m) => groupOf(m) === group && !(m.k === "arrive" && rooms.some((r) => r.t0 === m.t)))
    .map((m) => ({ t: m.t, text: describeMark(m), roomId: m.roomId }));
  if (group !== "rooms") return rows;
  const entered = rooms.map((r, i) => ({ t: r.t0, text: i === 0 ? "Started here" : "Entered", roomId: r.roomId }));
  return [...entered, ...rows].sort((a, b) => a.t - b.t);
}
