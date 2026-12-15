# Public patch notes — developers (`0.10.2`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Wilds WS: new client messages `wildsTravel { zone }`, `wildsRankedStart`, `wildsBoard`, and engage target `campstone`; new server messages `wildsRanked`, `wildsCampStone` (zone states plus the viewer's ranked score today and yesterday), `wildsBoard`. `wildsCleared` adds `first`; `wildsSelf.self` adds `cleared`, `ranked`, `travel`; `wildsWelcome.zone` adds `campStone`.
- `WildsWorld.endRun(address, why, now)` now records a ranked run in progress; `clearSummit` replaces the summit's run reset. Ranked board lives in `server/src/wilds/ranked.ts`.
