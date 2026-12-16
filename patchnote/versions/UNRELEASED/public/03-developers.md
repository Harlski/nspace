# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- Cosmetics are now **Looks**: data in `client/src/cosmetics/shaperPrefabs.ts` (aura/trail) and `cosmeticLooks.ts` (nameplate, bubble, usable), drawn from procedural glyphs (`procGlyphs.ts`). Add a design by adding a Look plus a row in `server/src/shaperCatalog.ts`; `shaperParity.test.ts` checks both sides. Review designs at `/shaperLab.html?view=auras|trails|usables|labels` on the dev server.
- `PointsMaterial.size` under an orthographic camera is in pixels; use `makePointsWorldSized` for world-unit particles.
- The Shaper room layout (the Atelier) lives in `server/src/shaperAtelier.ts`; the welcome payload's `cosmeticGallery.atelier` drives the client furniture, Hexley and the Vendor Menu (`client/src/cosmetics/shaperVendorPanel.ts`).
