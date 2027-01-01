# Public patch notes — developers (`0.18.9`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `--post-under` in `client/play.html` is how much of the page X covers in its app. It is smaller on Android now and does not add the safe area there. `html.is-pulled` is for a post that was pulled down; `client/src/post/around.ts` sets it.
