import { expect, it } from "vitest";
import { onlineRowsPerPage } from "./onlinePlayersMenu.js";

it("fits rows to the space left, between 1 and 8", () => {
  expect(onlineRowsPerPage(1000)).toBe(8);
  expect(onlineRowsPerPage(205)).toBe(4);
  expect(onlineRowsPerPage(10)).toBe(1);
});
