# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Payment monitoring for hypercare: every Payment Intent is followed from start to finish with Telegram alerts, and a peer-to-peer light client independently checks the receiving wallets as a backup to the main confirmation path.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- [NEW] `server/src/paymentMonitor.ts`: follows every Payment Intent (all features) from create to completion. Observes every create / get / check / verify response via a new `setPaymentIntentObserver` hook in `paymentIntentClient.ts`; stores state in `payment_monitor_intents` / `payment_monitor_txs` (campaign SQLite). Sweep (30 s): still pending 5 min after expiry → re-asks the service, then alerts; confirmed but not delivered after 2 min → retries delivery, then alerts; backup saw the payment but main hasn't confirmed after 3 min → nudges `check`, then alerts; main confirmed but backup can't find a matching tx (recipient, amount, memo) after 10 min → alerts (possible false confirmation). Health (60 s): payment-intent `/health`, main RPC node reachable and not >120 blocks behind the network, backup light client in consensus; alert after 2 consecutive failures, recovery message when it clears. Every alert is sent at most once per intent and reason.
- [NEW] `server/src/paymentMonitorChain.ts`: backup = `@nimiq/core` light client in the game server (own worker thread), live transaction listener on watched wallets plus a history catch-up scan every 2 min. Flags: payment for an expired/failed checkout, underpaid, unknown intent memo, payment without its memo that matches an open checkout's amount. History from before the monitor started is a silent baseline.
- [NEW] `server/src/paymentAlerts.ts`: Telegram queue for payment messages (1 msg/s, 3 retries, everything also logged). Levels: `all` (hypercare: started / complete / expired-unpaid for every intent + issues) or `issues`.
- [CHANGE] `cosmeticFulfill.ts`: labels intents with the item name and reports delivered / not delivered (wrong payer, wrong amount, item gone, grant error) to the monitor; the monitor can call `confirmRecordedCosmeticUnlock` to retry delivery.
- [NEW] `GET /api/admin/payments/monitor` (status, active issues, last 25 intents), `POST /api/admin/payments/monitor/test-alert` (system admin).
- Tests: `server/test/paymentMonitor.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- `docker-compose.yml`: the `nspace` service now gets `NIM_NETWORK` (same default as payment-intent / payout) for the backup light client.
- The game server now runs a Nimiq light client (~100–150 MB extra memory) and calls the payment RPC node once a minute.
