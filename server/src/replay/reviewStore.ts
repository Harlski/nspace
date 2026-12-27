/**
 * What admins add to Session Replay: their own limits for Automation Review, what they decided
 * about a player there, and saved filters. The limits stay in this file: written down in the
 * code, they would tell people how to stay below them.
 */
import { randomBytes } from "node:crypto";
import { asList, asMap, jsonStore } from "./jsonStore.js";

export const CLUES = ["steady", "route", "longest", "still", "silent"] as const;
export type Clue = (typeof CLUES)[number];
export type Limits = Partial<Record<Clue, number>> & { minMined?: number };

export type Decision = { at: number; by: string; note: string; verdict: "person" | "watch" };
export type SavedFilter = { id: string; name: string; query: string; by: string; at: number };

const MAX_FILTERS = 50;
const MAX_NOTE = 500;

const store = jsonStore("replay-review.json", "REPLAY_REVIEW_STORE_FILE", (raw) => ({
  limits: asMap<number>(raw.limits) as Limits,
  decisions: asMap<Decision>(raw.decisions),
  filters: asList<SavedFilter>(raw.filters),
}));

const key = (wallet: string): string => wallet.replace(/\s+/g, "").toUpperCase();

function words(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

export function reviewLimits(): Limits {
  return store.read().limits;
}

export function setReviewLimits(raw: Record<string, unknown>): Limits {
  store.change((data) => {
    const limits: Limits = {};
    for (const k of [...CLUES, "minMined"] as const) {
      const n = Number(raw[k]);
      if (raw[k] !== null && raw[k] !== "" && raw[k] !== undefined && Number.isFinite(n) && n >= 0) limits[k] = n;
    }
    data.limits = limits;
  });
  return reviewLimits();
}

export function reviewDecision(wallet: string): Decision | null {
  return store.read().decisions[key(wallet)] ?? null;
}

/** `verdict` null takes the decision back. */
export function setReviewDecision(wallet: string, by: string, verdict: unknown, note: unknown): Decision | null {
  store.change(({ decisions }) => {
    if (verdict === "person" || verdict === "watch") decisions[key(wallet)] = { at: Date.now(), by, verdict, note: words(note, MAX_NOTE) };
    else delete decisions[key(wallet)];
  });
  return reviewDecision(wallet);
}

export function savedFilters(): SavedFilter[] {
  return store.read().filters;
}

/** Null when there is no name, no filter, or no room for another. */
export function saveFilter(by: string, rawName: unknown, rawQuery: unknown): SavedFilter | null {
  const name = words(rawName, 60);
  const query = typeof rawQuery === "string" ? new URLSearchParams(rawQuery).toString().slice(0, 500) : "";
  if (!name || !query || savedFilters().length >= MAX_FILTERS) return null;
  const filter: SavedFilter = { id: randomBytes(6).toString("hex"), name, query, by, at: Date.now() };
  store.change((data) => data.filters.push(filter));
  return filter;
}

export function dropFilter(id: string): void {
  store.change((data) => {
    data.filters = data.filters.filter((f) => f.id !== id);
  });
}
