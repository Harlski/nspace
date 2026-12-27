# Public patch notes — developers (`0.15.2`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **WebSocket:** `welcome.playTrace?: true`; new client message `playTrace` (mouse, view, tab, windows, frame rate; every 5 s, only when asked).
- **HTTP, players:** `GET` / `PUT /api/player/choices` with `{ noAi, inVideos }`.
- **HTTP, system admins:** `/api/admin/replay/` gains `find`, `session/:id/around`, `session/:id/trace`, `recordings`, `recording`, `first-steps`, `automation`, `filters`, `moments`, `moment-ideas` and `ai/*`. See `docs/process.md`.
- **Room messages are recorded** when Room Recording is on. A new message type needs no replay code, but must not hold anything private. In a Moment older than 90 days, message types the server does not know are left out (`server/src/replay/scrub.ts`).
- **A thing of its own in a room** also belongs in `recordingAlso` (`server/src/rooms.ts`) and needs a part in `client/src/replay/rooms/` to be drawn. See `docs/process.md`.
- **Event Log:** new kinds `refused`, `achievement`, `cosmetic_unlocked`, `membership_paid`, `item_used`, `goal`, `match_goal`, `match_over`, `wilds_gain`, `wilds_kill`, `wilds_knockout`, `wilds_level`, `wilds_cleared` and `wilds_ranked`. They are read from the messages the game sends (`server/src/replay/deeds.ts`).
- **AI:** `server/src/ai/handoff.ts` is the only way play data leaves the server. Use `words()` for anything a player may have written and `own()` for labels from the code. `seal()` throws on the rest (ADR 0033).
- New package on the server: `@anthropic-ai/sdk`.
- `TERMS_PRIVACY_DOCS_VERSION` changes in client and server.
- **[NEW]** Games of the kind `board` can set `board.keep`: how many pieces each player keeps. The state has `leaving`, and `grid()` gives that square the class `leaving`. See `docs/addons/making-a-game.md`.
- **[NEW]** Space shows who won over the players' heads after every community game; a game does nothing for it. Games with `sealed.show: "rock-paper-scissors"` keep their own models.
- **[NEW]** Games of the kind `sealed` can set `hearts` and `energy`: rounds cost hearts, options cost or give energy. See `addons/duel/`.
- **[NEW]** A third kind of game, `move`: one piece each, and the square it leaves is gone. `grid()` draws it, too. See `addons/falling-floor/`.
