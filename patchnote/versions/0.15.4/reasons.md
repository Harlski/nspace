# Reasons — 0.15.4 (patch-notes version)

**Patch-notes version:** `0.15.4` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The replay, its admin pages and the panel of the community games can be used in full on a phone, upright and sideways. The chat makes room for a game there.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Replay viewer on phones** (`client/replay.html`, `client/src/replay/replay.css`, `smallScreen.ts`): at 390 × 664 the header took three rows and the controls four, so the picture was a strip about 90 px high. At 360 × 560 and on its side the buttons for the camera lay under the controls and could not be used. Now: one line on top, one row of controls, the timeline as two rows without words, the list closed until its tab is tapped, and the rest in a sheet. Buttons are at least 40 px and fields have 16 px text, or iOS zooms into them.
- **Touch** (`stage.ts`, `twoFingers.ts`, `timelineBar.ts`, `heatOverlay.ts`, `eventList.ts`): a zoom no longer turns the room a little, two fingers up or down tilt it (only the right mouse button could), the timeline zooms with two fingers, a tap reads a heatmap tile, and `:hover` no longer keeps a button looking pressed or a list from scrolling along.
- **Screen stays on** while a visit plays or a Clip is made (`keepAwake`), and a finished Clip can be shared where the browser can share files (`clip/clipPanel.ts`).
- **Community games** (`style.css`, `communityGames/panel.ts`): at 740 × 340 the panel began 88 px above the screen, so neither the names nor the button to leave could be reached. It now has two columns there and ends at the chat bar. In general it is never higher than the room it has.
- **The chat makes room for a game** (`ui/chatFold.ts`, `ui/hud.ts`, `communityGames/index.ts`): on a phone the panel stands on top of the chat, so a few lines pushed it over the two players and what is shown over their heads. The chat now closes when the panel opens and comes back with the end of the game. What the player does with it in between counts more, a word being typed is not interrupted, and nothing is saved. The button shows when somebody wrote.
- **Answering an invitation** (`style.css`): on a phone held sideways the card could lie under the chat, and the empty space beside the chat tabs took the taps meant for **Accept**. An invitation to this player is now above the chat, and only the tabs themselves take taps.
- **Build button on narrow phones** (`style.css`): the round one is hidden while the panel would cover half of it. The one under the map stays.

### Server

- **Admin pages on touch screens** (`adminUi.ts`): higher buttons, fields, tabs and switches for `pointer: coarse`, on all admin pages.
- **Replay lists on phones** (`adminReplayPage.ts`, `replay/pageTabs.ts`): the columns that are hidden on a phone (rooms, what they did, device, the other clues) are on a second line, **Look** stays in view, and what a clue means is written under its limit, because a finger cannot hover.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
