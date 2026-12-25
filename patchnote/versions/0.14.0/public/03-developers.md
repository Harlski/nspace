# Public patch notes — developers (`0.14.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `joinPlayer` lands beside the player (`server/src/followLanding.ts`). `joinRoomFailed` has a new reason, `same_room`: the player was already in your room, and the server moved you next to them.
- `/ws` negotiates permessage-deflate for messages of 64 KB and up.
- New `client/src/sound/` (Web Audio, no dependencies): music per room on one shared clock, and effects with rate limits. Client only, no wire changes. See `docs/sound.md`.
- The Player Menu and chat now sit in a Bottom Bar (`client/src/ui/hudBar.css`). A new Player Menu entry needs an icon in `client/src/ui/hudBarIcons.ts`. A new window must report to `client/src/ui/oneWindow.ts`, which keeps one open at a time.
