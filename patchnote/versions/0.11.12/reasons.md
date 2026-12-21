# Reasons — 0.11.12 (patch-notes version)

**Patch-notes version:** `0.11.12` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Reduce game-thread work during world saves, payout analytics and Pixel renders, and capture recurring CPU stalls.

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

- Appending one ID avoids serializing the entire analytics history for every payout callback. Load legacy arrays and both journals on startup. Payout signing and delivery are unchanged.
- Render the Pixel PNG on a worker. Cache the version captured before dispatch so changes during a render remain visible to the next refresh.
- Capture a bounded sample of recurring delays with the in-process Node inspector. Retain only aggregate counts and server function, file and line labels.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- If rolling back to a version that only reads JSON, merge journal IDs into their respective snapshot arrays offline before starting the older server to avoid duplicate analytics events.
- A profile describes a repeat spike only. A single isolated stall can produce a timing entry without a stack.
