# Reasons — 0.11.26 (patch-notes version)

**Patch-notes version:** `0.11.26` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The tile below voxel text lights up while you place or move it, and on desktop the X / Y / Z sliders are up whenever a text is selected.

---

## By area

### Repo / docs

- `docs/build_menu.md` describes the lit tile.

### Client

- `client/src/voxelText/gizmo.ts` lights the tile below a selected or about-to-be-placed text, at the height of the block there (`Game.surfaceYBelow`), with a line down to it. It is red where text can't go and shows faintly through blocks in front.
- `client/src/voxelText/panel.ts` keeps the X / Y / Z sliders above the tabs for a selected text instead of inside the **Place** tab, where they were easy to miss. The axes in the room are thicker bars.
- The phone **Place** button prefers spots where taller neighbouring blocks don't swallow part of the text.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
