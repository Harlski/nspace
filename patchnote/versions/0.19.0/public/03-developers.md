# Public patch notes — developers (`0.19.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `GET /api/guest/status?new=1` has `first`: the ids of the games that Play starts, in order.
- [NEW] `mountFirstGame` (`client/src/guest/firstGame.ts`) shows games behind the front page and after one another. Each is a `Table` (`table.ts`): `hallTable.ts` for the hall, `bounceTable.ts` for Big Bounce.
- [NEW] `Solo` (`client/src/post/solo.ts`) takes a `Rival`, somebody made up to race against, and `BounceSolo` takes a `Company`.
- [NEW] `HallWorldId` are the games of the hall that run in a page alone. All of them are in `GAMES` of `client/src/post/games.ts`, also those that cannot be in a post.
- [NEW] People in a world of a community game can have a `hat`, and marks a `level` or a `gift`. Only the page that plays alone sets them: the server does not send them.
- [NEW] The view of Slide can have `gift`, the room with a present in its door.
- [NEW] See [docs/guests.md](../../../../docs/guests.md#the-first-games).
- [NEW] `hall` messages from the client: `ask { address }`, `decline { id }`, `to { address, game }`, `again { on }`, and `own` for `play`. From the server: `wait` with the floor somebody waits on, `at` (the time of the server) in `run`, and `after` in a run with others that is over.
- [NEW] `HallLobby` has `here` and `people`, `HallInvite` has `looks` and `startsInMs`, and `invite` has `by` when one person was asked. `FriendWire` has `game` and `waits`.
- [NEW] A game with a world of its own needs `waitsOn()` for the floor people wait on. `trackFor(p, to)` is for games in which one player must not see all of another one (Hidden Path).
- [NEW] `HallGameId` has `skid` and `overboard`. What server and client both work out for them is in `shared/rink.ts` and `shared/tide.ts`.
- [CHANGE] The view of Hidden Path has no `choice` and `last` any more, and `closes`, `rushes`, `across` and `got` instead. The view of Color Call has `lives`. Recordings and replays from before are still drawn.
- [CHANGE] The clock of a run on screen is `NewsClock` and `TimeLine` in `client/src/connected/hallClock.ts`.
