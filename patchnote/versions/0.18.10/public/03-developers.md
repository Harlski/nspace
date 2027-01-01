# Public patch notes — developers (`0.18.10`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- The app of X lifts everything that is `position: fixed` at the bottom of a page. What `client/src/post/around.ts` puts around a game is in a shadow root now, and `absolute` from the top.
