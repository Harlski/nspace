# Public patch notes — developers (`0.11.14`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- New payment intents use 128 random bits encoded as base64url. The 32-byte memo fits in 64 hex characters. Verification and monitoring recognize either wallet representation.
