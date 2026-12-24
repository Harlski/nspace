# Public patch notes — developers (`0.13.2`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **`GET /api/login-scene`** (public, no session): the Hub's layout, day/night state and holiday state for the login screen. Fields are an allow-list (`server/src/loginScene.ts`): no owners, sign texts or names of private rooms. Shared for 10 seconds in memory, sent gzipped.
- **Login scene and curtain** (`client/src/ui/loginScene.ts`, `enterCurtain.ts`): a second `Game` draws the Hub until the real one takes over at the same framing. If it cannot load, the plain backdrop stays. On slow devices it becomes a still picture.
- **One game window per account.** The client sends `win` (an id per game start) and `auto=1` on automatic reconnects. A newer connection closes the older one with `4010` (`opened_elsewhere`); an automatic reconnect is itself refused with `4010` while another window plays. A client without `win` gets `4001`, so it reloads. Stream windows are counted separately.
