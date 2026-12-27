import allIcons from "nimiq-icons/icons.json";
import { describe, expect, it } from "vitest";
import { pickNimiqIcons } from "../../vite.nimiqIcons.js";
import { NIMIQ_ICON_IDS } from "./nimiqIconIds.js";

describe("nimiq-icons in the build", () => {
  it("keeps the used icons as they are", () => {
    const { icons } = JSON.parse(pickNimiqIcons(JSON.stringify(allIcons)));
    expect(Object.keys(icons)).toEqual([...NIMIQ_ICON_IDS]);
    for (const id of NIMIQ_ICON_IDS) expect(icons[id]).toEqual(allIcons.icons[id]);
  });

  it("fails on an icon that is not in the set", () => {
    expect(() => pickNimiqIcons('{"prefix":"nimiq","icons":{}}')).toThrow(/no check/);
  });
});
