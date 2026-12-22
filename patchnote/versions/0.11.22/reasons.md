# Reasons — 0.11.22 (patch-notes version)

**Patch-notes version:** `0.11.22` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Voxel text becomes a build tool for players instead of an admin-overlay form, and the build hotbar no longer scrolls sideways.

---

## By area

### Repo / docs

- `docs/features-checklist.md`, `docs/build_menu.md`, `docs/build.md`, `docs/process.md` and the `CONTEXT.md` glossary describe Voxel Text as a build tool.

### Client

- **Text build tool** (`client/src/voxelText/`): tool `voxel-text` in Display. Free placement by click, drag, Shift+drag, touch and keyboard; optimistic edits with rollback and undo; panel with looks, colors, size, motion and facing; list of the room's texts.
- **One draw call per room** (`layer.ts`): instanced boxes (neighbouring voxels merged), per-text settings in a data texture, motion / rainbow / camera-facing in the shader. Texts off screen are skipped, and still text does not keep the frame loop awake.
- **Admin overlay**: voxel tab and its Alt shortcuts removed. The overlay button hides while the hotbar is open on narrow screens.
- **Build hotbar**: slots wrap instead of scrolling sideways; on narrow screens they get their own row. Prefabs show as a grid that scrolls down when long.

### Server

- **Rules** (`voxelTextActions.ts`, `voxelTextSpec.ts`): build rights, author / room owner / admin edits, mute, profanity, size, floor under the text, room and player caps, token bucket. `setVoxelText` is replaced by `placeVoxelText` / `updateVoxelText` / `removeVoxelText`.
- **Store v2** (`voxelTexts.ts`): author, dates, fill, motion, facing. Older files upgrade on load, keep their look, and are backed up to `voxel-texts.json.v1.bak`.
- **`isProfaneSignText`** (`profanityFilter.ts`): also catches spaced-out, split-line and look-alike spellings.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
