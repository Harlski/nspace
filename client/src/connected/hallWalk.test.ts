import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RoomWalk } from "./hallWalk.js";

const me = { x: 0, y: 0, z: 0 };
let goal: { x: number; z: number } | null = null;
let went: string[] = [];
let may = true;
let walk: RoomWalk;
let now = 0;
const press = (type: "keydown" | "keyup", code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true, bubbles: true }));

beforeEach(() => {
  Object.assign(me, { x: 0, z: 0 });
  [goal, went, may, now] = [null, [], true, 1000];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  walk = new RoomWalk({
    getSelfPosition: () => me,
    getWalkGoal: () => goal,
    walkToTile: (x, z) => {
      // The floor ends there.
      if (Math.abs(x) > 4 || Math.abs(z) > 4) return false;
      goal = { x, z };
      went.push(`${x},${z}`);
      return true;
    },
  }, () => may);
});
afterEach(() => {
  walk.dispose();
  vi.restoreAllMocks();
});

test("a press is a tile, and two quick ones are two", () => {
  press("keydown", "KeyD");
  press("keyup", "KeyD");
  press("keydown", "KeyW");
  press("keyup", "KeyW");
  expect(went).toEqual(["1,0", "1,-1"]);
  now += 1000;
  walk.frame(now);
  expect(went, "it was let go").toHaveLength(2);
});

test("a held key goes on, one tile at a time, and the other one leads on at the edge", () => {
  Object.assign(me, { x: 3 });
  press("keydown", "ArrowDown");
  press("keydown", "ArrowRight");
  expect(went).toEqual(["3,1", "4,1"]);
  now += 200;
  walk.frame(now);
  expect(went, "not before they are nearly there").toHaveLength(2);
  Object.assign(me, { x: 3.5, z: 1 });
  walk.frame(now);
  expect(went.at(-1)).toBe("4,2");
});

test("far from where a click leads, a key turns off from where they are", () => {
  press("keydown", "KeyD");
  press("keyup", "KeyD");
  goal = { x: 4, z: 4 };
  Object.assign(me, { x: 3, z: 2 });
  press("keydown", "KeyA");
  expect(went.at(-1)).toBe("2,2");
});

test("held in place, or in the chat, the keys are not for walking", () => {
  may = false;
  expect(press("keydown", "KeyD"), "the key goes on to the room").toBe(true);
  may = true;
  const chat = document.body.appendChild(document.createElement("input"));
  chat.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyD", bubbles: true, cancelable: true }));
  expect(went).toEqual([]);
  chat.remove();
  expect(press("keydown", "KeyD")).toBe(false);
});
