import { expect, it } from "vitest";
import { chatFold } from "./chatFold.js";

function chat(closed = false, typing = false) {
  const c = { closed, typing, fold: null as unknown as ReturnType<typeof chatFold> };
  c.fold = chatFold({ isClosed: () => c.closed, isTyping: () => c.typing, set: (to) => (c.closed = to) });
  /** As in the interface: what the player presses is told to the fold. */
  const press = (to: boolean): void => {
    c.closed = to;
    c.fold.byPlayer();
  };
  return Object.assign(c, { press });
}

it("closes the chat for a game and opens it again after it", () => {
  const c = chat();
  c.fold.start();
  expect([c.closed, c.fold.isFolded()]).toEqual([true, true]);
  c.fold.end();
  expect([c.closed, c.fold.isFolded()]).toEqual([false, false]);
});

it("leaves a chat alone that the player had closed", () => {
  const c = chat(true);
  c.fold.start();
  c.fold.end();
  expect(c.closed).toBe(true);
});

it("keeps what the player does during the game", () => {
  const c = chat();
  c.fold.start();
  c.press(false);
  c.fold.stoppedTyping();
  expect(c.closed).toBe(false);
  c.press(true);
  c.fold.end();
  expect(c.closed).toBe(true);
});

it("waits until the player has stopped typing", () => {
  const c = chat(false, true);
  c.fold.start();
  expect(c.closed).toBe(false);
  c.typing = false;
  c.fold.stoppedTyping();
  expect(c.closed).toBe(true);
  c.fold.end();
  expect(c.closed).toBe(false);
});

it("does not close it after a game that ended while the player was typing", () => {
  const c = chat(false, true);
  c.fold.start();
  c.fold.end();
  c.fold.stoppedTyping();
  expect(c.closed).toBe(false);
});
