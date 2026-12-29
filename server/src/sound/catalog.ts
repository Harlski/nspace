/**
 * Every sound players can give feedback on, for `/admin/sound` and its brief. The client has the same
 * ids in `client/src/sound/feedbackCatalog.ts` (tested).
 *
 * `version` is the start of the SHA-256 of the files. Feedback keeps the version it was about, so an
 * opinion on a sound that has been replaced is never counted for the new one. A test fails when a
 * file changes and its version here does not.
 */
export type SoundKind = "music" | "effect" | "general";

export type SoundInfo = {
  id: string;
  kind: SoundKind;
  name: string;
  /** When players hear it. */
  when: string;
  /** In `client/src/sound/assets/`. */
  files: readonly string[];
  version: string;
};

/** Ideas that are not about one sound. */
export const GENERAL_SOUND_ID = "general";

export const SOUND_CATALOG: readonly SoundInfo[] = [
  { id: "music-commons", kind: "music", name: "Music: most rooms", when: "In the Hub, the Commons and player rooms by day", files: ["music-commons.mp3"], version: "eef7e884" },
  { id: "music-night", kind: "music", name: "Music: night", when: "In the same rooms while their sky is dark", files: ["music-night.mp3"], version: "8df1786f" },
  { id: "music-pixel", kind: "music", name: "Music: Pixel", when: "In Pixel and Canvas", files: ["music-pixel.mp3"], version: "989b69af" },
  { id: "music-field", kind: "music", name: "Music: Play Field", when: "On the Play Field and in soccer matches", files: ["music-field.mp3"], version: "aa0e7633" },
  { id: "music-wilds", kind: "music", name: "Music: The Wilds", when: "Everywhere in The Wilds", files: ["music-wilds.mp3"], version: "47dc2210" },
  { id: "room-warp", kind: "effect", name: "Changing rooms", when: "The new room grows in around you", files: ["room-warp.mp3"], version: "950e25cb" },
  { id: "nim-received", kind: "effect", name: "Receiving NIM", when: "A block claim or a goal reward pays", files: ["nim-received.mp3"], version: "6ccc891a" },
  { id: "block-place", kind: "effect", name: "Placing a block", when: "Your block lands, also the knock of a die on the floor", files: ["block-place.mp3"], version: "a147e782" },
  { id: "block-remove", kind: "effect", name: "Removing a block", when: "You take a block of the room away", files: ["block-remove.mp3"], version: "96b2d00d" },
  { id: "gold-knock", kind: "effect", name: "Mining", when: "You knock on a gold block while you mine it, every 0.8 seconds", files: ["gold-knock.mp3"], version: "e69847cd" },
  { id: "whisper", kind: "effect", name: "Whisper", when: "Someone whispers to you, also in a background tab", files: ["whisper.mp3"], version: "0caf59d1" },
  { id: "goal", kind: "effect", name: "Goal", when: "A goal on the Play Field or in a match, for everyone in the room", files: ["goal.mp3"], version: "01339fb3" },
  { id: "achievement", kind: "effect", name: "Achievement", when: "You unlock an achievement", files: ["achievement.mp3"], version: "d73307f6" },
  { id: "countdown", kind: "effect", name: "Countdown", when: "3, 2, 1, go before a match, a kickoff or a Mosquito Tag round", files: ["countdown-3.mp3", "countdown-2.mp3", "countdown-1.mp3", "countdown-go.mp3"], version: "2299b0b7" },
  { id: "mosquito-pass", kind: "effect", name: "Mosquito passed", when: "The Mosquito goes to another player in Mosquito Tag", files: ["mosquito-pass.mp3"], version: "5059b2d3" },
  { id: "ball-kick", kind: "effect", name: "Ball kick", when: "A ball near you is kicked, quieter with distance", files: ["ball-kick.mp3"], version: "f577a576" },
  { id: "wilds-warning", kind: "effect", name: "Wilds: warning", when: "An attack is coming down on your tile", files: ["wilds-warning.mp3"], version: "2a876bb7" },
  { id: "wilds-hit", kind: "effect", name: "Wilds: hit", when: "Your swing lands, many times in a fight", files: ["wilds-hit.mp3"], version: "e916b8c7" },
  { id: "level-up", kind: "effect", name: "Wilds: level up", when: "You reach a new level", files: ["level-up.mp3"], version: "efdd84aa" },
  { id: "wilds-portal", kind: "effect", name: "Wilds: portal", when: "Leaving the Overspace after a knockout: stuck in the portal, then free", files: ["portal-pull.mp3", "portal-pop.mp3"], version: "345e35c5" },
  { id: GENERAL_SOUND_ID, kind: "general", name: "Anything else", when: "Missing sounds and ideas for the whole soundscape", files: [], version: "1" },
];

const BY_ID = new Map(SOUND_CATALOG.map((s) => [s.id, s]));
export const soundInfo = (id: string): SoundInfo | undefined => BY_ID.get(id);

export const SOUND_RATINGS = { love: "Love it", fine: "It is fine", change: "Change it" } as const;
export type SoundRating = keyof typeof SOUND_RATINGS;

export const SOUND_REASONS = {
  loud: "Too loud",
  quiet: "Too quiet",
  often: "Too often",
  long: "Too long",
  harsh: "Harsh",
  dull: "Boring",
  misfit: "Does not fit",
} as const;
export type SoundReason = keyof typeof SOUND_REASONS;

export const SOUND_COMMENT_MAX = 500;
