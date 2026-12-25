# Reasons — 0.14.0 (patch-notes version)

**Patch-notes version:** `0.14.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Bottom Bar** (`ui/hudBar.css`, `ui/hudBarIcons.ts`, `ui/playerMenu.ts`, `fitHudBar` in `ui/hud.ts`): the corner Player Menu and the chat row share one strip, in three densities (labels, icons, compact with a drawer). The hint strip under the top bar and `directoryRankingHint` are removed; status messages show as a pill that fades.
- **One window at a time** (`ui/oneWindow.ts`): menu windows no longer pile up, and every bar button closes its own window. A window that replaces another takes over its browser history entry (`overlayBackStack.ts`), so one press on back closes it. **Return to Hub** moved from the top right to the bar.
- `client/src/main.ts`: **Go** in the Online menu starts the room change on the press. It used to wait for the whole room to arrive before anything showed.
- **Telescope in Pixel** (`zoomLimits.ts`, `interestChunks.ts`, `Game.ts`): rooms with spatial tile sync had no Telescope size of their own and used the room's (frustum 497, doubled to 995 in portrait), while the server only sends tiles near the player. They now use twice the player zoom cap (45.84) in every layout. The hold no longer switches on the admin map overview, which also lifted the zoom cap for as long as it was held.
- For admins in Pixel the hold now widens from the current zoom; it did nothing in landscape, because it was compared with their much higher zoom limit.
- Mesh residency in spatial rooms covers the ground out to the screen corners, so wide screens no longer show the end of the floor.
- **Music and sound effects** (`client/src/sound/`): five loops over the same chords, cross-faded on one clock as the room changes, and twelve effects called from `main.ts` and `wilds/controller.ts`. Ball kicks are read from a ball getting faster, since the server sends no kick event. A placed block sounds when the server confirms it. `Game.setRoomGrowsInHandler` times the Room Warp sound.
- Player menu: new **Sound** row (with its own icon) and window.
- **Dot for an unseen update:** `updates/seen.ts` has `isUpdateNew` (ignores the splash opt-out) and `onUpdateSeen`; `forum/panel.ts` uses them for the button, menu row, Updates tab and rows. Before, turning the splash off left no sign of a new release.

### Server

- `setViewInterest`: the non-admin half-extent clamp goes from 27.46 to 38.92 tiles (`TELESCOPE_MAX_INTEREST_HALF_TILES`), which clients only ask for while Telescope is held.
- `server/src/followLanding.ts` (new), `followSpawn` in `rooms.ts`: following a player lands on the nearest free tile that connects to the room's arrival tile for this visitor, so nobody lands behind a locked gate or an Unlock Pad. The search stops at 10,000 tiles and counts bigger areas as open. The Wilds and the Pixel room keep their fixed arrival tiles.
- `onlineRoomAccess`: the Hub and the Commons can always be followed into. The Hub showed as Private because it is hidden from the room list.
- `server/src/index.ts`: permessage-deflate for messages of 64 KB and up. The Commons welcome was 4 MB of JSON; it is now about 260 KB on the wire (measured on a local copy). Small messages from the server stay uncompressed.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
