# Public patch notes — developers (`0.10.12`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Client: `ui/serverStatusDot.ts` (`mountServerStatusDot`) mounted under `.main-menu__card` in `mainMenu.ts`; healthy only when `/api/health` returns 2xx with `{ ok: true }` within 6 s. The pill is a link to `TELEGRAM_URL` (new tab).
- i18n: `serverStatus.checking`, `serverStatus.online`, `serverStatus.offline` in all six locales.
