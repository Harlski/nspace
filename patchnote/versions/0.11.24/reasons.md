# Reasons — 0.11.24 (patch-notes version)

**Patch-notes version:** `0.11.24` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Voxel text can be placed and moved exactly on phones.

---

## By area

### Repo / docs

- `docs/build_menu.md` describes the sliders and the phone move bar.

### Client

- **Voxel text on phones** (`client/src/voxelText/`): a selected text shows a slim move bar with X / Y / Z sliders instead of the full panel, the build bar and the floating toolbar, which covered the room. Sliders move relative to the current spot and follow the camera's turn. The same sliders replace the height slider in the desktop **Place** tab.
- One finger dragged anywhere moves the selected text, taps pick text within 14 px, and a **Place** button puts new text on the nearest free spot in view.
- `gizmo.ts` draws the axes in the sliders' colors.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
