import assert from "node:assert/strict";
import { test } from "node:test";
import { SIGNED_IN_REQUIRED_MESSAGE } from "../src/signedInRequired.js";

test("Sign-in Gate copy names the missing session, not a load failure", () => {
  assert.equal(
    SIGNED_IN_REQUIRED_MESSAGE,
    "You must be signed in to perform this action."
  );
  assert.equal(SIGNED_IN_REQUIRED_MESSAGE.includes("Could not load"), false);
});
