# Public patch notes — developers (`0.15.4`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Below 760 px in width or 480 px in height `client/src/replay/smallScreen.ts` moves the controls of the replay viewer into a `<dialog>` and back. `SMALL_SCREEN` in `dom.ts` and the media query in `replay.css` have to match.
- `client/src/replay/twoFingers.ts` tells zooming, turning and tilting apart: one of them for as long as both fingers stay down.
- Community games: on a phone held sideways the board gets the height of the panel, about 220 px, as `--max-height`. The panel is two columns there (`ON_ITS_SIDE` in `panel.ts`).
- `hud.makeRoomForGame(on)` closes the chat while the panel of a community game is open on a phone and opens it again after it (`client/src/ui/chatFold.ts`). It does not touch the choice the player saved.
