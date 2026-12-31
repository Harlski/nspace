# Public patch notes — developers (`0.18.3`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `hall` messages from the client: `link { code }`, `remove { address }`, `rules { rules }`, `history { game, before }`, `replay { id }`, `share { id }`. From the server: `history`, `replay`, and new notes. `HallInvite` has `code` and `rules`, `HallRow` has `replay`, `boards` has `games`, and `run` has `rules`.
- [NEW] `RULES` in `server/src/hall/shared/rules.ts` is the list of what can be changed about a game. A new game adds a line there and reads it with `ruleOf` or `atPace`. The client has the same file.
- [NEW] A new game needs its two scores in `HALL_SCORES` and its titles in `server/src/hall/achievements.ts`, and the texts in every language.
- [NEW] Replays of the best runs use the lines of session replay, so a game that session replay can show has them without more work.
