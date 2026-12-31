# Reasons — 0.18.3 (patch-notes version)

**Patch-notes version:** `0.18.3` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The Experience Hall gets achievements, days that are over, replays that can be shared, links into a game, and games that whoever invites can change ([ADR 0035](../../../docs/adr/0035-results-that-can-be-trusted.md)).

---

## By area

### Repo / docs

- `docs/experience-hall.md` (achievements, replays, settings and seed, links), `docs/guests.md`, `docs/process.md`, `docs/features-checklist.md`, `docs/live-service-implementation.md`, ADR 0035.

### Client

- `connected/hallReplay.ts`, `hallReplayFloor.ts`: a replay over everything else, drawn by the game with the code of session replay (`replay/rooms/hall.ts`). Color Call has no room any more by then, so its floor is a drawn picture there.
- Sound in replays: `HallPart` takes a `HallSound` (only `showReplay` gives one, session replay stays silent) and has one `Ear` for the game. `Ear` can be silent while a picture is worked out (`hears`), forgets what was still to come after a jump (`cut`), and begins a held sound as soon as there is sound at all, also in a run. A shared link has a sound engine of its own until Space opens (`boot.ts`).
- `connected/hallBoard.ts`, `hallDay.ts`, `hallRules.ts`, `hallShare.ts`; `hallLobby.ts` has pages for days and best games, settings, taking somebody out, the link and signing in.
- `invite/gameLink.ts` (`?join=`), `invite/replayLink.ts` (`?replay=`), `boot.ts` (`bootstrapReplay`: a shared replay before the front page).
- The window to sign in could not be seen in the lobby of a game (`hud--game` hid it). It can now.
- The lobby of a game on a small phone: Start is always in view, and the name takes one line while a party waits. Five lives fit into the bar.

### Server

- `hall/achievements.ts`: 36 achievements (category `games`), scores and what makes a lobby full (`partyFeats`).
- `hall/tape.ts`, `hall/store.ts`: `hall_replays` (the best runs) and `hall_shared` (those with a link). `GET /api/hall/replays/:code`.
- `hall/shared/rules.ts`: settings and seed. All eight games read them.
- `hall/invites.ts`, `hall/hall.ts`: `link`, `remove`, `rules`, `history`, `replay`, `share`; `handOver` gives the place of a guest to the account they sign in with (`wasToken` on the game connection proves that it was them).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- Two new tables in `connected.sqlite`, made at the first start.
