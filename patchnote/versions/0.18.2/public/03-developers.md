# Public patch notes — developers (`0.18.2`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] `hall` messages: `run.beat { own, top }` (what there is to beat, alone and in the run of the day) and `run.results.climb { from, rows }` (up to three rows of the board, after a run that moved the player to one of the first ten places).
- [NEW] A result can have `moves` next to `points` (`HallRow`, `HallResultRow`, standings, `leader`). The points are rooms then, and fewer moves are ahead. Only the run of the day in Slide has it. Its view has `sliders[].moves`, and `of` is gone from it.
- [NEW] `pressAnyhow` (`client/src/connected/press.ts`): a button over a game that is steered with another finger.
- [NEW] A new game of the hall can throw its own things for a new best: `KINDS` in `client/src/connected/worlds/glory.ts`.
