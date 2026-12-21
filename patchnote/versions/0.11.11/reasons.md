# Reasons — 0.11.11 (patch-notes version)

**Patch-notes version:** `0.11.11` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Reduce synchronous world writes and make event loop stalls easier to diagnose.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- Limit directory and disconnect persistence to affected files. Only full saves remove orphan files. Test batched requests and full-save precedence.
- Time synchronous joins, ticks, directory refreshes and saves. Capture GC entries from the observer callback and add a performance-only JSON download to the admin system page.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
