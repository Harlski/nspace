# Public patch notes — developers (`0.10.6`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_
- Client (Wilds): `WildsHud.coverForLoad(zoneIndex, style)` on every Wilds room `welcome` and `WildsHud.reveal(at)` once `wildsWelcome` content has painted (two frames; 5 s fallback). Styles `title` (default), `ready`, `mist`, `iris`, chosen with `?wildsEntry=` (remembered in localStorage `nspace_wilds_entry`). The cover spans the play area below the top bar (`--wilds-top`) and overhangs the frame by 3 px. Replaces `showIntro`.
- Client: the room loading overlay starts at the bottom of `.hud-top-strip` when it is laid out (ResizeObserver keeps it in step), so the toolbar and marquee stay visible during room changes; full screen otherwise.
- Client: `syncTopBarPlayerIdentity` keeps the drawn identicon when the wallet is unchanged instead of clearing and regenerating it.
- Server: `wildsEntryOrigin` (per wallet, in memory) records the teleporter tile used to enter the Wilds; `welcomeDoorsForRoom` gives Wilds rooms a per-wallet door: zone 1 to that tile (`teleporterStillOnTile`, else the room's default spawn), zone N to zone N-1 at `WILDS_SPAWN`. `WILDS_CAMP_STONE` moved to (-16, 2).
