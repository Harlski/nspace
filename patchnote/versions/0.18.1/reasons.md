# Reasons — 0.18.1 (patch-notes version)

**Patch-notes version:** `0.18.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

A passage through the banner that is made of the banner's own picture, a title screen for each game of the Experience Hall, more on the screen of guests, and a choice on the login where to begin.

---

## By area

### Repo / docs

- `docs/experience-hall.md` (title, passage, runs behind titles), `docs/guests.md` (what guests see, the choice on the login), `docs/process.md` (`start`, `onlineCount.guests`), `docs/features-checklist.md`.

### Client

- `communityGames/passage.ts` (new) replaces the emoji on dark blue in `hallDoor.ts` and `gameWorld.ts`. The picture of the banner (`banner.ts` `seen`) becomes isometric blocks with rings that run through them, the face of the player over the middle, the name only after 900 ms. It lands where `landing()` says, and waits 2.5 s at most for the world.
- `connected/hallLobby.ts`, `hall.ts`, `hall.css`: the lobby is the title of a game. Results and How to play share one place (`howTo` in `hallInfo.ts`). The rules never come by themselves any more: `nspace_hall_known` and the card before a first run are gone, and the window of the hall has **How to play**. The key for Play starts for the owner of an invite and does nothing for others who wait.
- `connected/worlds/show.ts` and `worlds/shows/*.json` (new): the run behind a title, drawn by the world class itself. `shell.ts` turns it into the real run without another canvas. The veil between two runs is light in light worlds.
- `startPlace.ts` (new), `lobby.ts`, `ui/mainMenu.ts`, `ui/front.css`: Hub or Arcade on the login (`nspace_start_place`), only while the Arcade is open for that account.
- `guest/hud.ts`: people online (from 3, gone below 2) and a switch for music and effects.

### Server

- `rooms.ts`: `startRoom` for `start=arcade|hub`; `onlineCount` has `guests`.
- `hall/hall.ts`: `choose` in the middle of a run; guests may read boards, and are on none.
- `scripts/hall-shows.ts` (new) plays every game and keeps a run for its title.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
