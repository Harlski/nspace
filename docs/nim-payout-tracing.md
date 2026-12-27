# Nimiq payout: reliability and tracing

How on-chain payout sends behave in the **Payout Service** sidecar, what they log, and how to investigate duplicates or stuck payouts. The game server no longer runs the Nimiq light client for payouts ([ADR-0002](adr/0002-payouts-in-dedicated-sidecar-service.md), [payout-cutover-runbook.md](payout-cutover-runbook.md)).

For historical mutex/balance-cache incident notes, see **`docs/toremove/LEARNEDLESSONS.md`** locally (gitignored).

> **Note:** `NIM_PAYOUT_TX_TRACE` (a `[nim-payout-tx]` step-by-step timeline) belonged to the pre-cutover game-server payout module and is **not implemented** in the current sidecar. Setting it does nothing. The log lines and files below are the current source of truth.

## The broadcast-safety invariant

The single rule that keeps payouts correct:

> **Once a transaction may have reached the network, no other transaction is sent for its jobs unless the first is proven dead.**

`ChainClient.sendPayout` (`payout-service/src/chain/nimiqClient.ts`) enforces this at the seam:

- After signing and **before the broadcast** it hands the hash and the signed transaction to the queue (`onSigned`). The queue writes them to `nim-payout-pending.json` for every job the transaction pays and syncs the file and its directory to disk. If that fails, nothing is broadcast and the jobs are retried.
- A rejection **before** that point means nothing was broadcast. Callers may safely retry.
- A rejection **after** it says nothing about whether the transaction was sent (`sendTransaction` throws on network errors). The queue parks the jobs as `awaiting_confirmation`; it does not retry with a new transaction.
- If it **resolves**, the transaction **was** broadcast. The returned `state` says how far confirmation got:
  - `confirmed` / `included` - settled; recorded immediately.
  - `pending` - broadcast but not confirmed within `NIM_TX_CONFIRM_TIMEOUT_MS`; the job is parked as `awaiting_confirmation` and never re-sent.
  - `expired` / `invalidated` - only for a client that can prove the transaction is dead (moved no funds and cannot be included any more). The jobs are re-queued. The `@nimiq/core` client cannot prove this: "Transaction not found" only means that no asked peer delivered a proof, so our client never returns these states.

A transient `getTransaction` "Transaction not found" during confirmation polling is **swallowed** and polling continues to the deadline. Previously this aborted the send and the caller re-broadcast the same jobs - the root cause of the double-payout incident.

## Confirmation reconciliation

A periodic pass (`reconcileUnconfirmedSends`, every `NIM_PAYOUT_RECONCILE_INTERVAL_MS`, default 60s) resolves `awaiting_confirmation` jobs by asking the chain once per txHash:

| Chain state | Action |
|-------------|--------|
| `confirmed` / `included` | Finalize: record sent-history + analytics, adjust balance cache, drop from queue. |
| `expired` / `invalidated` | Re-queue the jobs (safe - no funds moved). |
| `unknown`, and the send was interrupted or reported an error | Broadcast the **same** signed transaction again on every pass, while at least 600 blocks (~10 min) of its 7,200-block (~2 h) validity window are left. The network includes a transaction only once, so this cannot pay twice, and a payout that never got out is still paid. |
| still `pending` / `unknown`, older than `NIM_PAYOUT_UNCONFIRMED_REVIEW_MS` (default 3h) | Escalate to **`nim-payout-needs-review.jsonl`** and remove from the queue. **Never auto re-queued**, so a transaction the node has merely pruned from its lookup index can never be double-paid. |

`awaiting_confirmation` jobs are persisted in `nim-payout-pending.json` and preserved across restarts.

### Restarts, upgrades and rollbacks

- **Queue file:** a job being sent is stored as `pending` until its transaction is recorded, then as `awaiting_confirmation` with `txHash` and `signedTx`. `processing` is no longer written. Every write is synced to disk before it replaces the old file, so a power loss leaves the old or the new content. A claim is accepted only after its payout is stored; if that fails the game server delivers it again.
- **Start:** a stored job that already has a line in `nim-payout-sent.jsonl` was settled and is dropped from the queue. Other jobs with a hash wait for the reconciliation pass.
- **First start after an upgrade:** earlier versions stored `processing` without a hash. Such a job may or may not have been paid, so it goes to `nim-payout-needs-review.jsonl` with the reason `interrupted send, transaction unknown` and is not sent again.
- **Rollback:** an earlier version leaves recorded jobs as `awaiting_confirmation` and does not pay them again. It cannot broadcast them again either, so one that never got out ends in manual review. It can write a second history line for a job that was settled just before the stop. Sends that the earlier version starts itself follow its own rules.

### Handling a needs-review entry

1. With a `txHash`: look it up in a block explorer more than two hours after `sentAt`. If it is there, the jobs are paid. If it is not there, they were not paid.
2. Without a `txHash`: look for an outgoing payout-wallet transaction to the recipient with that amount around the last stop of the service. A bulk payout is one transaction with the sum of all its jobs. `reconcileOnchain.js` (below) lists transactions that were never recorded.
3. Only if there is none, pay by hand. The service does not accept the same claim id again.

## Unreadable data files

The payout service does not start if `nim-payout-pending.json` or the accepted claim ids exist but cannot be read completely (cut off, not valid JSON, one bad entry, no permission, I/O error). It does not change the file. With part of the queue missing, payouts would be lost; with part of the claim ids missing, a claim could be paid twice.

**What you see:** the `payout` container keeps restarting (Docker waits longer each time, up to a minute), **Admin → System** shows Payout in red, and the log says:

```
[payout-service] Refusing to start: /data/nim-payout-pending.json exists but cannot be read completely (<reason>). …
```

**What happens to the game meanwhile:**

- New rewards wait in the game server's outbox (`data/payout-outbox/outbox.jsonl`). There is no time or number limit. They are delivered when the payout service is back.
- A running game server keeps using the last known wallet balance, so mining goes on. **A game server that starts while the payout service is down has no balance. Mining then finds nothing until the payout service is back.** Do not restart the game server before the file is repaired.
- Pending payouts and earnings are not available, and "Payout in full" fails.

**Recovery of `nim-payout-pending.json`:**

1. Stop the service: `docker compose stop payout`. Copy the whole `data/payout-service/` directory to a safe place.
2. Read the reason in the log. For a permission or I/O error, fix the permission or the disk; the file itself may be fine.
3. If the content is damaged, repair a copy: a JSON array with one object per payout. For a file that is cut off, remove the incomplete last entry and close the array with `]`. A bad entry is named by its position, counted from 0. Keep `txHash` and `signedTx` as they are. Do not change `awaiting_confirmation` to `pending`: that can pay twice.
4. Look for payouts that are no longer in the file. Every payout has a claim id in `accepted-claim-ids.jsonl`. Those that are neither in the queue file nor in `nim-payout-sent.jsonl`, `nim-payout-dead-letter.jsonl` or `nim-payout-needs-review.jsonl` were lost from the queue. The amount and recipient are in the game server's event log (`claimId`, `amountLuna`). Check the chain as described under "Handling a needs-review entry", then pay by hand.
5. Put the repaired file in place and start: `docker compose start payout`.

- **An older backup of the queue file** may only be used together with the *current* `nim-payout-sent.jsonl`. At the start the service drops every job that has a line there. Remove entries that are in `nim-payout-needs-review.jsonl` or `nim-payout-dead-letter.jsonl` by hand. Also check on the chain any payout that was being sent when the file was damaged. Never restore the whole directory from an older backup: payouts made since then would be paid again.
- **If nothing can be recovered**, write `[]` into the file to start with an empty queue, and do step 4 for all missing claims.
- **Do not go back to an earlier version while a file is damaged.** Versions before this check start with an empty queue and overwrite the file.

**Accepted claim ids:** `accepted-claim-ids.jsonl` has one id per line. A last line that was cut off by a crash is normal and does not stop the start. For the old format `accepted-claim-ids.json`, repair the JSON array of strings. Do not delete these files: they keep a claim from being paid a second time.

**A missing file** does not stop the start, because a new installation has none. If the other files show that the service has run before, the log says `… is MISSING although this service has run here before`. Then stop the service, look for the file and put it back, or check the missing claims as in step 4.

A leftover `nim-payout-pending.json.<pid>.tmp` is an unfinished write. The service ignores it; it can help with step 3.

## Log lines to grep (payout-service stdout)

| Line | Meaning |
|------|---------|
| `[payout-service] Sent <hash> state=<state> claim=<10>…` | Worker send settled immediately (`confirmed`/`included`). |
| `[payout-service] Broadcast (unconfirmed) <hash> claim=…` | Worker send broadcast but not yet confirmed; parked. |
| `[payout-service] Bulk broadcast (unconfirmed) <hash> <recip>…` | Manual/auto bulk broadcast, unconfirmed; parked. |
| `[payout-service] Confirmed unconfirmed payout <hash>… (<n> job(s))` | Reconciliation finalized a parked send. |
| `[payout-service] Re-queued <n> job(s) after tx <state> <hash>…` | Reconciliation re-queued a provably dead broadcast. |
| `[payout-service] Broadcast result unknown <hash>… (<n> job(s))` | The send reported an error after the transaction was recorded; parked. |
| `[payout-service] Broadcast again <hash>… (<n> job(s))` | Reconciliation repeated the same transaction. |
| `[payout-service] Broadcast again failed <hash>…: <msg>` | That did not work, or the validity window is ending; the job stays parked. |
| `[payout-service] Refusing to start: <file> exists but cannot be read completely (<reason>)…` | See "Unreadable data files". |
| `[payout-service] <file> is MISSING although this service has run here before…` | Same section. |
| `[payout-service] Interrupted send without a stored transaction moved to manual review claim=…` | Found at start in a queue file of an earlier version; see above. |
| `[payout-service] Escalated <n> job(s) to manual review - tx <hash>… still <state>` | Ambiguous unconfirmed send handed off for human review. |
| `[payout-service] Auto bulk payout (<ms> age) <recip>… {…}` | Auto bulk settled a recipient. |
| `[payout-service] Send failed (attempt <n>) claim=…: <msg>` | Failure before the broadcast (including a failed queue write); will retry. |

## Durable audit files (in `NIM_PAYOUT_DATA_DIR`, default `/data`)

| File | Contents |
|------|----------|
| `nim-payout-sent.jsonl` | One line per settled job (`manualBulk`/`bulkTotalLuna` for bulk). |
| `nim-payout-recipient-sent/<WALLET>.jsonl` | Same, per normalized recipient. |
| `nim-payout-manual-bulk.jsonl` | One line per bulk payout - best file for spotting a duplicate bulk. |
| `nim-payout-dead-letter.jsonl` | Jobs that exhausted retries. |
| `nim-payout-needs-review.jsonl` | Sends whose outcome could not be determined - **needs a human decision**. |
| `nim-payout-pending.json` | Live queue (`pending` / `awaiting_confirmation`). |

Each entry in the `.jsonl` files is one line. If a crash cuts off the last line, the next append ends it first, so only that line is lost. Lines in `nim-payout-sent.jsonl`, `nim-payout-dead-letter.jsonl` and `nim-payout-needs-review.jsonl` are synced to disk before the queue file is written without their jobs.

## Analytics backfill at game server start

At each start the game server pages through `GET /v1/sent-history` and writes a `nim_payout_sent` event for every send it has not recorded yet (`server/src/payoutAnalyticsBridge.ts`). It never announces anything.

- A page is 500 rows. The next page starts at the last time of a full page, so sends that share that time are not skipped. If they do not fit in one page, the page grows to 5,000 rows, the most the payout service returns; more sends at one exact time than that are left out with a log line.
- Recorded claim ids are in `payout-analytics/`. An event is written before its id, so after a sudden stop the newest events in the log are checked for ids that were not saved.
- Added events go to the event file of the day they are added, with the original time in `sentAt`. The overview and the daily report count them on the day of `sentAt`; Analytics 2.0 counts payouts by event file, so it shows them on the day of the start.

## Reconciling against the chain (finding phantom payouts)

To find transactions that were broadcast on-chain but never recorded (the fingerprint of a pre-fix double payout), use the read-only tool. It self-derives the treasury address from the signer key and diffs the treasury's outgoing transactions against `nim-payout-sent.jsonl`:

```bash
# inside the payout container
node dist/scripts/reconcileOnchain.js --since-days 4
# or reuse a pre-extracted hash list and emit JSON
node dist/scripts/reconcileOnchain.js --since-block 56700000 --logged-file /tmp/logged-tx.txt --json
```

It prints each phantom transaction (time, amount, block, recipient, hash), per-recipient overpayment totals, and a grand total. It never sends or mutates anything.

## Post-cutover stall verification (game server)

Payout WASM work runs in the sidecar - **not** on the game-server event loop.

| Log | Source | Meaning |
|-----|--------|---------|
| `[event-loop] stall <ms> ms ending at <ISO> (<gc summary>)` | `server/src/adminSystemMonitor.ts` | Node event loop blocked on **nspace**. Should **not** correlate with on-chain sends after cutover. |
| `[payout-service] Sent …` | `payout-service` container | On-chain send completed in the sidecar. |
| `[payout-outbox] Migrated delivered-claim-ids.json → .jsonl (N ids)` | game server startup | One-shot migration from full JSON array to append-only JSONL. |
| `[payout-service] Migrated accepted-claim-ids.json → .jsonl (N ids)` | payout startup | Same for the sidecar dedupe set. |

**Claim-id dedupe I/O:** `delivered-claim-ids.jsonl` (game outbox) and `accepted-claim-ids.jsonl` (payout service) append **one line per new claim**. Legacy `*.json` arrays are loaded once, rewritten to JSONL, and renamed to `*.json.pre-jsonl.bak`. Rewriting the full JSON array on every claim previously caused multi-MB sync writes and frequent `[event-loop] stall` lines under mining load.

```bash
EVENT_LOOP_STALL_LOG_MS=50    # log event-loop stalls >= 50 ms (0 disables); Admin → System lists them from 20 ms
```

After deploy, confirm migration logs once, then:

```bash
ls -lh data/payout-outbox/delivered-claim-ids.*
ls -lh data/payout-service/accepted-claim-ids.*
# new claims should only grow the .jsonl by ~tens of bytes each
docker compose logs nspace --since 5m 2>&1 | grep -c '\[event-loop\]'
```

## Related code

| Area | Location |
|------|----------|
| Chain send + confirmation + reconciliation helpers | `payout-service/src/chain/nimiqClient.ts` |
| Broadcast-safety contract | `payout-service/src/chain/types.ts` |
| Queue, confirmation reconciliation, bulk send, accepted-ids | `payout-service/src/queue.ts` |
| Game-server outbox + delivered-ids | `server/src/payoutOutbox.ts` |
| Offline reconciliation tool | `payout-service/src/scripts/reconcileOnchain.ts` |
| Claim balance gate (cached pull) | `server/src/rooms.ts`, `server/src/payoutBalancePull.ts` |
| Env examples | `payout-service/.env.example`, `server/.env.example` |
