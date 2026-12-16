# Public patch notes — developers (`0.10.7`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_
- Client: `Game.tryExpandFrustumForRoomGround` pads the other axis after fitting the room ground so the ortho frustum keeps the viewport aspect (uniform scale); before, left/right and top/bottom grew independently.
