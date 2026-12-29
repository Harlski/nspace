# Public patch notes — developers (`0.17.1`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **Community games can have a world of their own:** the whole window, people who come one by one from all rooms, in halls of a limited size. Kinds `bounce` (always open, `lobby.mode: "open"`, up to 24) and `dark` (a room begins every minute, `lobby.mode: "rooms"`, up to 4). Existing games need no change. Start at `/docs/worlds` and `/docs/open-places`.
- **`space.js`:** `news`, `view` and `resize` in `space.start`, `stage()`, `tones()`, `calm`, `touch`, `space.inset`, `space.volume`, `space.inView`, `space.faces`, `space.time` and `space.replay`.
- **Ways to play:** a kind can have `modes`, each with people and marks of its own. The page shows them while `choose` is true and calls `place.mode`.
- **A new kind** is a `RoundKind` (for two, in a panel) or a `PlaceKind` (a world), in `server/src/communityGames/kinds/types.ts`.
- **Banners:** every game with a world of its own needs `banner.webp` (16 pictures in one file) and `"banner": { "fps": 6 }` in `addon.json`. `npm run addon:check` says what is missing.
- **WebSocket:** new `addonPlace`, `addonNews`, `addonAway`, `addonHop` and `addonLeap`. `addonCall` takes `place.enter`, `place.room`, `place.mode` and `banner.enter`. Entries of `addonList` can have `most`. `placeBillboard` takes `kind: "game"` with a `gameId`, `updateBillboard` a `gameId` (admins).
- **Replay:** the server writes `addonHall` and `addonHallNews` into the Room Recording, and Session Replay plays them in the page of the game. What a page has to do for that is in `/docs/worlds`.
- **Lab:** `/gamesLab.html?game=<id>` takes `players`, `bots`, `wait` and `mode` for these games.
- About 4,700 lines of code and styles that nothing used are out: the old build tabs behind the hotbar, unused functions, exports and files, and style rules without an element.
- **Room changes keep their shaders,** and the room under a game with a world of its own stays built (`Game.leaveAside`). A new message that draws something in the room belongs in `IN_ROOM_PICTURE` in `client/src/main.ts`; see "The way there and back" in `docs/process.md`.
- New WebSocket messages `hall` in both directions, and `hall` in `connectedFeatures`. See `docs/experience-hall.md`, also for how to add a game.
- **Games of the hall behind a banner:** `gameId: "hall:<id>"`, entered with `banner.enter`. A run then begins in the phase `choose` and has a `door`; the operation `choose` of `hall` leads back there from the results. `connectedFeatures` has `hallGames`. Icon and picture of the banner are in `client/src/communityGames/hallBanners.ts`.
- Room Recordings hold runs in the hall as `hallRun`. The replay draws them with the game's own `HallGameUi` (`client/src/replay/rooms/hall.ts`), so a new game is in it from the start.
- `welcome.dayNight` can have `look: "violet"`, for a room with a sky of its own.
- Experiences have the part kinds `drop` and `random`. Run states have `drops`, and their `course` only holds the parts that are there in that run.
