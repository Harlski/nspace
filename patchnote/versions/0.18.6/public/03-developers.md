# Public patch notes — developers (`0.18.6`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `inPost()` (`client/src/post/inPost.ts`) says whether the page is the one in a post. There the frame of the game has no shape of its own, nothing is added to the history, and nobody signs in.
- `onAway` and `seen` tell when nobody looks at the post any more, and when somebody does again.
- `PostPlaceId` in `server/src/hall/postLink.ts` is a game or `arcade`.
