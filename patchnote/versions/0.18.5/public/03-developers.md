# Public patch notes — developers (`0.18.5`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- The address of the page inside a post is `/play.html?<game>.<seed>-<points>`, with a dot in place of the `/`. X writes the part after the `?` anew, and `/` came back as `%2F`. `readPlayer` in `server/src/hall/postLink.ts` still reads the old form.
- `play.html` never leads to the front page while it is in a frame.
