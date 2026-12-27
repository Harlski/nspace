import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-feedback-"));
const file = path.join(dir, "tickets.json");
process.env.FEEDBACK_STORE_FILE = file;
const store = await import("../src/feedbackTicketStore.js");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const A = "NQ0700000000000000000000000000000000";
const B = "NQ8011111111111111111111111111111111";
const ids = (wallet: string): string[] => store.listFeedbackTicketsForWallet(wallet).map((t) => t.id);

function create(wallet: string, now: number): string {
  const made = store.createFeedbackTicket({ wallet, kind: "bug", message: "Hello", now });
  assert.ok(made.ok);
  return made.ticket.id;
}

test("a player's ticket list follows every change and stays per player", () => {
  assert.deepEqual(ids(A), []);
  const a1 = create(A, 1);
  assert.deepEqual(ids(A), [a1]);
  assert.deepEqual(ids(B), []);
  const b1 = create(B, 2);
  const a2 = create(A, 3);
  assert.deepEqual(ids(A), [a2, a1]);
  assert.deepEqual(ids(B), [b1]);

  // An edit from outside, here an admin reply, then the player opening the ticket.
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as { tickets: Array<Record<string, any>> };
  const row = data.tickets.find((t) => t.id === a1)!;
  row.updatedAtMs = 10;
  row.messages.push({ id: "m", authorWallet: B, body: "Thanks", createdAtMs: 10, isAdmin: true });
  fs.writeFileSync(file, JSON.stringify(data));
  assert.deepEqual(ids(A), [a1, a2]);
  assert.equal(store.countUnreadFeedbackForWallet(A), 1);
  assert.ok(store.markFeedbackTicketRead(A, a1, 11));
  assert.equal(store.countUnreadFeedbackForWallet(A), 0);

  fs.rmSync(file);
  assert.deepEqual(ids(A), []);
});

test("a change that could not be written does not show up in the list", (t) => {
  const id = create(A, 1);
  t.mock.method(fs, "renameSync", () => {
    throw new Error("disk full");
  });
  assert.throws(() => store.markFeedbackTicketRead(A, id, 5));
  assert.equal(store.listFeedbackTicketsForWallet(A)[0]!.lastReadAtMs, undefined);
});
