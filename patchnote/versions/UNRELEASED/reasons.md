# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Avoid repeated synchronous full-world saves during gameplay.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- The production report showed 90 full saves averaging 498 ms in about 315 seconds. Mining, Wilds, building and other changes now identify the affected rooms.
- Batch geometry and spawn changes separately, serialize and write on one worker, and preserve the existing split JSON format. Keep full writes for migration, explicit snapshots and shutdown.
- Record up to 300 recent save attempts in the event loop export. Compare snapshotMs with event loop peaks. elapsedMs includes worker time, while waitMs covers batching and queueing. Reason counts describe requests combined in each attempt, including retries. Room and player IDs are excluded.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
