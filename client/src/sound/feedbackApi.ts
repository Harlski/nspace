/** Sends and reads this player's feedback on the sounds. */
import { resolveApiBaseUrl } from "../net/apiBase.js";
import type { FeedbackRating, FeedbackReason, SoundSample } from "./feedbackCatalog.js";

export type SoundAnswer = { rating: FeedbackRating | null; reasons: FeedbackReason[]; comment: string };

/** What the game lends the Sound window, set once it runs. */
type Host = {
  /** Empty for guests: feedback is credited to a wallet. */
  token: () => string;
  /** Plays a sound to judge it. Returns how to stop it, or null when there is no audio. */
  preview: (sample: SoundSample, onEnd: () => void) => (() => void) | null;
};
let host: Host | null = null;
export function setSoundFeedbackHost(next: Host | null): void {
  host = next;
  hintChanged();
}
/** A red dot leads the player to the feedback (avatar, Sound, button) until they have opened it once. */
const FOUND_KEY = "nspace_sound_feedback_found";
let found = false;
const hintListeners = new Set<() => void>();
const hintChanged = (): void => hintListeners.forEach((fn) => fn());
export function showFeedbackHint(): boolean {
  if (found || !canSendFeedback()) return false;
  try {
    found = localStorage.getItem(FOUND_KEY) === "1";
  } catch {
    /* no storage: the dot is gone until the page reloads */
  }
  return !found;
}
export function feedbackFound(): void {
  if (!showFeedbackHint()) return;
  found = true;
  try {
    localStorage.setItem(FOUND_KEY, "1");
  } catch {
    /* as above */
  }
  hintChanged();
}
export function onFeedbackHint(fn: () => void): () => void {
  hintListeners.add(fn);
  return () => void hintListeners.delete(fn);
}

export const canSendFeedback = (): boolean => !!host?.token();
export const previewSound: Host["preview"] = (sample, onEnd) => host?.preview(sample, onEnd) ?? null;

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${resolveApiBaseUrl() || ""}/api/sound-feedback/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${host?.token() ?? ""}`, "content-type": "application/json" },
  });
}

/** Never throws; empty when it could not be read. */
export async function loadMyAnswers(): Promise<Map<string, SoundAnswer>> {
  try {
    const res = await request("mine");
    if (!res.ok) return new Map();
    const { answers } = (await res.json()) as { answers: (SoundAnswer & { sound: string })[] };
    return new Map(answers.map(({ sound, ...a }) => [sound, a]));
  } catch {
    return new Map();
  }
}

export async function sendAnswer(sound: string, answer: SoundAnswer & { volume: number | null }): Promise<"ok" | "busy" | "failed"> {
  try {
    const res = await request(encodeURIComponent(sound), { method: "PUT", body: JSON.stringify(answer) });
    return res.ok ? "ok" : res.status === 429 ? "busy" : "failed";
  } catch {
    return "failed";
  }
}
