# Reasons — 0.10.1 (patch-notes version)

**Patch-notes version:** `0.10.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Wilds: hidden levels with ability picks, eight auto-attack abilities, a safe camp in every zone, and two much harder open-world zones (Frostfell, Stormcrown).

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- **Wilds hidden experience** ([server/src/wilds/run.ts](../../../server/src/wilds/run.ts), [defs.ts](../../../server/src/wilds/defs.ts), [engine.ts](../../../server/src/wilds/engine.ts)): `RunState` gains `xp`, `level`, `pendingPicks`. Kills give every helper still in the zone the enemy's `xp`; gathering gives 1. `addXp` levels on `40 × 1.35^(level-1)` up to 20 and queues one pick per level; `nextOffer` shows this zone's entry pick first, then queued level picks (`offer.zone = 0`). Nothing about XP/level goes on the wire. Why: power growth inside a zone (grinding before the next room) without a level UI.
- **Auto-attack abilities**: Storm Call (bolt for 150% + arc within 3 tiles), Cleave (40%/stack to enemies next to the target), Keen Eye (15%/stack crit ×2), Ember Edge (3 dps/stack for 4 s), Executioner (+50%/stack under 30% HP), Bramble Hide (30%/stack reflected), Double Strike (15%/stack extra swing), Momentum (+6%/stack per consecutive hit, 5 max). Chance rolls only happen for owned abilities so existing RNG sequences are unchanged. `wildsHit` gains `proc`; new visual-only `wildsFx`.
- **Safe camp** ([layout.ts](../../../server/src/wilds/layout.ts) `SAFE_CAMP`, engine): enemies can't stand in it, drop / skip targets inside it, telegraph tiles inside it are clipped, players don't swing from it (approach avoids camp tiles), damage is ignored there, regen 4 HP/s after 2 s, combat lock off.
- **Open-world zones 5-6** (Frostfell, Stormcrown): per-zone `bounds` (roomLayouts uses them), polyline-drawn rivers / chasms / ridges, no gates, waystone `cost` attuned once per run (`z<n>:waystone` unlock; free with a later grave). Four enemies (wolf, yeti, hawk, titan) and four drop items. Zone 4's waystone now leads on; zone 6 is the summit.

### Client

- Wilds: wire types; Frost Wolf / Yeti / Storm Hawk / Storm Titan voxel models, `ice` wall decor, camp outline + lanterns, lightning bolt / arc and level-up effects, proc-coloured damage numbers, waystone attunement label and menu entry, "Safe camp" chip, level-up card (waits during a fight; ✨ chip opens it early).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
