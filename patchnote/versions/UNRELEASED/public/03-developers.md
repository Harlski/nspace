# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- [NEW] `setPaymentIntentObserver` in `paymentIntentClient.ts`: one observer sees every intent response, create failure and failed call. Used by `paymentMonitor.ts`.
- [NEW] Features that deliver something after payment register with `registerPaymentFulfilment(featureKind, retry)` and report with `reportPaymentFulfilment(intentId, ok, reason)`; label intents with `notePaymentIntentLabel`.
