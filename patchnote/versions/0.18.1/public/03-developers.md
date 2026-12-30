# Public patch notes — developers (`0.18.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `client/src/communityGames/passage.ts`: the way through a banner. The host of community games can give `expects(id)` (fetch the world of a game at the jump) and `landing()` (where the face of the player lands).
- [NEW] `client/src/connected/worlds/show.ts` plays a recorded run behind a title. Make the runs again after a change to the rules or the view of a game: `npx tsx server/scripts/hall-shows.ts <id>`.
- [NEW] The game connection takes `start=arcade` or `start=hub` with `resume=1` (`startRoom` in `server/src/rooms.ts`).
- [CHANGE] `onlineCount` has `guests` next to `count`.
- [CHANGE] `hall` `choose` also works in the middle of a run and leads to the title. Guests may ask for `boards`.
- [CHANGE] A new game of the hall needs colors in `hall.css` and a run for its title: [Adding a game](https://github.com/Harlski/nspace/blob/main/docs/experience-hall.md#adding-a-game).
