/**
 * Most JSON stores start empty when their file cannot be read, and the next save replaces it. This
 * keeps a copy of such a file first, next to it, and tells the operator. Without the files in
 * `RequiredFile` the server does not start at all.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type Shape = {
  /** Fields the store reads. At least one must be there, and all that are must have this type. */
  lists?: string[];
  maps?: string[];
  /** Versions the store loads; it ignores the whole file for any other. */
  versions?: number[];
};

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const COPY_MARK = ".unreadable-";

/** File, the variable that can move it, and what the store expects in it. */
const DATA_FILES: [file: string, env: string | null, shape: Shape][] = [
  ["admin-runtime-settings.json", "ADMIN_RUNTIME_SETTINGS_FILE", { maps: ["settings"] }],
  ["analytics-allowlist.json", "ANALYTICS_ALLOWLIST_PATH", { lists: ["wallets"], versions: [1] }],
  ["billboards.json", null, { lists: ["billboards"] }],
  ["builtin-room-names.json", "BUILTIN_ROOM_NAMES_FILE", { maps: ["displayNames"] }],
  ["canvas-claims.json", null, {}],
  ["chat-substitutions.json", "CHAT_SUBSTITUTION_STORE_FILE", { lists: ["substitutions"] }],
  ["daily-earn-allowance.json", "DAILY_EARN_ALLOWANCE_FILE", { maps: ["spentLunaByWallet"] }],
  ["designs.json", null, { lists: ["designs", "snapshots", "entitlements"] }],
  ["feedback/tickets.json", "FEEDBACK_STORE_FILE", { lists: ["tickets"] }],
  ["header-marquee-settings.json", "HEADER_MARQUEE_SETTINGS_FILE", { maps: ["settings"] }],
  ["legal-consent.json", "LEGAL_CONSENT_STORE_FILE", { maps: ["consents"] }],
  ["login-streaks.json", "LOGIN_STREAK_STORE_FILE", { maps: ["streaks"] }],
  ["maze-records.json", null, { lists: ["records"] }],
  ["mining-challenges.json", "MINING_CHALLENGE_STORE_FILE", { lists: ["begins"], maps: ["challenges", "immunity", "grants"] }],
  ["moderation.json", "MODERATION_STORE_FILE", { maps: ["usernameSetBanned", "channelMuted", "miningBanned"] }],
  ["player-choices.json", "PLAYER_CHOICES_STORE_FILE", { maps: ["choices"] }],
  ["player-last-sessions.json", "PLAYER_LAST_SESSION_STORE_FILE", { maps: ["sessions"] }],
  ["player-profiles.json", "PLAYER_PROFILE_STORE_FILE", { maps: ["profiles"] }],
  ["replay-moments.json", "REPLAY_MOMENTS_STORE_FILE", { lists: ["moments"] }],
  ["replay-review.json", "REPLAY_REVIEW_STORE_FILE", { maps: ["limits", "decisions"], lists: ["filters"] }],
  ["room-public-demotion-notices.json", null, { maps: ["byOwner"] }],
  ["room-thumbs-up.json", null, { maps: ["rooms"] }],
  ["rooms.json", null, { lists: ["rooms"], versions: [1, 2, 3, 4, 5, 6, 7, 8] }],
  ["sale-displays.json", null, { lists: ["saleDisplays"] }],
  ["signboards.json", null, { lists: ["signboards"] }],
  ["terms-privacy-acceptance.json", "TERMS_PRIVACY_ACCEPTANCE_STORE_FILE", { maps: ["consents"] }],
  ["unlock-pad-grants.json", "UNLOCK_PAD_GRANT_STORE_FILE", { maps: ["grants"] }],
  ["voxel-texts.json", "VOXEL_TEXT_STORE_FILE", { lists: ["voxelTexts"] }],
  ["wilds-state.json", "WILDS_STORE_FILE", { maps: ["profiles", "zones", "players", "graves", "blocks"], versions: [1, 2] }],
  ["worldcup-balls.json", null, { lists: ["balls"] }],
  ["worldcup-goal-rewards.json", "WORLDCUP_GOAL_REWARDS_FILE", { maps: ["walletPaid"] }],
  ["worldcup-scores.json", "WORLDCUP_SCORES_FILE", { maps: ["today", "history", "profiles", "countries", "players"] }],
];
const WORLD_FILES: [file: string, shape: Shape][] = [
  ["play-space-templates.json", { lists: ["templates"], versions: [1] }],
  ["tutorial-templates.json", { lists: ["templates"], versions: [1] }],
  ["world-state.json", { maps: ["rooms"], versions: [1] }],
];
const ROOM_SHAPE: Shape = { lists: ["obstacles"], versions: [1] };
const SPAWN_SHAPE: Shape = { maps: ["spawns"], versions: [1] };

/** Player rooms and paid unlocks: starting without them loses more than being offline does. */
type RequiredFile = "rooms.json" | "unlock-pad-grants.json";
const pathOf = new Map<string, string>();

const isMap = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Why a store could not use this content, or null. */
function problem(raw: Buffer, shape: Shape | undefined): string | null {
  let data: unknown;
  try {
    data = JSON.parse(raw.toString("utf8"));
  } catch {
    return "not valid JSON";
  }
  if (!shape) return null;
  if (!isMap(data)) return "not a JSON object";
  if (shape.versions && !shape.versions.includes(data.version as number)) {
    return `unknown version ${JSON.stringify(data.version)?.slice(0, 40)}`;
  }
  const fields = [...(shape.lists ?? []), ...(shape.maps ?? [])];
  if (fields.length && !fields.some((f) => data[f] !== undefined)) return `no "${fields[0]}"`;
  for (const f of fields) {
    const v = data[f];
    if (v === undefined) continue;
    const ok = shape.lists?.includes(f) ? Array.isArray(v) && !v.includes(null) : isMap(v);
    if (!ok) return `damaged "${f}"`;
  }
  return null;
}

/** Copies that still have to be looked at; the operator removes them. */
const copies = new Set<string>();
/** Shape per file, and the file state that was checked last. */
const shapes = new Map<string, Shape | undefined>();
const checked = new Map<string, string>();
/** Files that could not be used when they were checked last, and why. */
const unusable = new Map<string, string>();

/**
 * Checks one store file and keeps a copy if its store cannot use it: one copy per content, however
 * often the server starts. Never throws. Stores that read their file again while the server runs
 * call this when that fails.
 */
export function checkStoreFile(file: string): void {
  try {
    const st = fs.statSync(file, { throwIfNoEntry: false });
    if (!st?.isFile()) return;
    const state = `${st.ino}:${st.size}:${st.mtimeMs}`;
    if (checked.get(file) === state) return;
    checked.set(file, state);
    unusable.delete(file);
    let raw: Buffer | null = null;
    let why: string | null;
    try {
      raw = fs.readFileSync(file);
      why = problem(raw, shapes.get(file));
    } catch (e) {
      why = (e as Error).message;
    }
    if (why) {
      unusable.set(file, why);
      keepCopy(file, raw, st, why);
    }
  } catch (e) {
    if (!unusable.has(file)) unusable.set(file, (e as Error).message);
    console.error(`[data] DAMAGED FILE ${file} COULD NOT BE COPIED. Copy it by hand now:`, e);
  }
}

function keepCopy(file: string, raw: Buffer | null, st: fs.Stats, why: string): void {
  const id = raw
    ? createHash("sha256").update(raw).digest("hex").slice(0, 16)
    : `inode${st.ino}`;
  const dir = path.dirname(file);
  const prefix = path.basename(file) + COPY_MARK;
  const known = fs.readdirSync(dir).find((f) => f.startsWith(prefix) && f.endsWith(`-${id}.bak`));
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
  const copy = path.join(dir, known ?? `${prefix}${stamp}-${id}.bak`);
  if (!known) {
    if (raw) {
      fs.writeFileSync(`${copy}.tmp`, raw, { mode: st.mode });
      fs.renameSync(`${copy}.tmp`, copy);
    } else {
      // The content cannot be read now: a second name keeps it when the store replaces the file.
      fs.linkSync(file, copy);
    }
  }
  copies.add(copy);
  console.error(
    `[data] DAMAGED FILE ${file} (${why}). Its store does not load it and may replace the file. ` +
      `The content is kept in ${copy}`
  );
}

/** Copies of damaged files that are still on disk, for Admin → System. */
export function damagedStoreCopies(): string[] {
  return [...copies].filter((f) => fs.existsSync(f)).sort();
}

/** Checks every JSON store. A file is read once; a second call only looks at changed files. */
export function checkStoreFiles(): void {
  const worldDir = process.env.WORLD_STATE_DIR ? path.resolve(process.env.WORLD_STATE_DIR) : DATA_DIR;
  for (const [name, env, shape] of DATA_FILES) {
    const moved = env && process.env[env]?.trim();
    const file = moved ? path.resolve(moved) : path.join(DATA_DIR, name);
    shapes.set(file, shape);
    pathOf.set(name, file);
  }
  for (const [name, shape] of WORLD_FILES) shapes.set(path.join(worldDir, name), shape);

  const found = new Set(shapes.keys());
  const dirs = new Set([DATA_DIR, worldDir, ...[...found].map((f) => path.dirname(f))]);
  const list = (dir: string, stores: boolean, shape?: Shape): void => {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      const file = path.join(dir, name);
      if (name.includes(COPY_MARK) && name.endsWith(".bak")) copies.add(file);
      if (!stores || !name.endsWith(".json")) continue;
      if (!shapes.has(file)) shapes.set(file, shape);
      found.add(file);
    }
  };
  // Files without a line above, such as those of a new store, only have to be valid JSON.
  for (const dir of dirs) list(dir, dir === DATA_DIR || dir === worldDir);
  list(path.join(worldDir, "rooms"), true, ROOM_SHAPE);
  list(path.join(worldDir, "spawns"), true, SPAWN_SHAPE);

  for (const file of found) checkStoreFile(file);
}

/** Ends the process if one of these files is there but cannot be used. Call `checkStoreFiles` first. */
export function refuseIfDamaged(...names: RequiredFile[]): void {
  const bad = names.map((n) => pathOf.get(n)!).filter((f) => unusable.has(f));
  if (!bad.length) return;
  for (const file of bad) {
    console.error(
      `[data] Refusing to start: ${file} exists but cannot be used (${unusable.get(file)}). ` +
        `It is left as it is. Repair or restore it, then start again. ` +
        `Steps: "Damaged data files" in docs/live-service-implementation.md`
    );
  }
  process.exit(1);
}
