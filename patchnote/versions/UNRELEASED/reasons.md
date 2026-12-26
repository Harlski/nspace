# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Open pages move to a new release** (`client/src/clientRefresh/`, `client/vite.buildId.ts`): a page that stayed open kept running the old client until the player reloaded it. It now compares its build id with `/version.json` on its own host and reloads once, when that is safe. `safety.ts` is the one place that says what must not be interrupted. The id comes from the content, because Docker builds have no git and a release that leaves the game page alone should not make anyone reload.
- `markGameReturnResume(address)` can name the account to come back as; `connectToRoom` no longer waits for a frame in a hidden tab, where none come.

### Server

- `GET /version.json`: the build id of the bundled client, `no-store`, and 404 instead of the page when it is missing.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- Both `vercel.json` files send `/version.json` with `Cache-Control: no-store`; `check-vercel-rewrites` checks it.
