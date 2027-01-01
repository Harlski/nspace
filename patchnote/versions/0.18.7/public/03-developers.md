# Public patch notes — developers (`0.18.7`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `client/play.html` decides before the first paint whether the app of X lies over the page (`is-covered`), and then loads itself into a frame above the post. `client/src/post/around.ts` is what stands around that frame.
- `openSpace()` in `client/src/post/inPost.ts` leads from a post to all of Nimiq Space.
- The card of the front page is beside the room only from a width of 480 pixels on.
