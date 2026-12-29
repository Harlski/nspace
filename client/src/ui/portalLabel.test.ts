import { beforeEach, describe, expect, it } from "vitest";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { portalLabel } from "./portalLabel.js";

const rooms = [
  { id: "hub", displayName: "Commons" },
  { id: "abc123", displayName: "Treehouse" },
  { id: "long01", displayName: "The Extremely Long And Winding Garden Of Forking Paths" },
  { id: "emoji1", displayName: "🌲".repeat(40) },
  { id: "blank1", displayName: "  " },
];
const at = (targetRoomId: string, savedName?: string) =>
  portalLabel({ hereRoomId: "chamber", targetRoomId, rooms, savedName });

beforeEach(() => setSharedTranslator(createTranslator("en")));

describe("text of the button on a door or teleporter", () => {
  it("says where it leads", () => {
    expect(at("hub")).toBe("Enter Commons");
    expect(at("abc123", "Its old name")).toBe("Enter Treehouse");
  });

  it("knows the built-in rooms that are not in the room list", () => {
    expect(at("directory")).toBe("Enter Public Rooms");
    expect(at("cosmetic-gallery")).toBe("Enter The Shaper");
    expect(at("dev-wilds", "The Wilds")).toBe("Enter The Wilds");
  });

  it("does not tell the name or the code of a room that is not in this player's list", () => {
    expect(at("secret", "Secret garden")).toBe("Enter");
    expect(at("secret")).toBe("Enter");
    expect(at("blank1")).toBe("Enter");
    expect(at("dev-wilds")).toBe("Enter");
  });

  it("stays short within one room and with long names", () => {
    expect(at("chamber")).toBe("Enter");
    expect(at("long01")).toBe("Enter The Extremely Long And Wind…");
    expect(at("emoji1")).toBe(`Enter ${"🌲".repeat(27)}…`);
  });
});
