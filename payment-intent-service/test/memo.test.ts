import assert from "node:assert/strict";
import test from "node:test";
import type { PlainTransactionDetails } from "@nimiq/core";
import { memoFromTransactionDetails } from "../src/nim/memo.js";

test("memoFromTransactionDetails decodes utf-8 from raw hex", () => {
  const memo = "NSPACE:pi:test-intent-id";
  const hex = Buffer.from(memo, "utf8").toString("hex");
  const details = {
    data: { type: "raw" as const, raw: hex },
  } as PlainTransactionDetails;
  assert.equal(memoFromTransactionDetails(details), memo);
});

test("memoFromTransactionDetails returns null for missing raw", () => {
  const details = { data: { type: "raw" as const, raw: "" } } as PlainTransactionDetails;
  assert.equal(memoFromTransactionDetails(details), null);
});

test("Pay messages match the full intent whether the host decodes hex or sends it literally", () => {
  const memo = "NSPACE:pi:0123456789abcdefghij-_";
  const hex = (text: string) => Buffer.from(text).toString("hex");
  const read = (text: string) => memoFromTransactionDetails({
    data: { type: "raw", raw: hex(text) },
  } as PlainTransactionDetails);
  assert.equal(read(memo), memo);
  assert.equal(read(hex(memo)), memo);
  assert.equal(read(hex("x".repeat(32))), hex("x".repeat(32)));
  assert.notEqual(read(hex(memo.slice(0, -1) + "A")), memo);
});
