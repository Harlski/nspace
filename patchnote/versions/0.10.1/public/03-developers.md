# Public patch notes — developers (`0.10.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [DEV] Wilds WS: `wildsSelf.self.run.offerKind` (`zone` | `level`); enemy `wildsHit` gains an optional `proc` (`crit` | `cleave` | `storm` | `burn` | `echo` | `thorns`); new visual-only `wildsFx` (`bolt` | `arc` | `levelUp`); `wildsWelcome.zone` adds `bounds`, `safe`, and the waystone's `cost` / `unlocked`. Experience and level are never sent to the client.
- [DEV] Zones now carry their own `bounds` (open zones are 48 × 34) and a `safe` camp rectangle; `getRoomBounds` uses the zone's bounds.
