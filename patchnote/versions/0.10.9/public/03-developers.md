# Public patch notes — developers (`0.10.9`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Client (Wilds): `WildsHud.showCleared` appends `thanksBlock()` (`.wilds-thanks`, `.wilds-tg`): a thank-you and a Telegram link (`TELEGRAM_URL` from `socialLinks.ts`, new tab).
- i18n: `wilds.summit.thanksTitle`, `wilds.summit.thanksBody`, `wilds.summit.telegram` in all six locales.
