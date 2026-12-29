/** What players can listen to and rate. The same ids are in `server/src/sound/catalog.ts` (tested there). */
import type { ClipId } from "./engine.js";
import type { TrackId } from "./rules.js";
import type { SoundChannel } from "./settings.js";

export type SoundSample = { track: TrackId } | { clips: readonly ClipId[] };
/** `sample` is null for ideas about the whole soundscape. */
export type FeedbackItem = { id: string; channel: SoundChannel | null; sample: SoundSample | null };

const music = (track: TrackId): FeedbackItem => ({ id: `music-${track}`, channel: "music", sample: { track } });
const effect = (id: string, clips: readonly ClipId[]): FeedbackItem => ({ id, channel: "effects", sample: { clips } });

export const FEEDBACK_ITEMS: readonly FeedbackItem[] = [
  music("commons"),
  music("night"),
  music("pixel"),
  music("field"),
  music("wilds"),
  effect("room-warp", ["room-warp"]),
  effect("nim-received", ["nim-received"]),
  effect("block-place", ["block-place"]),
  effect("block-remove", ["block-remove"]),
  effect("gold-knock", ["gold-knock"]),
  effect("whisper", ["whisper"]),
  effect("goal", ["goal"]),
  effect("achievement", ["achievement"]),
  effect("countdown", ["countdown-3", "countdown-2", "countdown-1", "countdown-go"]),
  effect("mosquito-pass", ["mosquito-pass"]),
  effect("ball-kick", ["ball-kick"]),
  effect("wilds-warning", ["wilds-warning"]),
  effect("wilds-hit", ["wilds-hit"]),
  effect("level-up", ["level-up"]),
  effect("wilds-portal", ["portal-pull", "portal-pop"]),
  { id: "general", channel: null, sample: null },
];

export const FEEDBACK_RATINGS = ["love", "fine", "change"] as const;
export type FeedbackRating = (typeof FEEDBACK_RATINGS)[number];
export const FEEDBACK_REASONS = ["loud", "quiet", "often", "long", "harsh", "dull", "misfit"] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];
export const FEEDBACK_COMMENT_MAX = 500;
