import assert from "node:assert/strict";
import test from "node:test";
import { BEAT_THE_CREATOR_WALLET } from "../src/achievementDefinitions.js";
import { canonicalUsername, usernameAssignmentError } from "../src/usernamePolicy.js";

test("usernameAssignmentError allows ordinary names", () => {
  assert.equal(usernameAssignmentError("Player1"), null);
  assert.equal(usernameAssignmentError("classic"), null);
  assert.equal(usernameAssignmentError("assassin"), null);
});

test("usernameAssignmentError rejects reserved staff names", () => {
  assert.equal(usernameAssignmentError("admin"), "username_restricted");
  assert.equal(usernameAssignmentError("Nimiq"), "username_restricted");
  assert.equal(usernameAssignmentError("MOD"), "username_restricted");
});

test("usernameAssignmentError rejects profanity", () => {
  assert.equal(usernameAssignmentError("shit"), "username_profanity");
});

test("usernameAssignmentError rejects invalid format", () => {
  assert.equal(usernameAssignmentError(""), "invalid_username");
  assert.equal(usernameAssignmentError("bad name"), "invalid_username");
  assert.equal(usernameAssignmentError("waytoolongname"), "invalid_username");
});

test("only the Creator's wallet gets The Creator, the one name with a space", () => {
  for (const spelling of ["The Creator", "TheCreator", "the creator", "THECREATOR"]) {
    assert.equal(usernameAssignmentError(spelling), "username_restricted");
    assert.equal(usernameAssignmentError(spelling, "NQ07 SOMEONE ELSE"), "username_restricted");
    assert.equal(usernameAssignmentError(spelling, BEAT_THE_CREATOR_WALLET), null);
    assert.equal(canonicalUsername(` ${spelling} `), "The Creator");
  }
  assert.equal(usernameAssignmentError("My Name", BEAT_THE_CREATOR_WALLET), "invalid_username");
  assert.equal(canonicalUsername("Player1"), "Player1");
});
