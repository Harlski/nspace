# Public patch notes — developers (`0.10.13`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [FIX] Client: `Game.roomNeedsFrustumFit` returns false for Wilds rooms (`isWildsRoomId`), so the 48 x 34 open zones no longer switch to the whole-room frustum fit (`tryExpandFrustumForRoomGround`) at their normal zoom.
