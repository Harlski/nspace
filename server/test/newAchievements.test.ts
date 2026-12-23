import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";

import { ACHIEVEMENT_DEFINITIONS } from "../src/achievementDefinitions.js";
import { isAchievementHidden, isFeatureDependencyOff } from "../src/achievementAvailability.js";
import { isNight, dayNightStateFor } from "../src/dayNight.js";
import { ENEMIES, ITEM_IDS } from "../src/wilds/defs.js";
import type { WildsProgressEvent } from "../src/wilds/progress.js";

type Store = typeof import("../src/achievementStore.js");
type Admin = typeof import("../src/adminRuntimeSettingsStore.js");

const A = "NQ07 TEST000000000000000000000000000001";
const B = "NQ07 TEST000000000000000000000000000002";
const player = (i: number) => `NQ07 VISIT${String(i).padStart(29, "0")}`;

let dir = "";
let store: Store;
let admin: Admin;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-new-ach-"));
  process.env.LOGIN_STREAK_STORE_FILE = path.join(dir, "login-streaks.json");
  process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "admin.json");
  admin = await import("../src/adminRuntimeSettingsStore.js");
  store = await import("../src/achievementStore.js");
});
let n = 0;
beforeEach(() => {
  store._resetAchievementStoreForTests();
  const campaign = path.join(dir, `campaigns-${n++}.sqlite`);
  process.env.CAMPAIGN_STORE_SQLITE_PATH = campaign;
  admin.patchAdminRuntimeSettings({ holidayMode: "off", dayNightMode: "off", landMode: "on" });
  store.initAchievementStore();
});
after(() => {
  store._resetAchievementStoreForTests();
  fs.rmSync(dir, { recursive: true, force: true });
});

const done = (wallet = A): Set<string> =>
  new Set(store.getAchievementsForWallet(wallet).achievements.filter((a) => a.completed).map((a) => a.achievementId));
const row = (id: string, wallet = A) =>
  store.getAchievementsForWallet(wallet).achievements.find((a) => a.achievementId === id);
const wilds = (...evs: WildsProgressEvent[]) => evs.forEach((ev) => store.recordWildsProgress(A, ev));

test("ids are unique, and Wilds and land achievements depend on their feature", () => {
  const ids = ACHIEVEMENT_DEFINITIONS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const d of ACHIEVEMENT_DEFINITIONS) {
    if (d.category === "wilds" || d.category === "land") assert.equal(d.featureDependency, d.category, d.id);
  }
});

test("every achievement reads in every language", () => {
  const locales = new URL("../../packages/i18n/src/locales/", import.meta.url);
  for (const locale of ["en", "es", "fil", "pt-BR", "tr", "vi"]) {
    const texts = JSON.parse(fs.readFileSync(new URL(`${locale}.json`, locales), "utf8")) as Record<string, string>;
    for (const d of ACHIEVEMENT_DEFINITIONS) {
      if (d.category === "mosquito_tag" && locale !== "en") continue; // Only in English so far.
      for (const [field, english] of [["title", d.title], ["description", d.description]] as const) {
        const text = texts[`achievements.${d.id}.${field}`];
        assert.ok(text, `${locale} ${d.id}.${field}`);
        if (locale === "en" && d.category === "wilds") assert.equal(text, english);
      }
      assert.ok(texts[`achievements.category.${d.category}`], `${locale} ${d.category}`);
    }
  }
});

test("collect-them-all achievements ask for exactly what the Wilds hold", () => {
  const threshold = (id: string) => {
    const c = ACHIEVEMENT_DEFINITIONS.find((d) => d.id === id)!.criteria;
    return c.type === "dedupe_count" ? c.threshold : null;
  };
  assert.equal(threshold("wilds-one-of-everything"), ITEM_IDS.length);
  assert.equal(threshold("wilds-field-guide"), Object.keys(ENEMIES).length);
});

test("Wilds: zones, summit and one-time deeds", () => {
  wilds({ type: "zone", index: 1 }, { type: "zone", index: 2 }, { type: "summit" }, { type: "barrier" });
  wilds({ type: "multiKill" }, { type: "closeCall" }, { type: "knockout" }, { type: "bagRecovered" }, { type: "podium", day: "2026-01-01" });
  const got = done();
  for (const id of ["into-the-wilds", "bog-standard", "on-top-of-the-world", "right-of-way", "two-birds", "close-call", "down-but-not-out", "lost-and-found", "podium"]) {
    assert.ok(got.has(`wilds-${id}`), id);
  }
  assert.ok(!got.has("wilds-crystal-clear"));
});

test("Wilds: levels, a maxed ability and Second Wind", () => {
  wilds({ type: "level", level: 9, last: false });
  assert.ok(!done().has("wilds-double-figures"));
  wilds({ type: "level", level: 10, last: false });
  assert.ok(done().has("wilds-double-figures") && !done().has("wilds-nothing-left-to-learn"));
  wilds({ type: "level", level: 15, last: true }, { type: "abilityMaxed" }, { type: "secondWind" });
  for (const id of ["nothing-left-to-learn", "maxed-out", "not-today"]) assert.ok(done().has(`wilds-${id}`), id);
  // The level cap is a secret the text must not give away.
  assert.ok(!/\d/.test(row("wilds-nothing-left-to-learn")!.description));
});

test("Wilds: kills unlock at their moment, tallies when saved, and each unlock is told once", () => {
  const told: string[] = [];
  const kill = (enemy: "slime" | "yeti", extra = {}): void =>
    store.recordWildsProgress(
      A,
      { type: "kill", enemy, interrupted: false, shared: false, untouched: false, ...extra },
      (u) => told.push(...u.map((x) => x.achievementId))
    );
  kill("slime");
  assert.deepEqual(told, ["wilds-first-blood"]);
  kill("yeti", { untouched: true, interrupted: true, shared: true });
  assert.deepEqual(told.slice(1).sort(), ["wilds-abominable", "wilds-interrupted", "wilds-strength-in-numbers", "wilds-untouchable"]);
  for (let i = 0; i < 48; i++) kill("slime");
  assert.ok(!told.includes("wilds-monster-hunter-1"), "saved together a little later");
  store.flushPendingProgress();
  assert.ok(told.includes("wilds-monster-hunter-1"));
  assert.equal(new Set(told).size, told.length);
  assert.equal(row("wilds-monster-hunter-2")!.progress, 50);
  assert.equal(row("wilds-field-guide")!.progress, 2);
});

test("Wilds: materials, cooking and items", () => {
  wilds({ type: "gather", count: 60 }, { type: "gather", count: 40 });
  for (let i = 0; i < 25; i++) wilds({ type: "cook" });
  wilds({ type: "items", ids: ITEM_IDS.slice(1) }, { type: "items", ids: ITEM_IDS.slice(1) });
  store.flushPendingProgress();
  assert.ok(done().has("wilds-forager-1") && done().has("wilds-campfire-cook"));
  assert.equal(row("wilds-one-of-everything")!.progress, ITEM_IDS.length - 1);
  wilds({ type: "items", ids: [ITEM_IDS[0]!] });
  store.flushPendingProgress();
  assert.ok(done().has("wilds-one-of-everything"));
});

test("Wilds: ranked runs count once per day", () => {
  wilds({ type: "ranked", day: "2026-01-01", cleared: false }, { type: "ranked", day: "2026-01-01", cleared: false });
  assert.ok(done().has("wilds-on-the-clock"));
  assert.equal(row("wilds-ranked-regular")!.progress, 1);
  assert.ok(!done().has("wilds-speed-climber"));
  for (let d = 2; d <= 7; d++) wilds({ type: "ranked", day: `2026-01-0${d}`, cleared: d === 7 });
  assert.ok(done().has("wilds-ranked-regular") && done().has("wilds-speed-climber"));
});

test("guests get nothing", () => {
  store.recordWildsProgress("guest:abc", { type: "zone", index: 1 });
  store.recordBagItemUsed("guest:abc", 9);
  store.recordLandVisitor(A, "guest:abc");
  store.flushPendingProgress();
  assert.equal(row("land-good-neighbours")!.progress, 0);
});

test("jackpots: the miner counts, the others witness", () => {
  const told: string[] = [];
  for (let i = 0; i < 10; i++) store.recordJackpot(A, [A, B], (w, u) => told.push(...u.map((x) => `${w === A ? "A" : "B"} ${x.achievementId}`)));
  assert.deepEqual(told, ["A mining-jackpot", "B mining-front-row-seat", "A mining-high-roller"]);
});

test("bag items, 3D text and floor", () => {
  store.recordBagItemUsed(A, 2);
  assert.ok(done().has("cosmetics-party-popper") && !done().has("cosmetics-showtime"));
  store.recordBagItemUsed(A, 3);
  assert.ok(done().has("cosmetics-showtime"));

  store.recordVoxelText(A, { placed: true, motion: "none", rainbow: false });
  assert.ok(done().has("worldcraft-in-big-letters") && !done().has("worldcraft-over-the-rainbow"));
  for (const motion of ["float", "wave", "sway", "spin", "spin"]) store.recordVoxelText(A, { placed: false, motion, rainbow: true });
  assert.equal(row("worldcraft-moving-words")!.progress, 4);
  store.recordVoxelText(A, { placed: false, motion: "pulse", rainbow: false });
  assert.ok(done().has("worldcraft-moving-words") && done().has("worldcraft-over-the-rainbow"));

  const tiles = Array.from({ length: 49 }, (_, x) => ({ x, z: 0 }));
  store.queueOwnedFloorAdded(A, "room-a", tiles);
  store.queueOwnedFloorAdded(A, "room-a", tiles);
  store.flushPendingProgress();
  assert.equal(row("worldcraft-room-to-grow")!.progress, 49);
  store.queueOwnedFloorAdded(A, "room-b", tiles.slice(0, 1));
  store.flushPendingProgress();
  assert.ok(done().has("worldcraft-room-to-grow"));
});

test("land visitors: five different players, never the owner", () => {
  store.recordLandVisitor(A, A);
  for (let i = 0; i < 4; i++) for (let again = 0; again < 2; again++) store.recordLandVisitor(A, player(i));
  assert.equal(row("land-good-neighbours")!.progress, 4);
  store.recordLandVisitor(A, player(4));
  assert.ok(done().has("land-good-neighbours"));
});

test("Christmas needs both rooms, and only counts while it is on", () => {
  store.recordChristmasVisit(A, "hub");
  store.recordChristmasVisit(A, "commons");
  assert.ok(!done().has("exploration-let-it-snow"));
  assert.equal(row("exploration-let-it-snow")!.availability, "temporarily_unavailable");
  admin.patchAdminRuntimeSettings({ holidayMode: "christmas" });
  store.recordChristmasVisit(B, "hub");
  store.recordChristmasVisit(B, "hub");
  assert.ok(!done(B).has("exploration-let-it-snow"));
  store.recordChristmasVisit(B, "commons");
  assert.ok(done(B).has("exploration-let-it-snow"));
});

test("features that are switched off stay out of the list, except what was already earned", () => {
  const total = (w: string) => store.getPlayerActivitySnapshot(w).totalAchievements;
  store.fireAchievementEvent(A, "land_owner");
  assert.ok(row("land-landowner", B));
  const before = total(B);
  admin.patchAdminRuntimeSettings({ landMode: "off" });
  assert.equal(row("land-landowner", B), undefined);
  assert.equal(row("exploration-night-owl", B), undefined);
  assert.equal(row("land-moving-day"), undefined);
  assert.ok(row("land-landowner")!.completed);
  assert.equal(total(B), before - 4);
  assert.equal(total(A), before - 3);
  store.fireAchievementEvent(B, "land_owner");
  admin.patchAdminRuntimeSettings({ landMode: "on", dayNightMode: "auto" });
  assert.ok(!row("land-landowner", B)!.completed, "nothing is earned while off");
  assert.ok(row("exploration-night-owl", B));
});

test("availability: only unannounced features are hidden", () => {
  const off = { completed: false, shopOpen: false, shaperReachable: false };
  for (const featureDependency of ["wilds", "land", "dayNight"] as const) {
    assert.ok(isAchievementHidden({ ...off, featureDependency }));
    assert.ok(!isAchievementHidden({ ...off, completed: true, featureDependency }));
    assert.ok(!isAchievementHidden({ ...off, [featureDependency]: true, featureDependency }));
  }
  for (const featureDependency of ["shop", "shaper", "christmas", "fireworks"] as const) {
    assert.ok(isFeatureDependencyOff({ ...off, featureDependency }));
    assert.ok(!isAchievementHidden({ ...off, featureDependency }));
  }
});

test("night follows the clock", () => {
  const cycle = 48 * 60_000;
  const at = (phase: number) => isNight(dayNightStateFor("auto", phase * cycle));
  assert.deepEqual([0.25, 0.6, 0.7, 0.85, 0.95].map(at), [false, false, true, true, false]);
  assert.ok(isNight(dayNightStateFor("night", 0)));
  assert.ok(!isNight(null));
});
