/** Code-defined achievements (v1 - not admin-editable). */

import type { AchievementFeatureDependency } from "./achievementAvailability.js";
import { HUB_ROOM_ID } from "./roomLayouts.js";

export const ACHIEVEMENT_COLLECTION = "Achievements";
export const COMMONS_ROOM_ID = HUB_ROOM_ID;

/** Achievement-only cosmetic catalog entries seeded at init. */

export type AchievementCategory =
  | "onboarding"
  | "commons_build"
  | "mining"
  | "pixel"
  | "football_match"
  | "football_free_play"
  | "mosquito_tag"
  | "social"
  | "exploration"
  | "worldcraft"
  | "play_space"
  | "cosmetics"
  | "meta"
  | "misc"
  | "wilds"
  | "forum"
  | "land";

export type AchievementCategoryGroup = "minigames" | "building";

export type AchievementCounterKey =
  | "blocks_placed"
  | "blocks_placed_commons"
  | "blocks_mined"
  | "mine_cooldown_attempts"
  | "billboard_dwell_ms"
  | "pixels_painted"
  | "pixel_monochrome_streak"
  | "matches_won"
  | "matches_played"
  | "match_win_streak"
  | "field_goals_scored"
  | "field_goal_daily_streak"
  | "chat_messages_sent"
  | "wilds_kills"
  | "wilds_gathered"
  | "wilds_cooked"
  | "mine_jackpots"
  | "forum_likers";

export type AchievementEventKey =
  | "enter_commons"
  | "open_profile"
  | "open_wardrobe"
  | "equip_cosmetic"
  | "send_emote"
  | "visit_room"
  | "create_room"
  | "match_won"
  | "match_lost"
  | "match_draw"
  | "challenge_raised"
  | "challenge_accepted"
  | "golden_goal_win"
  | "opponent_left_win"
  | "match_clean_sheet"
  | "match_comeback_win"
  | "golden_patience_win"
  | "match_full_time"
  | "match_own_goal_win"
  | "handshake_rival"
  | "field_goal_rush_hour"
  | "field_underdog_country"
  | "match_goals_peak_1"
  | "match_goals_peak_2"
  | "match_goals_peak_3"
  | "match_goals_peak_5"
  | "match_goals_peak_10"
  | "field_goal_scored"
  | "field_goal_contested"
  | "field_goal_solo"
  | "country_picked"
  | "flag_emote_sent"
  | "feedback_submitted"
  | "impatient_miner"
  | "paid_in_full"
  | "pixel_collaborator"
  | "prefab_author"
  | "signpost_scribe"
  | "gatekeeper"
  | "trust_circle"
  | "beat_the_creator"
  | "feedback_reply_seen"
  | "teleporter_activated"
  | "tutorial_first_nim"
  | "knock_knock"
  | "toll_crossed"
  | "open_house"
  | "room_to_room"
  | "two_keys"
  | "extra_hands"
  | "between_us"
  | "take_a_look"
  | "private_room"
  | "come_on_in"
  | "window_shopper"
  | "enter_the_shaper"
  | "try_before_you_buy"
  | "paid_in_style"
  | "framed"
  | "caption"
  | "tag_call_raised"
  | "tag_joined"
  | "mosquito_passed"
  | "mosquito_passed_clutch"
  | "tag_stung"
  | "tag_boost_pad"
  | "wilds_zone_1"
  | "wilds_zone_2"
  | "wilds_zone_3"
  | "wilds_zone_4"
  | "wilds_zone_5"
  | "wilds_zone_6"
  | "wilds_summit"
  | "wilds_level_10"
  | "wilds_level_cap"
  | "wilds_ability_maxed"
  | "wilds_second_wind"
  | "wilds_barrier"
  | "wilds_first_kill"
  | "wilds_kill_golem"
  | "wilds_kill_brute"
  | "wilds_kill_yeti"
  | "wilds_kill_titan"
  | "wilds_interrupt"
  | "wilds_multi_kill"
  | "wilds_untouched"
  | "wilds_shared_kill"
  | "wilds_close_call"
  | "wilds_knockout"
  | "wilds_bag_recovered"
  | "wilds_podium"
  | "wilds_speed_climb"
  | "jackpot_witness"
  | "minimap_walk"
  | "new_year_fireworks"
  | "hub_at_night"
  | "forum_reply"
  | "forum_topic"
  | "forum_build_topic"
  | "forum_idea_accepted"
  | "daily_deal"
  | "full_kit"
  | "bag_item_used"
  | "bag_item_audience"
  | "voxel_text_placed"
  | "voxel_text_rainbow"
  | "three_public_rooms"
  | "land_owner"
  | "land_room_placed"
  | "land_named"
  | "stats_opened";

/** World Cup seasonal counters - progress pauses when WORLDCUP_ENABLED is off. */
export const WORLDCUP_ACHIEVEMENT_COUNTERS: ReadonlySet<AchievementCounterKey> =
  new Set([
    "matches_won",
    "matches_played",
    "match_win_streak",
    "field_goals_scored",
    "field_goal_daily_streak",
  ]);

/** World Cup seasonal one-time events - not fired when WORLDCUP_ENABLED is off. */
export const WORLDCUP_ACHIEVEMENT_EVENTS: ReadonlySet<AchievementEventKey> =
  new Set([
    "match_won",
    "match_lost",
    "match_draw",
    "challenge_raised",
    "challenge_accepted",
    "golden_goal_win",
    "opponent_left_win",
    "match_clean_sheet",
    "match_comeback_win",
    "golden_patience_win",
    "match_full_time",
    "match_own_goal_win",
    "handshake_rival",
    "field_goal_rush_hour",
    "field_underdog_country",
    "match_goals_peak_1",
    "match_goals_peak_2",
    "match_goals_peak_3",
    "match_goals_peak_5",
    "match_goals_peak_10",
    "field_goal_scored",
    "field_goal_contested",
    "field_goal_solo",
    "country_picked",
    "flag_emote_sent",
    "beat_the_creator",
  ]);

/** Mosquito Tag one-time events - not fired when MOSQUITO_TAG_ENABLED is off. */
export const MOSQUITO_TAG_ACHIEVEMENT_EVENTS: ReadonlySet<AchievementEventKey> =
  new Set([
    "tag_call_raised",
    "tag_joined",
    "mosquito_passed",
    "mosquito_passed_clutch",
    "tag_stung",
    "tag_boost_pad",
  ]);

export type AchievementCriteria =
  | {
      type: "counter";
      counter: AchievementCounterKey;
      threshold: number;
      /** When set, only increments from matching room scope apply to this achievement. */
      roomScope?: "any" | "commons";
    }
  | { type: "event"; event: AchievementEventKey }
  | { type: "login_streak"; threshold: number }
  /** All days here, in a row or not. They only grow, so nobody can lose their way to one of these. */
  | { type: "days_here"; threshold: number }
  | { type: "onboarding_complete" }
  | { type: "dedupe_count"; seenPrefix: string; threshold: number }
  | { type: "daily_set"; requiredKeys: string[]; utcDayScope: true }
  | { type: "composite"; requirements: AchievementCriteria[] }
  | {
      type: "streak_counter";
      counter: AchievementCounterKey;
      threshold: number;
      resetOn: string;
    }
  | { type: "ap_threshold"; threshold: number }
  | { type: "player_level"; threshold: number }
  | { type: "category_complete"; category: AchievementCategory }
  | { type: "room_maker_deluxe" }
  | { type: "owned_room_furnisher" }
  | { type: "rainbow_floor" };

/** Top-tier login-streak achievement - threshold resolved from env at runtime. */
export const SOCIAL_LOGIN_TOP_ACHIEVEMENT_ID = "social-login-top";
export const YOU_KAAN_DO_IT_ACHIEVEMENT_ID = "social-login-100";

/** Sunny Side Up build milestone - threshold resolved from env at runtime (placeholder v1). */
export const SUNNY_SIDE_UP_ACHIEVEMENT_ID = "build-sunny-side-up";

/** Marathon I - distinct grid tiles walked (lifetime dedupe). */
export const MARATHON_I_ACHIEVEMENT_ID = "exploration-marathon-1";
export const MARATHON_II_ACHIEVEMENT_ID = "exploration-marathon-2";
export const MARATHON_III_ACHIEVEMENT_ID = "exploration-marathon-3";
export const GRAND_TOUR_ACHIEVEMENT_ID = "exploration-grand-tour";

export const ROOM_MAKER_DELUXE_ACHIEVEMENT_ID = "worldcraft-room-maker-deluxe";
export const RAINBOW_FLOOR_ACHIEVEMENT_ID = "worldcraft-rainbow-floor";
export const ROOM_FURNISHER_ACHIEVEMENT_ID = "worldcraft-room-furnisher";
export const TELEPORTER_ENGINEER_ACHIEVEMENT_ID = "worldcraft-teleporter-engineer";
export const BEAT_THE_CREATOR_ACHIEVEMENT_ID = "match-beat-the-creator";
export const THEY_HEARD_YOU_ACHIEVEMENT_ID = "social-they-heard-you";
export const POINT_HUNTER_I_ACHIEVEMENT_ID = "meta-point-hunter-1";
export const POINT_HUNTER_II_ACHIEVEMENT_ID = "meta-point-hunter-2";
export const ON_THE_BOARD_ACHIEVEMENT_ID = "meta-on-the-board";
export const DOUBLE_DIGITS_ACHIEVEMENT_ID = "meta-double-digits";
export const ESTABLISHED_ACHIEVEMENT_ID = "meta-established";

export const ACH_NAMEPLATE_FRAME_SIMPLE_SKU = "ach-nameplate-frame-simple";
export const ACH_NAMEPLATE_FRAME_NEON_SKU = "ach-nameplate-frame-neon";
export const ACH_BUBBLE_ROUNDED_PASTEL_SKU = "ach-bubble-rounded-pastel";
export const ACH_BUBBLE_SHARP_DARK_SKU = "ach-bubble-sharp-dark";

export const OPEN_HOUSE_ACHIEVEMENT_ID = "worldcraft-open-house";
export const ROOM_TO_ROOM_ACHIEVEMENT_ID = "worldcraft-room-to-room";
export const TWO_KEYS_ACHIEVEMENT_ID = "worldcraft-two-keys";
export const EXTRA_HANDS_ACHIEVEMENT_ID = "worldcraft-extra-hands";
export const COMPANY_ACHIEVEMENT_ID = "worldcraft-company";
export const HOUSEWARMING_ACHIEVEMENT_ID = "worldcraft-housewarming";
export const BETWEEN_US_ACHIEVEMENT_ID = "social-between-us";
export const TAKE_A_LOOK_ACHIEVEMENT_ID = "social-take-a-look";
export const PRIVATE_ROOM_ACHIEVEMENT_ID = "play-space-private-room";
export const COME_ON_IN_ACHIEVEMENT_ID = "play-space-come-on-in";
export const WINDOW_SHOPPER_ACHIEVEMENT_ID = "cosmetics-window-shopper";
export const ENTER_THE_SHAPER_ACHIEVEMENT_ID = "cosmetics-enter-the-shaper";
export const TRY_BEFORE_YOU_BUY_ACHIEVEMENT_ID = "cosmetics-try-before-you-buy";
export const PAID_IN_STYLE_ACHIEVEMENT_ID = "cosmetics-paid-in-style";
export const FRAMED_ACHIEVEMENT_ID = "cosmetics-framed";
export const CAPTION_ACHIEVEMENT_ID = "cosmetics-caption";
export const TAG_RINGLEADER_ACHIEVEMENT_ID = "tag-ringleader";
export const TAG_COUNT_ME_IN_ACHIEVEMENT_ID = "tag-count-me-in";
export const TAG_HOT_POTATO_ACHIEVEMENT_ID = "tag-hot-potato";
export const TAG_SAVED_BY_THE_BELL_ACHIEVEMENT_ID = "tag-saved-by-the-bell";
export const TAG_GOT_BIT_ACHIEVEMENT_ID = "tag-got-bit";
export const TAG_NECTAR_ACHIEVEMENT_ID = "tag-nectar";

/** Wallet address for Beat the Creator (win a Match against this player). */
export const BEAT_THE_CREATOR_WALLET =
  "NQ974M1T4TGDVC7FLHLQY2DY425N5CVHM02Y";

export type AchievementDefinition = {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  /** Optional display-only navigator grouping (e.g. minigames). */
  categoryGroup?: AchievementCategoryGroup;
  points: number;
  sortOrder: number;
  criteria: AchievementCriteria;
  /** Dedicated achievement-only cosmetic SKU granted on completion. */
  rewardSku?: string;
  /**
   * Feature this needs. While it is off, incomplete rows show Temporarily unavailable, or are
   * left out of the list when players should not hear of the feature yet (see
   * achievementAvailability.ts). Football pause does not use this.
   */
  featureDependency?: AchievementFeatureDependency;
};

/** Achievement-exclusive cosmetics - reference Style Line variants (shop uses distinct SKUs later). */
export const ACHIEVEMENT_REWARD_CATALOG: ReadonlyArray<{
  cosmeticSku: string;
  presetId: string;
  displayName: string;
  description: string;
  sortOrder: number;
}> = [
  {
    cosmeticSku: "ach-trail-spark-cyan",
    presetId: "trail-ref-spark-cyan",
    displayName: "Spark Path: Cyan",
    description: "Unlocked by Commons Builder II.",
    sortOrder: 10,
  },
  {
    cosmeticSku: "ach-trail-spark-gold",
    presetId: "trail-ref-spark-path",
    displayName: "Spark Path: Gold",
    description: "Unlocked by Commons Builder III.",
    sortOrder: 20,
  },
  {
    cosmeticSku: "ach-trail-spark-violet",
    presetId: "trail-ref-spark-violet",
    displayName: "Spark Path: Violet",
    description: "Unlocked by Commons Builder IV.",
    sortOrder: 30,
  },
  {
    cosmeticSku: "ach-trail-spark-lime",
    presetId: "trail-ref-spark-lime",
    displayName: "Spark Path: Lime",
    description: "Unlocked by Miner II.",
    sortOrder: 40,
  },
  {
    cosmeticSku: "ach-trail-spark-rose",
    presetId: "trail-ref-spark-rose",
    displayName: "Spark Path: Rose",
    description: "Unlocked by Pixel Painter.",
    sortOrder: 50,
  },
  {
    cosmeticSku: "ach-aura-magic-ring",
    presetId: "aura-ref-magic-ring",
    displayName: "Magic Ring",
    description: "Unlocked by Miner IV.",
    sortOrder: 60,
  },
  {
    cosmeticSku: "ach-aura-sigil-magic-01",
    presetId: "aura-ref-sigil-magic-01",
    displayName: "Sigil: Magic 01",
    description: "Unlocked by First Victory.",
    sortOrder: 70,
  },
  {
    cosmeticSku: "ach-aura-sigil-magic-02",
    presetId: "aura-ref-sigil-magic-02",
    displayName: "Sigil: Magic 02",
    description: "Unlocked by Match Winner.",
    sortOrder: 80,
  },
  {
    cosmeticSku: "ach-aura-sigil-magic-03",
    presetId: "aura-ref-sigil-magic-03",
    displayName: "Sigil: Magic 03",
    description: "Unlocked by Throw Down.",
    sortOrder: 90,
  },
  {
    cosmeticSku: "ach-aura-sigil-magic-04",
    presetId: "aura-ref-sigil-magic-04",
    displayName: "Sigil: Magic 04",
    description: "Unlocked by Game On.",
    sortOrder: 100,
  },
  {
    cosmeticSku: "ach-aura-sigil-magic-05",
    presetId: "aura-ref-sigil-magic-05",
    displayName: "Sigil: Magic 05",
    description: "Unlocked by Golden Moment.",
    sortOrder: 110,
  },
  {
    cosmeticSku: "ach-aura-sigil-twirl-01",
    presetId: "aura-ref-sigil-twirl-01",
    displayName: "Sigil: Twirl 01",
    description: "Unlocked by Clean Sheet.",
    sortOrder: 120,
  },
  {
    cosmeticSku: "ach-aura-sigil-twirl-02",
    presetId: "aura-ref-sigil-twirl-02",
    displayName: "Sigil: Twirl 02",
    description: "Unlocked by On a Roll.",
    sortOrder: 130,
  },
  {
    cosmeticSku: "ach-aura-sigil-twirl-03",
    presetId: "aura-ref-sigil-twirl-03",
    displayName: "Sigil: Twirl 03",
    description: "Unlocked by Regular.",
    sortOrder: 140,
  },
  {
    cosmeticSku: "ach-nameplate-frame-simple",
    presetId: "nameplate-frame-simple",
    displayName: "Simple Frame Nameplate",
    description: "Unlocked by Open House.",
    sortOrder: 150,
  },
  {
    cosmeticSku: "ach-nameplate-frame-neon",
    presetId: "nameplate-frame-neon",
    displayName: "Neon Frame Nameplate",
    description: "Unlocked by Double Digits.",
    sortOrder: 160,
  },
  {
    cosmeticSku: "ach-bubble-rounded-pastel",
    presetId: "bubble-rounded-pastel",
    displayName: "Pastel Rounded Bubble",
    description: "Unlocked by Between Us.",
    sortOrder: 170,
  },
  {
    cosmeticSku: "ach-bubble-sharp-dark",
    presetId: "bubble-sharp-dark",
    displayName: "Dark Sharp Bubble",
    description: "Unlocked by Room to Room.",
    sortOrder: 180,
  },
];

/** Capstone cosmetic unlocks - reserved for Achievement Unlock Modal when wired on client. */
export const ACHIEVEMENT_COSMETIC_CAPSTONE_IDS: ReadonlySet<string> = new Set([
  "mine-500",
  "match-golden-goal",
  "match-clean-sheet",
]);

export const ACHIEVEMENT_DEFINITIONS: ReadonlyArray<AchievementDefinition> = [
  {
    id: "enter-commons",
    title: "Welcome to the Commons",
    description: "Enter the Commons for the first time.",
    category: "onboarding",
    points: 10,
    sortOrder: 10,
    criteria: { type: "event", event: "enter_commons" },
  },
  {
    id: "open-profile",
    title: "Know Thyself",
    description: "Open your player profile.",
    category: "onboarding",
    points: 5,
    sortOrder: 20,
    criteria: { type: "event", event: "open_profile" },
  },
  {
    id: "open-wardrobe",
    title: "Dress the Part",
    description: "Open your Wardrobe.",
    category: "onboarding",
    points: 5,
    sortOrder: 30,
    criteria: { type: "event", event: "open_wardrobe" },
  },
  {
    id: "equip-cosmetic",
    title: "Suited Up",
    description: "Equip a cosmetic in your loadout.",
    category: "onboarding",
    points: 10,
    sortOrder: 40,
    criteria: { type: "event", event: "equip_cosmetic" },
  },
  {
    id: "first-block",
    title: "First Block",
    description: "Place your first block.",
    category: "onboarding",
    points: 10,
    sortOrder: 50,
    criteria: {
      type: "counter",
      counter: "blocks_placed",
      threshold: 1,
      roomScope: "any",
    },
  },
  {
    id: "first-mine",
    title: "First Claim",
    description: "Mine your first claimable block.",
    category: "onboarding",
    points: 10,
    sortOrder: 60,
    criteria: { type: "counter", counter: "blocks_mined", threshold: 1 },
  },
  {
    id: "first-emote",
    title: "Express Yourself",
    description: "Send an emote from the Action Wheel.",
    category: "onboarding",
    points: 5,
    sortOrder: 70,
    criteria: { type: "event", event: "send_emote" },
  },
  {
    id: "visit-room",
    title: "Explorer",
    description: "Visit another room.",
    category: "onboarding",
    points: 10,
    sortOrder: 80,
    criteria: { type: "event", event: "visit_room" },
  },
  {
    id: "create-room",
    title: "Room Maker",
    description: "Create your own room.",
    category: "onboarding",
    points: 15,
    sortOrder: 90,
    criteria: { type: "event", event: "create_room" },
  },
  {
    id: "first-nim",
    title: "First NIM",
    description: "Complete the Nimiq Pay first-contact tutorial.",
    category: "onboarding",
    points: 15,
    sortOrder: 92,
    criteria: { type: "event", event: "tutorial_first_nim" },
  },
  {
    id: "telescope",
    title: "Telescope",
    description:
      "Complete every Getting started achievement to unlock the Telescope.",
    category: "onboarding",
    points: 25,
    sortOrder: 95,
    criteria: { type: "onboarding_complete" },
  },
  {
    id: "commons-first-block",
    title: "Commons Contributor",
    description: "Place your first block in the Commons.",
    category: "commons_build",
    categoryGroup: "building",
    points: 15,
    sortOrder: 95,
    criteria: {
      type: "counter",
      counter: "blocks_placed_commons",
      threshold: 1,
      roomScope: "commons",
    },
  },
  {
    id: "commons-place-10",
    title: "Commons Builder I",
    description: "Place 10 blocks in the Commons.",
    category: "commons_build",
    categoryGroup: "building",
    points: 25,
    sortOrder: 100,
    criteria: {
      type: "counter",
      counter: "blocks_placed_commons",
      threshold: 10,
      roomScope: "commons",
    },
  },
  {
    id: "commons-place-100",
    title: "Commons Builder II",
    description: "Place 100 blocks in the Commons.",
    category: "commons_build",
    categoryGroup: "building",
    points: 50,
    sortOrder: 110,
    criteria: {
      type: "counter",
      counter: "blocks_placed_commons",
      threshold: 100,
      roomScope: "commons",
    },
    rewardSku: "ach-trail-spark-cyan",
  },
  {
    id: "commons-place-250",
    title: "Commons Builder III",
    description: "Place 250 blocks in the Commons.",
    category: "commons_build",
    categoryGroup: "building",
    points: 75,
    sortOrder: 120,
    criteria: {
      type: "counter",
      counter: "blocks_placed_commons",
      threshold: 250,
      roomScope: "commons",
    },
    rewardSku: "ach-trail-spark-gold",
  },
  {
    id: "commons-place-500",
    title: "Commons Builder IV",
    description: "Place 500 blocks in the Commons.",
    category: "commons_build",
    categoryGroup: "building",
    points: 100,
    sortOrder: 130,
    criteria: {
      type: "counter",
      counter: "blocks_placed_commons",
      threshold: 500,
      roomScope: "commons",
    },
    rewardSku: "ach-trail-spark-violet",
  },
  {
    id: "mine-10",
    title: "Miner I",
    description: "Mine 10 claimable blocks.",
    category: "mining",
    points: 25,
    sortOrder: 200,
    criteria: { type: "counter", counter: "blocks_mined", threshold: 10 },
  },
  {
    id: "mine-100",
    title: "Miner II",
    description: "Mine 100 claimable blocks.",
    category: "mining",
    points: 50,
    sortOrder: 210,
    criteria: { type: "counter", counter: "blocks_mined", threshold: 100 },
    rewardSku: "ach-trail-spark-lime",
  },
  {
    id: "mine-250",
    title: "Miner III",
    description: "Mine 250 claimable blocks.",
    category: "mining",
    points: 75,
    sortOrder: 220,
    criteria: { type: "counter", counter: "blocks_mined", threshold: 250 },
  },
  {
    id: "mine-500",
    title: "Miner IV",
    description: "Mine 500 claimable blocks.",
    category: "mining",
    points: 100,
    sortOrder: 230,
    criteria: { type: "counter", counter: "blocks_mined", threshold: 500 },
    rewardSku: "ach-aura-magic-ring",
  },
  {
    id: "mining-impatient-miner",
    title: "Impatient Miner",
    description: "Direct-click an adjacent claimable block to mine it.",
    category: "mining",
    points: 10,
    sortOrder: 240,
    criteria: { type: "event", event: "impatient_miner" },
  },
  {
    id: "mining-dry-spell",
    title: "Dry Spell",
    description:
      "Try to mine a block on cooldown and see “There's no NIM left here :(” 10 times.",
    category: "mining",
    points: 15,
    sortOrder: 250,
    criteria: {
      type: "counter",
      counter: "mine_cooldown_attempts",
      threshold: 10,
    },
  },
  {
    id: SUNNY_SIDE_UP_ACHIEVEMENT_ID,
    title: "Sunny Side Up",
    description: "Place 7119 blocks.",
    category: "commons_build",
    categoryGroup: "building",
    points: 100,
    sortOrder: 140,
    criteria: {
      type: "counter",
      counter: "blocks_placed",
      threshold: 7119,
      roomScope: "any",
    },
  },
  {
    id: "pixel-we-made-this",
    title: "We made this",
    description: "Paint your first pixel on the Pixel room board.",
    category: "pixel",
    categoryGroup: "building",
    points: 10,
    sortOrder: 150,
    criteria: {
      type: "counter",
      counter: "pixels_painted",
      threshold: 1,
    },
  },
  {
    id: "pixel-64bit",
    title: "64bit",
    description: "Paint 64 pixels on the Pixel room board.",
    category: "pixel",
    categoryGroup: "building",
    points: 15,
    sortOrder: 160,
    criteria: {
      type: "counter",
      counter: "pixels_painted",
      threshold: 64,
    },
  },
  {
    id: "pixel-500",
    title: "Pixel Painter",
    description: "Paint 500 pixels on the Pixel room board.",
    category: "pixel",
    categoryGroup: "building",
    points: 35,
    sortOrder: 165,
    criteria: {
      type: "counter",
      counter: "pixels_painted",
      threshold: 500,
    },
    rewardSku: "ach-trail-spark-rose",
  },
  {
    id: "pixel-i-made-this",
    title: "I made this",
    description: "Paint 1000 pixels on the Pixel room board.",
    category: "pixel",
    categoryGroup: "building",
    points: 50,
    sortOrder: 170,
    criteria: {
      type: "counter",
      counter: "pixels_painted",
      threshold: 1000,
    },
  },
  {
    id: "pixel-corner-to-corner",
    title: "Corner to Corner",
    description: "Paint tiles in all four corners of the Pixel room board.",
    category: "pixel",
    categoryGroup: "building",
    points: 40,
    sortOrder: 180,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "pixel-corner:",
      threshold: 4,
    },
  },
  {
    id: "pixel-collaborator",
    title: "Collaborator",
    description:
      "Paint a tile next to another player's pixel while they are in the Pixel room.",
    category: "pixel",
    categoryGroup: "building",
    points: 25,
    sortOrder: 190,
    criteria: { type: "event", event: "pixel_collaborator" },
  },
  {
    id: "pixel-monochrome-discipline",
    title: "Monochrome Discipline",
    description:
      "Paint 64 pixels in a row using the same hue without changing color mid-run.",
    category: "pixel",
    categoryGroup: "building",
    points: 35,
    sortOrder: 200,
    criteria: {
      type: "streak_counter",
      counter: "pixel_monochrome_streak",
      threshold: 64,
      resetOn: "hue_change",
    },
  },
  {
    id: "match-first-win",
    title: "First Victory",
    description: "Win your first World Cup Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 15,
    sortOrder: 1000,
    criteria: { type: "event", event: "match_won" },
    rewardSku: "ach-aura-sigil-magic-01",
  },
  {
    id: "match-first-loss",
    title: "Good Sport",
    description: "Lose your first World Cup Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1010,
    criteria: { type: "event", event: "match_lost" },
  },
  {
    id: "match-first-draw",
    title: "Hard Fought",
    description: "Draw your first World Cup Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1020,
    criteria: { type: "event", event: "match_draw" },
  },
  {
    id: "match-challenge-raised",
    title: "Throw Down",
    description: "Raise your first Challenge.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 1030,
    criteria: { type: "event", event: "challenge_raised" },
    rewardSku: "ach-aura-sigil-magic-03",
  },
  {
    id: "match-challenge-accepted",
    title: "Game On",
    description: "Accept someone else's Challenge.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 1040,
    criteria: { type: "event", event: "challenge_accepted" },
    rewardSku: "ach-aura-sigil-magic-04",
  },
  {
    id: "match-golden-goal",
    title: "Golden Moment",
    description: "Win a Match via Golden Goal.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 1050,
    criteria: { type: "event", event: "golden_goal_win" },
    rewardSku: "ach-aura-sigil-magic-05",
  },
  {
    id: "match-walkover",
    title: "Walkover",
    description: "Win because your opponent left the Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 1060,
    criteria: { type: "event", event: "opponent_left_win" },
  },
  {
    id: "match-goals-headshot",
    title: "Headshot",
    description: "Score one goal in a single Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1070,
    criteria: { type: "event", event: "match_goals_peak_1" },
  },
  {
    id: "match-goals-double",
    title: "Double Kill",
    description: "Score two goals in a single Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 15,
    sortOrder: 1080,
    criteria: { type: "event", event: "match_goals_peak_2" },
  },
  {
    id: "match-goals-hattrick",
    title: "Three of a Kind",
    description: "Score three goals in a single Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 1090,
    criteria: { type: "event", event: "match_goals_peak_3" },
  },
  {
    id: "match-goals-five",
    title: "Why Not Make It Six?",
    description: "Score five goals in a single Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 30,
    sortOrder: 1100,
    criteria: { type: "event", event: "match_goals_peak_5" },
  },
  {
    id: "match-goals-ten",
    title: "Probably Cheating or Lag",
    description: "Score ten or more goals in a single Match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 50,
    sortOrder: 1110,
    criteria: { type: "event", event: "match_goals_peak_10" },
  },
  {
    id: "match-wins-1",
    title: "Match Winner",
    description: "Win 1 1v1 match.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1120,
    criteria: { type: "counter", counter: "matches_won", threshold: 1 },
    rewardSku: "ach-aura-sigil-magic-02",
  },
  {
    id: "match-wins-10",
    title: "Match Winner X",
    description: "Win 10 1v1 matches.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 25,
    sortOrder: 1130,
    criteria: { type: "counter", counter: "matches_won", threshold: 10 },
  },
  {
    id: "match-wins-50",
    title: "Match Winner L",
    description: "Win 50 1v1 matches.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 50,
    sortOrder: 1140,
    criteria: { type: "counter", counter: "matches_won", threshold: 50 },
  },
  {
    id: "match-wins-100",
    title: "Match Winner C",
    description: "Win 100 1v1 matches.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 75,
    sortOrder: 1150,
    criteria: { type: "counter", counter: "matches_won", threshold: 100 },
  },
  {
    id: "match-wins-1000",
    title: "Match Winner M",
    description: "Win 1000 1v1 matches.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 100,
    sortOrder: 1160,
    criteria: { type: "counter", counter: "matches_won", threshold: 1000 },
  },
  {
    id: "match-played-10",
    title: "Regular",
    description: "Complete 10 1v1 matches.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 1170,
    criteria: { type: "counter", counter: "matches_played", threshold: 10 },
    rewardSku: "ach-aura-sigil-twirl-03",
  },
  {
    id: "match-streak-3",
    title: "On a Roll",
    description: "Win 3 1v1 matches in a row.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 15,
    sortOrder: 1180,
    criteria: { type: "counter", counter: "match_win_streak", threshold: 3 },
    rewardSku: "ach-aura-sigil-twirl-02",
  },
  {
    id: "match-streak-5",
    title: "Unstoppaball",
    description: "Win 5 1v1 matches in a row.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 25,
    sortOrder: 1190,
    criteria: { type: "counter", counter: "match_win_streak", threshold: 5 },
  },
  {
    id: "match-streak-10",
    title: "Probably Cheating or Lag",
    description: "Win 10 1v1 matches in a row.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 50,
    sortOrder: 1200,
    criteria: { type: "counter", counter: "match_win_streak", threshold: 10 },
  },
  {
    id: "match-clean-sheet",
    title: "Clean Sheet",
    description: "Win a World Cup Match without conceding a goal.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 25,
    sortOrder: 1210,
    criteria: { type: "event", event: "match_clean_sheet" },
    rewardSku: "ach-aura-sigil-twirl-01",
  },
  {
    id: "match-comeback-kid",
    title: "Comeback Kid",
    description: "Win a Match after trailing by at least two goals.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 30,
    sortOrder: 1220,
    criteria: { type: "event", event: "match_comeback_win" },
  },
  {
    id: "match-golden-patience",
    title: "Golden Patience",
    description:
      "Win via Golden Goal after regulation ended tied - not in the first golden minute.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 25,
    sortOrder: 1230,
    criteria: { type: "event", event: "golden_patience_win" },
  },
  {
    id: "match-handshake-rival",
    title: "Handshake Rival",
    description:
      "Accept a Challenge from someone you already challenged earlier the same UTC day.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 15,
    sortOrder: 1240,
    criteria: { type: "event", event: "handshake_rival" },
  },
  {
    id: "match-full-time",
    title: "Full Time",
    description:
      "Complete a Match through regulation and golden time without a walkover.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1250,
    criteria: { type: "event", event: "match_full_time" },
  },
  {
    id: "match-own-goal-hero",
    title: "Own Goal Hero",
    description: "Score an own goal in a Match you still win.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 1260,
    criteria: { type: "event", event: "match_own_goal_win" },
  },
  {
    id: "field-first-goal",
    title: "Field Goal",
    description: "Score your first credited goal on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 2000,
    criteria: { type: "event", event: "field_goal_scored" },
  },
  {
    id: "field-goals-10",
    title: "Field Striker I",
    description: "Score 10 credited goals on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 2010,
    criteria: {
      type: "counter",
      counter: "field_goals_scored",
      threshold: 10,
    },
  },
  {
    id: "field-goals-50",
    title: "Field Striker II",
    description: "Score 50 credited goals on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 40,
    sortOrder: 2020,
    criteria: {
      type: "counter",
      counter: "field_goals_scored",
      threshold: 50,
    },
  },
  {
    id: "field-goals-100",
    title: "Field Striker III",
    description: "Score 100 credited goals on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 60,
    sortOrder: 2030,
    criteria: {
      type: "counter",
      counter: "field_goals_scored",
      threshold: 100,
    },
  },
  {
    id: "field-contested",
    title: "Crowd Pleaser",
    description: "Score your first Contested goal on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 15,
    sortOrder: 2040,
    criteria: { type: "event", event: "field_goal_contested" },
  },
  {
    id: "field-solo",
    title: "Practice Makes Perfect",
    description: "Score your first Solo Goal on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 2050,
    criteria: { type: "event", event: "field_goal_solo" },
  },
  {
    id: "field-country",
    title: "Fly the Flag",
    description: "Pick a country in the Country Picker.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 2060,
    criteria: { type: "event", event: "country_picked" },
  },
  {
    id: "field-flag-emote",
    title: "Represent",
    description: "Send your Flag Emote.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 2070,
    criteria: { type: "event", event: "flag_emote_sent" },
  },
  {
    id: "field-rush-hour",
    title: "Rush Hour",
    description:
      "Score a Contested Free Play Field goal with at least four players on the pitch.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 25,
    sortOrder: 2075,
    criteria: { type: "event", event: "field_goal_rush_hour" },
  },
  {
    id: "field-daily-streak",
    title: "Daily Streak",
    description: "Score on three consecutive UTC calendar days on the Free Play Field.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 2078,
    criteria: {
      type: "counter",
      counter: "field_goal_daily_streak",
      threshold: 3,
    },
  },
  {
    id: "field-underdog-country",
    title: "Underdog Country",
    description:
      "Score for a country outside today's top three on the leaderboard.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 15,
    sortOrder: 2079,
    criteria: { type: "event", event: "field_underdog_country" },
  },
  {
    id: "mining-paid-in-full",
    title: "98% is good enough",
    description: "Receive at least 0.98 NIM from a Free Play Field goal payout.",
    category: "football_free_play",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 2080,
    criteria: { type: "event", event: "paid_in_full" },
  },
  {
    id: "social-feedback-first",
    title: "Voice Heard",
    description: "Submit your first feedback ticket.",
    category: "social",
    points: 5,
    sortOrder: 2990,
    criteria: { type: "event", event: "feedback_submitted" },
  },
  {
    id: "social-days-10",
    title: "Familiar Face",
    description: "Be here on 10 days, in a row or not.",
    category: "social",
    points: 10,
    sortOrder: 2996,
    criteria: { type: "days_here", threshold: 10 },
  },
  {
    id: "social-days-30",
    title: "Feels Like Home",
    description: "Be here on 30 days, in a row or not.",
    category: "social",
    points: 20,
    sortOrder: 2997,
    criteria: { type: "days_here", threshold: 30 },
  },
  {
    id: "social-days-100",
    title: "Part of the Place",
    description: "Be here on 100 days, in a row or not.",
    category: "social",
    points: 40,
    sortOrder: 2998,
    criteria: { type: "days_here", threshold: 100 },
  },
  {
    id: "social-days-365",
    title: "A Year of Days",
    description: "Be here on 365 days, in a row or not.",
    category: "social",
    points: 80,
    sortOrder: 2999,
    criteria: { type: "days_here", threshold: 365 },
  },
  {
    id: "social-login-7",
    title: "Week Warrior",
    description: "Log in on 7 consecutive UTC calendar days.",
    category: "social",
    points: 15,
    sortOrder: 3000,
    criteria: { type: "login_streak", threshold: 7 },
  },
  {
    id: "social-login-30",
    title: "Monthly Devotee",
    description: "Log in on 30 consecutive UTC calendar days.",
    category: "social",
    points: 40,
    sortOrder: 3010,
    criteria: { type: "login_streak", threshold: 30 },
  },
  {
    id: SOCIAL_LOGIN_TOP_ACHIEVEMENT_ID,
    title: "Time of Kaan",
    description: "Log in on 54 consecutive UTC calendar days.",
    category: "social",
    points: 100,
    sortOrder: 3020,
    criteria: { type: "login_streak", threshold: 54 },
  },
  {
    id: YOU_KAAN_DO_IT_ACHIEVEMENT_ID,
    title: "You Kaan Do It",
    description: "Log in on 100 consecutive UTC calendar days.",
    category: "social",
    points: 150,
    sortOrder: 3022,
    criteria: { type: "login_streak", threshold: 100 },
  },
  {
    id: "social-chatter-first",
    title: "Hello World",
    description: "Send your first in-game chat message.",
    category: "social",
    points: 5,
    sortOrder: 3025,
    criteria: {
      type: "counter",
      counter: "chat_messages_sent",
      threshold: 1,
    },
  },
  {
    id: BETWEEN_US_ACHIEVEMENT_ID,
    title: "Between Us",
    description: "Send your first Whisper.",
    category: "social",
    points: 15,
    sortOrder: 3027,
    criteria: { type: "event", event: "between_us" },
    rewardSku: ACH_BUBBLE_ROUNDED_PASTEL_SKU,
  },
  {
    id: TAKE_A_LOOK_ACHIEVEMENT_ID,
    title: "Take a Look",
    description: "View another player's profile from the Other Player Menu.",
    category: "social",
    points: 10,
    sortOrder: 3028,
    criteria: { type: "event", event: "take_a_look" },
  },
  {
    id: "social-chatter-100",
    title: "Chatterbox I",
    description: "Send 100 in-game chat messages.",
    category: "social",
    points: 10,
    sortOrder: 3030,
    criteria: {
      type: "counter",
      counter: "chat_messages_sent",
      threshold: 100,
    },
  },
  {
    id: "social-chatter-500",
    title: "Chatterbox II",
    description: "Send 500 in-game chat messages.",
    category: "social",
    points: 25,
    sortOrder: 3040,
    criteria: {
      type: "counter",
      counter: "chat_messages_sent",
      threshold: 500,
    },
  },
  {
    id: "social-chatter-1000",
    title: "Chatterbox III",
    description: "Send 1000 in-game chat messages.",
    category: "social",
    points: 50,
    sortOrder: 3050,
    criteria: {
      type: "counter",
      counter: "chat_messages_sent",
      threshold: 1000,
    },
  },
  {
    id: "mining-billboard-audience",
    title: "Billboard Audience",
    description:
      "Spend 60 seconds near a live campaign billboard while at least two players are in the room.",
    category: "misc",
    points: 25,
    sortOrder: 3100,
    criteria: {
      type: "counter",
      counter: "billboard_dwell_ms",
      threshold: 60_000,
    },
  },
  {
    id: MARATHON_I_ACHIEVEMENT_ID,
    title: "Marathon I",
    description: "Walk 1,000 distinct tiles in grid rooms.",
    category: "exploration",
    points: 25,
    sortOrder: 4000,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "tile:",
      threshold: 1000,
    },
  },
  {
    id: MARATHON_II_ACHIEVEMENT_ID,
    title: "Marathon II",
    description: "Walk 10,000 distinct tiles in grid rooms.",
    category: "exploration",
    points: 50,
    sortOrder: 4010,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "tile:",
      threshold: 10_000,
    },
  },
  {
    id: MARATHON_III_ACHIEVEMENT_ID,
    title: "Marathon III",
    description: "Walk 100,000 distinct tiles in grid rooms.",
    category: "exploration",
    points: 100,
    sortOrder: 4020,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "tile:",
      threshold: 100_000,
    },
  },
  {
    id: "exploration-room-tourist-1",
    title: "Room Tourist I",
    description: "Enter 5 unique rooms.",
    category: "exploration",
    points: 25,
    sortOrder: 4030,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "room:",
      threshold: 5,
    },
  },
  {
    id: "exploration-room-tourist-2",
    title: "Room Tourist II",
    description: "Enter 15 unique rooms.",
    category: "exploration",
    points: 50,
    sortOrder: 4040,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "room:",
      threshold: 15,
    },
  },
  {
    id: "exploration-room-tourist-3",
    title: "Room Tourist III",
    description: "Enter 30 unique rooms.",
    category: "exploration",
    points: 100,
    sortOrder: 4050,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "room:",
      threshold: 30,
    },
  },
  {
    id: GRAND_TOUR_ACHIEVEMENT_ID,
    title: "Grand Tour",
    description:
      "Visit the Hub, Commons, Pixel, Free Play Field, and The Shaper in one UTC day.",
    category: "exploration",
    points: 75,
    sortOrder: 4060,
    criteria: {
      type: "daily_set",
      requiredKeys: ["chamber", "hub", "pixel", "field", "cosmetic-gallery"],
      utcDayScope: true,
    },
    /** Requires The Shaper stop; unavailable while SHAPER_ENABLED is not 1. */
    featureDependency: "shaper",
  },
  {
    id: "exploration-door-crasher",
    title: "Door Crasher",
    description: "Use 10 different doors and teleporter portals.",
    category: "exploration",
    points: 40,
    sortOrder: 4070,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "door:",
      threshold: 10,
    },
  },
  {
    id: "exploration-teleporter-tourist",
    title: "Teleporter Tourist",
    description: "Ride a teleporter to 3 different destination rooms.",
    category: "exploration",
    points: 30,
    sortOrder: 4080,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "teleporter-dest:",
      threshold: 3,
    },
  },
  {
    id: "exploration-outfield-explorer",
    title: "Outfield Explorer",
    description:
      "Stand on 50 distinct outfield margin tiles on the Free Play Field.",
    category: "exploration",
    points: 40,
    sortOrder: 4090,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "outfield:",
      threshold: 50,
    },
  },
  {
    id: "exploration-knock-knock",
    title: "Knock Knock",
    description: "Visit a public player-owned room that is not yours.",
    category: "exploration",
    points: 15,
    sortOrder: 4100,
    criteria: { type: "event", event: "knock_knock" },
  },
  {
    id: "exploration-toll-crossed",
    title: "Toll Crossed",
    description: "Unlock an Unlock Pad outside the Tutorial Room.",
    category: "exploration",
    points: 15,
    sortOrder: 4110,
    criteria: { type: "event", event: "toll_crossed" },
  },
  {
    id: "worldcraft-palette-painter-1",
    title: "Palette Painter I",
    description: "Recolor 50 distinct floor tiles outside the Pixel room.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 25,
    sortOrder: 5000,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "recolor:",
      threshold: 50,
    },
  },
  {
    id: "worldcraft-palette-painter-2",
    title: "Palette Painter II",
    description: "Recolor 200 distinct floor tiles outside the Pixel room.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 50,
    sortOrder: 5010,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "recolor:",
      threshold: 200,
    },
  },
  {
    id: RAINBOW_FLOOR_ACHIEVEMENT_ID,
    title: "Rainbow Floor",
    description:
      "Use 12 distinct hues on floor tiles in one editable room.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 40,
    sortOrder: 5020,
    criteria: { type: "rainbow_floor" },
  },
  {
    id: "worldcraft-architect-toolkit",
    title: "Architect's Toolkit",
    description:
      "Place at least one cube, hex, pyramid, sphere, and ramp block.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 35,
    sortOrder: 5030,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "shape:",
      threshold: 5,
    },
  },
  {
    id: "worldcraft-prefab-author",
    title: "Prefab Author",
    description: "Publish your first public object prefab.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 30,
    sortOrder: 5040,
    criteria: { type: "event", event: "prefab_author" },
  },
  {
    id: "worldcraft-prefab-curator",
    title: "Prefab Curator",
    description:
      "Have 5 public prefabs each placed at least once by another player.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 75,
    sortOrder: 5050,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "prefab-adoption:",
      threshold: 5,
    },
  },
  {
    id: "worldcraft-signpost-scribe",
    title: "Signpost Scribe",
    description: "Place a signpost with a message of at least 40 characters.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 20,
    sortOrder: 5060,
    criteria: { type: "event", event: "signpost_scribe" },
  },
  {
    id: "worldcraft-signpost-reader",
    title: "Signpost Reader",
    description: "Open 10 distinct signposts authored by other players.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 30,
    sortOrder: 5070,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "signpost-read:",
      threshold: 10,
    },
  },
  {
    id: "worldcraft-gatekeeper",
    title: "Gatekeeper",
    description: "Open a gate you do not own in the Hub.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 15,
    sortOrder: 5080,
    criteria: { type: "event", event: "gatekeeper" },
  },
  {
    id: "worldcraft-trust-circle",
    title: "Trust Circle",
    description:
      "Walk through someone else's gate while you are on their access list.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 25,
    sortOrder: 5090,
    criteria: { type: "event", event: "trust_circle" },
  },
  {
    id: ROOM_MAKER_DELUXE_ACHIEVEMENT_ID,
    title: "Room Maker Deluxe",
    description:
      "Create a room and furnish it with 25 blocks, a join spawn, and 5 recolored floor tiles.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 50,
    sortOrder: 5100,
    criteria: { type: "room_maker_deluxe" },
  },
  {
    id: TELEPORTER_ENGINEER_ACHIEVEMENT_ID,
    title: "Teleporter Engineer",
    description:
      "Place a teleporter and set its destination so it is ready to use.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 30,
    sortOrder: 5110,
    criteria: { type: "event", event: "teleporter_activated" },
  },
  {
    id: ROOM_FURNISHER_ACHIEVEMENT_ID,
    title: "Room Furnisher",
    description:
      "Place 150 blocks in a room you own using at least 10 different colors.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 60,
    sortOrder: 5120,
    criteria: { type: "owned_room_furnisher" },
  },
  {
    id: OPEN_HOUSE_ACHIEVEMENT_ID,
    title: "Open House",
    description: "Make a room you own public for the first time.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 25,
    sortOrder: 5130,
    criteria: { type: "event", event: "open_house" },
    rewardSku: ACH_NAMEPLATE_FRAME_SIMPLE_SKU,
  },
  {
    id: ROOM_TO_ROOM_ACHIEVEMENT_ID,
    title: "Room to Room",
    description:
      "Set a Teleporter in a room you own to a different room you also own.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 25,
    sortOrder: 5140,
    criteria: { type: "event", event: "room_to_room" },
    rewardSku: ACH_BUBBLE_SHARP_DARK_SKU,
  },
  {
    id: TWO_KEYS_ACHIEVEMENT_ID,
    title: "Two Keys",
    description: "Own two persisted rooms.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 15,
    sortOrder: 5150,
    criteria: { type: "event", event: "two_keys" },
  },
  {
    id: EXTRA_HANDS_ACHIEVEMENT_ID,
    title: "Extra Hands",
    description: "Add another wallet as a builder on a room you own.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 15,
    sortOrder: 5160,
    criteria: { type: "event", event: "extra_hands" },
  },
  {
    id: COMPANY_ACHIEVEMENT_ID,
    title: "Company",
    description: "Have a unique visitor enter a public room you own.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 40,
    sortOrder: 5170,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "public-room-visitor:",
      threshold: 1,
    },
  },
  {
    id: HOUSEWARMING_ACHIEVEMENT_ID,
    title: "Housewarming",
    description: "Have three unique visitors enter a public room you own.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 50,
    sortOrder: 5180,
    criteria: {
      type: "dedupe_count",
      seenPrefix: "public-room-visitor:",
      threshold: 3,
    },
  },
  {
    id: BEAT_THE_CREATOR_ACHIEVEMENT_ID,
    title: "Beat the Creator",
    description: "Win a World Cup Match against the creator.",
    category: "football_match",
    categoryGroup: "minigames",
    points: 50,
    sortOrder: 1270,
    criteria: { type: "event", event: "beat_the_creator" },
  },
  {
    id: TAG_RINGLEADER_ACHIEVEMENT_ID,
    title: "Ringleader",
    description: "Raise your first Tag Call.",
    category: "mosquito_tag",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 1280,
    criteria: { type: "event", event: "tag_call_raised" },
  },
  {
    id: TAG_COUNT_ME_IN_ACHIEVEMENT_ID,
    title: "Count Me In",
    description: "Join someone else's Tag Call.",
    category: "mosquito_tag",
    categoryGroup: "minigames",
    points: 5,
    sortOrder: 1290,
    criteria: { type: "event", event: "tag_joined" },
  },
  {
    id: TAG_HOT_POTATO_ACHIEVEMENT_ID,
    title: "Hot Potato",
    description: "Pass the Mosquito to another Participant.",
    category: "mosquito_tag",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1300,
    criteria: { type: "event", event: "mosquito_passed" },
  },
  {
    id: TAG_SAVED_BY_THE_BELL_ACHIEVEMENT_ID,
    title: "Saved by the Bell",
    description: "Pass the Mosquito with 3 seconds or less left in the Tag Round.",
    category: "mosquito_tag",
    categoryGroup: "minigames",
    points: 20,
    sortOrder: 1310,
    criteria: { type: "event", event: "mosquito_passed_clutch" },
  },
  {
    id: TAG_GOT_BIT_ACHIEVEMENT_ID,
    title: "Got Bit",
    description: "Be Stung when the Tag Round timer ends.",
    category: "mosquito_tag",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1320,
    criteria: { type: "event", event: "tag_stung" },
  },
  {
    id: TAG_NECTAR_ACHIEVEMENT_ID,
    title: "Nectar",
    description: "Pick up a Boost Pad as Holder.",
    category: "mosquito_tag",
    categoryGroup: "minigames",
    points: 10,
    sortOrder: 1330,
    criteria: { type: "event", event: "tag_boost_pad" },
  },
  {
    id: THEY_HEARD_YOU_ACHIEVEMENT_ID,
    title: "They Heard You",
    description: "Read an admin reply on one of your feedback tickets.",
    category: "social",
    points: 15,
    sortOrder: 2985,
    criteria: { type: "event", event: "feedback_reply_seen" },
  },
  {
    id: PRIVATE_ROOM_ACHIEVEMENT_ID,
    title: "Private Room",
    description: "Open your Play Space.",
    category: "play_space",
    points: 10,
    sortOrder: 3200,
    criteria: { type: "event", event: "private_room" },
  },
  {
    id: COME_ON_IN_ACHIEVEMENT_ID,
    title: "Come On In",
    description: "Have a Guest claim your Direct Invite and land in your Play Space.",
    category: "play_space",
    points: 40,
    sortOrder: 3210,
    criteria: { type: "event", event: "come_on_in" },
  },
  {
    id: WINDOW_SHOPPER_ACHIEVEMENT_ID,
    title: "Window Shopper",
    description: "Open the Shop.",
    category: "cosmetics",
    points: 10,
    sortOrder: 4000,
    criteria: { type: "event", event: "window_shopper" },
    featureDependency: "shop",
  },
  {
    id: ENTER_THE_SHAPER_ACHIEVEMENT_ID,
    title: "Enter The Shaper",
    description: "Visit The Shaper.",
    category: "cosmetics",
    points: 15,
    sortOrder: 4010,
    criteria: { type: "event", event: "enter_the_shaper" },
    featureDependency: "shaper",
  },
  {
    id: TRY_BEFORE_YOU_BUY_ACHIEVEMENT_ID,
    title: "Try Before You Buy",
    description: "Try a bound Sale Display.",
    category: "cosmetics",
    points: 15,
    sortOrder: 4020,
    criteria: { type: "event", event: "try_before_you_buy" },
    featureDependency: "shop",
  },
  {
    id: PAID_IN_STYLE_ACHIEVEMENT_ID,
    title: "Paid in Style",
    description: "Complete a Cosmetic Unlock purchase.",
    category: "cosmetics",
    points: 25,
    sortOrder: 4030,
    criteria: { type: "event", event: "paid_in_style" },
    featureDependency: "shop",
  },
  {
    id: FRAMED_ACHIEVEMENT_ID,
    title: "Framed",
    description: "Equip a nameplate on your Loadout.",
    category: "cosmetics",
    points: 10,
    sortOrder: 4040,
    criteria: { type: "event", event: "framed" },
  },
  {
    id: CAPTION_ACHIEVEMENT_ID,
    title: "Caption",
    description: "Equip a chat bubble on your Loadout.",
    category: "cosmetics",
    points: 10,
    sortOrder: 4050,
    criteria: { type: "event", event: "caption" },
  },
  {
    id: ON_THE_BOARD_ACHIEVEMENT_ID,
    title: "On the Board",
    description: "Reach Player Level 5.",
    category: "meta",
    points: 25,
    sortOrder: 5900,
    criteria: { type: "player_level", threshold: 5 },
  },
  {
    id: DOUBLE_DIGITS_ACHIEVEMENT_ID,
    title: "Double Digits",
    description: "Reach Player Level 10.",
    category: "meta",
    points: 50,
    sortOrder: 5910,
    criteria: { type: "player_level", threshold: 10 },
    rewardSku: ACH_NAMEPLATE_FRAME_NEON_SKU,
  },
  {
    id: ESTABLISHED_ACHIEVEMENT_ID,
    title: "Established",
    description: "Reach Player Level 15.",
    category: "meta",
    points: 75,
    sortOrder: 5920,
    criteria: { type: "player_level", threshold: 15 },
  },
  {
    id: POINT_HUNTER_I_ACHIEVEMENT_ID,
    title: "Point Hunter I",
    description: "Earn 500 achievement points.",
    category: "meta",
    points: 25,
    sortOrder: 6000,
    criteria: { type: "ap_threshold", threshold: 500 },
  },
  {
    id: POINT_HUNTER_II_ACHIEVEMENT_ID,
    title: "Point Hunter II",
    description: "Earn 1000 achievement points.",
    category: "meta",
    points: 50,
    sortOrder: 6010,
    criteria: { type: "ap_threshold", threshold: 1000 },
  },
  {
    id: "wilds-into-the-wilds",
    title: "Into the Wilds",
    description: "Enter the Wilds and set foot in the Meadow.",
    category: "wilds",
    points: 5,
    sortOrder: 4500,
    criteria: { type: "event", event: "wilds_zone_1" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-bog-standard",
    title: "Bog Standard",
    description: "Reach the Mire.",
    category: "wilds",
    points: 5,
    sortOrder: 4510,
    criteria: { type: "event", event: "wilds_zone_2" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-crystal-clear",
    title: "Crystal Clear",
    description: "Reach the Crystal Hollow.",
    category: "wilds",
    points: 10,
    sortOrder: 4520,
    criteria: { type: "event", event: "wilds_zone_3" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-playing-with-fire",
    title: "Playing with Fire",
    description: "Reach Ember Ridge.",
    category: "wilds",
    points: 15,
    sortOrder: 4530,
    criteria: { type: "event", event: "wilds_zone_4" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-cold-shoulder",
    title: "Cold Shoulder",
    description: "Reach Frostfell.",
    category: "wilds",
    points: 20,
    sortOrder: 4540,
    criteria: { type: "event", event: "wilds_zone_5" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-eye-of-the-storm",
    title: "Eye of the Storm",
    description: "Reach Stormcrown.",
    category: "wilds",
    points: 30,
    sortOrder: 4550,
    criteria: { type: "event", event: "wilds_zone_6" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-on-top-of-the-world",
    title: "On Top of the World",
    description: "Reach the summit of the Wilds.",
    category: "wilds",
    points: 40,
    sortOrder: 4560,
    criteria: { type: "event", event: "wilds_summit" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-right-of-way",
    title: "Right of Way",
    description: "Pay to open a barrier in the Wilds.",
    category: "wilds",
    points: 10,
    sortOrder: 4570,
    criteria: { type: "event", event: "wilds_barrier" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-first-blood",
    title: "First Blood",
    description: "Defeat a monster in the Wilds.",
    category: "wilds",
    points: 5,
    sortOrder: 4580,
    criteria: { type: "event", event: "wilds_first_kill" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-monster-hunter-1",
    title: "Monster Hunter I",
    description: "Defeat 50 monsters in the Wilds.",
    category: "wilds",
    points: 15,
    sortOrder: 4590,
    criteria: { type: "counter", counter: "wilds_kills", threshold: 50 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-monster-hunter-2",
    title: "Monster Hunter II",
    description: "Defeat 250 monsters in the Wilds.",
    category: "wilds",
    points: 35,
    sortOrder: 4600,
    criteria: { type: "counter", counter: "wilds_kills", threshold: 250 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-monster-hunter-3",
    title: "Monster Hunter III",
    description: "Defeat 1,000 monsters in the Wilds.",
    category: "wilds",
    points: 60,
    sortOrder: 4610,
    criteria: { type: "counter", counter: "wilds_kills", threshold: 1000 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-field-guide",
    title: "Field Guide",
    description: "Defeat all 13 kinds of monster in the Wilds.",
    category: "wilds",
    points: 40,
    sortOrder: 4620,
    criteria: { type: "dedupe_count", seenPrefix: "wilds-kind:", threshold: 13 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-stone-cold",
    title: "Stone Cold",
    description: "Defeat a Crystal Golem.",
    category: "wilds",
    points: 10,
    sortOrder: 4630,
    criteria: { type: "event", event: "wilds_kill_golem" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-brute-force",
    title: "Brute Force",
    description: "Defeat a Magma Brute.",
    category: "wilds",
    points: 15,
    sortOrder: 4640,
    criteria: { type: "event", event: "wilds_kill_brute" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-abominable",
    title: "Abominable",
    description: "Defeat a Yeti.",
    category: "wilds",
    points: 15,
    sortOrder: 4650,
    criteria: { type: "event", event: "wilds_kill_yeti" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-titanfall",
    title: "Titanfall",
    description: "Defeat a Storm Titan.",
    category: "wilds",
    points: 15,
    sortOrder: 4660,
    criteria: { type: "event", event: "wilds_kill_titan" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-interrupted",
    title: "Interrupted",
    description: "Defeat a monster while it is winding up its attack.",
    category: "wilds",
    points: 10,
    sortOrder: 4670,
    criteria: { type: "event", event: "wilds_interrupt" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-two-birds",
    title: "Two Birds",
    description: "Defeat two monsters with one swing.",
    category: "wilds",
    points: 20,
    sortOrder: 4680,
    criteria: { type: "event", event: "wilds_multi_kill" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-untouchable",
    title: "Untouchable",
    description: 
      "Defeat a Crystal Golem, Magma Brute, Yeti or Storm Titan alone without it hitting you.",
    category: "wilds",
    points: 30,
    sortOrder: 4690,
    criteria: { type: "event", event: "wilds_untouched" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-strength-in-numbers",
    title: "Strength in Numbers",
    description: "Defeat a monster together with another player.",
    category: "wilds",
    points: 15,
    sortOrder: 4700,
    criteria: { type: "event", event: "wilds_shared_kill" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-double-figures",
    title: "Double Figures",
    description: "Reach level 10 in the Wilds.",
    category: "wilds",
    points: 25,
    sortOrder: 4701,
    criteria: { type: "event", event: "wilds_level_10" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-nothing-left-to-learn",
    title: "Nothing Left to Learn",
    description: "Level up in the Wilds until there is nothing left to gain.",
    category: "wilds",
    points: 35,
    sortOrder: 4702,
    criteria: { type: "event", event: "wilds_level_cap" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-maxed-out",
    title: "Maxed Out",
    description: "Pick the same Wilds ability until it cannot get any stronger.",
    category: "wilds",
    points: 10,
    sortOrder: 4703,
    criteria: { type: "event", event: "wilds_ability_maxed" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-not-today",
    title: "Not Today",
    description: "Survive a knockout blow with Second Wind.",
    category: "wilds",
    points: 10,
    sortOrder: 4704,
    criteria: { type: "event", event: "wilds_second_wind" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-forager-1",
    title: "Forager I",
    description: "Gather 100 materials in the Wilds.",
    category: "wilds",
    points: 10,
    sortOrder: 4710,
    criteria: { type: "counter", counter: "wilds_gathered", threshold: 100 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-forager-2",
    title: "Forager II",
    description: "Gather 1,000 materials in the Wilds.",
    category: "wilds",
    points: 35,
    sortOrder: 4720,
    criteria: { type: "counter", counter: "wilds_gathered", threshold: 1000 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-campfire-cook",
    title: "Campfire Cook",
    description: "Cook 25 fish at a campfire.",
    category: "wilds",
    points: 15,
    sortOrder: 4730,
    criteria: { type: "counter", counter: "wilds_cooked", threshold: 25 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-one-of-everything",
    title: "One of Everything",
    description: "Collect all 23 Wilds items at least once.",
    category: "wilds",
    points: 20,
    sortOrder: 4740,
    criteria: { type: "dedupe_count", seenPrefix: "wilds-item:", threshold: 23 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-close-call",
    title: "Close Call",
    description: "Eat with 20 HP or less left.",
    category: "wilds",
    points: 10,
    sortOrder: 4750,
    criteria: { type: "event", event: "wilds_close_call" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-down-but-not-out",
    title: "Down but Not Out",
    description: "Get knocked out in the Wilds.",
    category: "wilds",
    points: 5,
    sortOrder: 4760,
    criteria: { type: "event", event: "wilds_knockout" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-lost-and-found",
    title: "Lost and Found",
    description: "Recover your bag after a knockout.",
    category: "wilds",
    points: 15,
    sortOrder: 4770,
    criteria: { type: "event", event: "wilds_bag_recovered" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-on-the-clock",
    title: "On the Clock",
    description: "Finish a ranked run in the Wilds.",
    category: "wilds",
    points: 15,
    sortOrder: 4780,
    criteria: { type: "dedupe_count", seenPrefix: "wilds-ranked:", threshold: 1 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-ranked-regular",
    title: "Ranked Regular",
    description: "Finish 7 ranked runs in the Wilds.",
    category: "wilds",
    points: 30,
    sortOrder: 4790,
    criteria: { type: "dedupe_count", seenPrefix: "wilds-ranked:", threshold: 7 },
    featureDependency: "wilds",
  },
  {
    id: "wilds-podium",
    title: "Podium",
    description: 
      "End a day in the top 3 of the ranked board, with at least 5 players on it.",
    category: "wilds",
    points: 35,
    sortOrder: 4800,
    criteria: { type: "event", event: "wilds_podium" },
    featureDependency: "wilds",
  },
  {
    id: "wilds-speed-climber",
    title: "Speed Climber",
    description: "Reach the summit on a ranked run.",
    category: "wilds",
    points: 60,
    sortOrder: 4810,
    criteria: { type: "event", event: "wilds_speed_climb" },
    featureDependency: "wilds",
  },
  {
    id: "mining-jackpot",
    title: "Good Find",
    description: "Mine a block with a lot of gold in it.",
    category: "mining",
    points: 20,
    sortOrder: 255,
    criteria: { type: "counter", counter: "mine_jackpots", threshold: 1 },
  },
  {
    id: "mining-high-roller",
    title: "Rich Seam",
    description: "Mine 10 blocks with a lot of gold in them.",
    category: "mining",
    points: 50,
    sortOrder: 256,
    criteria: { type: "counter", counter: "mine_jackpots", threshold: 10 },
  },
  {
    id: "mining-front-row-seat",
    title: "Good Company",
    description: "Be in the room when someone else mines a block with a lot of gold in it.",
    category: "mining",
    points: 10,
    sortOrder: 257,
    criteria: { type: "event", event: "jackpot_witness" },
  },
  {
    id: "exploration-shortcut",
    title: "Shortcut",
    description: "Walk somewhere by clicking the minimap.",
    category: "exploration",
    points: 5,
    sortOrder: 4120,
    criteria: { type: "event", event: "minimap_walk" },
  },
  {
    id: "exploration-let-it-snow",
    title: "Let It Snow",
    description: 
      "Visit the Hub and the Commons while they are decorated for Christmas.",
    category: "exploration",
    points: 10,
    sortOrder: 4130,
    criteria: { type: "dedupe_count", seenPrefix: "snow:", threshold: 2 },
    featureDependency: "christmas",
  },
  {
    id: "exploration-happy-new-year",
    title: "Happy New Year",
    description: "Watch the New Year fireworks in the Hub or the Commons.",
    category: "exploration",
    points: 15,
    sortOrder: 4140,
    criteria: { type: "event", event: "new_year_fireworks" },
    featureDependency: "fireworks",
  },
  {
    id: "exploration-night-owl",
    title: "Night Owl",
    description: "Be in the Hub at night.",
    category: "exploration",
    points: 10,
    sortOrder: 4150,
    criteria: { type: "event", event: "hub_at_night" },
    featureDependency: "dayNight",
  },
  {
    id: "forum-two-cents",
    title: "Two Cents",
    description: "Post your first reply on the forum.",
    category: "forum",
    points: 5,
    sortOrder: 3500,
    criteria: { type: "event", event: "forum_reply" },
  },
  {
    id: "forum-town-crier",
    title: "Town Crier",
    description: "Start your first topic on the forum.",
    category: "forum",
    points: 10,
    sortOrder: 3510,
    criteria: { type: "event", event: "forum_topic" },
  },
  {
    id: "forum-show-and-tell",
    title: "Show and Tell",
    description: "Start a topic in Builds on the forum.",
    category: "forum",
    points: 10,
    sortOrder: 3520,
    criteria: { type: "event", event: "forum_build_topic" },
  },
  {
    id: "forum-well-said",
    title: "Well Said",
    description: "Get likes on your forum posts from 5 different players.",
    category: "forum",
    points: 30,
    sortOrder: 3530,
    criteria: { type: "counter", counter: "forum_likers", threshold: 5 },
  },
  {
    id: "forum-good-idea",
    title: "Good Idea",
    description: "Have one of your Ideas topics marked as planned or done.",
    category: "forum",
    points: 40,
    sortOrder: 3540,
    criteria: { type: "event", event: "forum_idea_accepted" },
  },
  {
    id: "cosmetics-deal-hunter",
    title: "Deal Hunter",
    description: "Buy the Daily Deal.",
    category: "cosmetics",
    points: 15,
    sortOrder: 4060,
    criteria: { type: "event", event: "daily_deal" },
    featureDependency: "shop",
  },
  {
    id: "cosmetics-full-kit",
    title: "Full Kit",
    description: 
      "Wear an aura, a trail, a nameplate and a chat bubble at the same time.",
    category: "cosmetics",
    points: 20,
    sortOrder: 4070,
    criteria: { type: "event", event: "full_kit" },
  },
  {
    id: "cosmetics-party-popper",
    title: "Party Popper",
    description: "Use an item from your Bag.",
    category: "cosmetics",
    points: 10,
    sortOrder: 4080,
    criteria: { type: "event", event: "bag_item_used" },
  },
  {
    id: "cosmetics-showtime",
    title: "Showtime",
    description: "Use an item from your Bag with 3 other players in the room.",
    category: "cosmetics",
    points: 15,
    sortOrder: 4090,
    criteria: { type: "event", event: "bag_item_audience" },
  },
  {
    id: "worldcraft-in-big-letters",
    title: "In Big Letters",
    description: "Place your first 3D text.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 10,
    sortOrder: 5200,
    criteria: { type: "event", event: "voxel_text_placed" },
  },
  {
    id: "worldcraft-moving-words",
    title: "Moving Words",
    description: 
      "Use all 5 motions on your 3D texts: Float, Wave, Sway, Spin and Pulse.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 20,
    sortOrder: 5210,
    criteria: { type: "dedupe_count", seenPrefix: "voxel-motion:", threshold: 5 },
  },
  {
    id: "worldcraft-over-the-rainbow",
    title: "Over the Rainbow",
    description: "Give a 3D text the rainbow fill.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 10,
    sortOrder: 5220,
    criteria: { type: "event", event: "voxel_text_rainbow" },
  },
  {
    id: "worldcraft-room-to-grow",
    title: "Room to Grow",
    description: "Add 50 floor tiles to a room you own.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 15,
    sortOrder: 5230,
    criteria: { type: "dedupe_count", seenPrefix: "floor-added:", threshold: 50 },
  },
  {
    id: "worldcraft-property-portfolio",
    title: "Property Portfolio",
    description: "Own 3 public rooms at the same time.",
    category: "worldcraft",
    categoryGroup: "building",
    points: 20,
    sortOrder: 5240,
    criteria: { type: "event", event: "three_public_rooms" },
  },
  {
    id: "land-landowner",
    title: "Landowner",
    description: "Own a piece of land.",
    category: "land",
    points: 20,
    sortOrder: 5600,
    criteria: { type: "event", event: "land_owner" },
    featureDependency: "land",
  },
  {
    id: "land-moving-day",
    title: "Moving Day",
    description: "Place a copy of one of your rooms on your land.",
    category: "land",
    points: 15,
    sortOrder: 5610,
    criteria: { type: "event", event: "land_room_placed" },
    featureDependency: "land",
  },
  {
    id: "land-name-on-the-door",
    title: "Name on the Door",
    description: "Give your land a name.",
    category: "land",
    points: 5,
    sortOrder: 5620,
    criteria: { type: "event", event: "land_named" },
    featureDependency: "land",
  },
  {
    id: "land-good-neighbours",
    title: "Good Neighbours",
    description: "Have 5 different players visit your land.",
    category: "land",
    points: 30,
    sortOrder: 5630,
    criteria: { type: "dedupe_count", seenPrefix: "land-visitor:", threshold: 5 },
    featureDependency: "land",
  },
  {
    id: "misc-by-the-numbers",
    title: "By the Numbers",
    description: "Open My Stats.",
    category: "misc",
    points: 5,
    sortOrder: 4300,
    criteria: { type: "event", event: "stats_opened" },
  },
];

const definitionById = new Map(
  ACHIEVEMENT_DEFINITIONS.map((d) => [d.id, d] as const)
);

const definitionsByEvent = new Map<AchievementEventKey, AchievementDefinition[]>();
const definitionsByCounter = new Map<
  AchievementCounterKey,
  AchievementDefinition[]
>();
const definitionsByDedupePrefix = new Map<string, AchievementDefinition[]>();
const definitionsByStreakCounter = new Map<
  AchievementCounterKey,
  AchievementDefinition[]
>();
const dailySetAchievements: AchievementDefinition[] = [];
const loginStreakAchievements: AchievementDefinition[] = [];
const daysHereAchievements: AchievementDefinition[] = [];
const apThresholdAchievements: AchievementDefinition[] = [];
const playerLevelAchievements: AchievementDefinition[] = [];

for (const def of ACHIEVEMENT_DEFINITIONS) {
  if (def.criteria.type === "event") {
    const list = definitionsByEvent.get(def.criteria.event) ?? [];
    list.push(def);
    definitionsByEvent.set(def.criteria.event, list);
  } else if (def.criteria.type === "counter") {
    const list = definitionsByCounter.get(def.criteria.counter) ?? [];
    list.push(def);
    definitionsByCounter.set(def.criteria.counter, list);
  } else if (def.criteria.type === "login_streak") {
    loginStreakAchievements.push(def);
  } else if (def.criteria.type === "days_here") {
    daysHereAchievements.push(def);
  } else if (def.criteria.type === "ap_threshold") {
    apThresholdAchievements.push(def);
  } else if (def.criteria.type === "player_level") {
    playerLevelAchievements.push(def);
  } else if (def.criteria.type === "dedupe_count") {
    const list = definitionsByDedupePrefix.get(def.criteria.seenPrefix) ?? [];
    list.push(def);
    definitionsByDedupePrefix.set(def.criteria.seenPrefix, list);
  } else if (def.criteria.type === "daily_set") {
    dailySetAchievements.push(def);
  } else if (def.criteria.type === "streak_counter") {
    const list = definitionsByStreakCounter.get(def.criteria.counter) ?? [];
    list.push(def);
    definitionsByStreakCounter.set(def.criteria.counter, list);
  }
}

export function listDailySetAchievements(): ReadonlyArray<AchievementDefinition> {
  return dailySetAchievements;
}

export function getAchievementDefinition(
  id: string
): AchievementDefinition | undefined {
  return definitionById.get(id);
}

export function listAchievementsForEvent(
  event: AchievementEventKey
): ReadonlyArray<AchievementDefinition> {
  return definitionsByEvent.get(event) ?? [];
}

export function listAchievementsForCounter(
  counter: AchievementCounterKey
): ReadonlyArray<AchievementDefinition> {
  return definitionsByCounter.get(counter) ?? [];
}

export function listLoginStreakAchievements(): ReadonlyArray<AchievementDefinition> {
  return loginStreakAchievements;
}

export function listDaysHereAchievements(): ReadonlyArray<AchievementDefinition> {
  return daysHereAchievements;
}

export function listApThresholdAchievements(): ReadonlyArray<AchievementDefinition> {
  return apThresholdAchievements;
}

export function listPlayerLevelAchievements(): ReadonlyArray<AchievementDefinition> {
  return playerLevelAchievements;
}

export function listAchievementsForDedupePrefix(
  seenPrefix: string
): ReadonlyArray<AchievementDefinition> {
  return definitionsByDedupePrefix.get(seenPrefix) ?? [];
}

export function listAchievementsForStreakCounter(
  counter: AchievementCounterKey
): ReadonlyArray<AchievementDefinition> {
  return definitionsByStreakCounter.get(counter) ?? [];
}

export function isAchievementOnlySku(sku: string): boolean {
  return String(sku ?? "")
    .trim()
    .toLowerCase()
    .startsWith("ach-");
}

export function isWorldCupAchievementCounter(
  counter: AchievementCounterKey
): boolean {
  return WORLDCUP_ACHIEVEMENT_COUNTERS.has(counter);
}

export function isWorldCupAchievementEvent(event: AchievementEventKey): boolean {
  return WORLDCUP_ACHIEVEMENT_EVENTS.has(event);
}

export function isMosquitoTagAchievementEvent(
  event: AchievementEventKey
): boolean {
  return MOSQUITO_TAG_ACHIEVEMENT_EVENTS.has(event);
}
