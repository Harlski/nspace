/** Equip shows at the press; the server's answer decides. */
import { beforeEach, expect, it, vi } from "vitest";
import type { ShopEntry, WardrobeLoadout, WardrobeResponse } from "./api.js";
import { mountWardrobePanel } from "./wardrobePanel.js";

vi.mock("../auth/session.js", () => ({ loadCachedSession: () => ({ token: "t" }) }));

/** The server: what it has equipped, and the answers that are still on their way. */
let equipped: WardrobeLoadout;
let answers: ((ok: boolean) => void)[];
vi.mock("./api.js", async (original) => ({
  ...(await original<object>()),
  fetchWardrobe: async () => wardrobe(),
  updateLoadoutSlot: (_slot: string, sku: string | null) =>
    new Promise((resolve, reject) => {
      answers.push((ok) => {
        if (!ok) return reject(new Error("not_owned"));
        equipped = { ...equipped, nameplateSku: sku };
        resolve({ loadout: equipped });
      });
    }),
}));

const plate = (sku: string): ShopEntry => ({
  cosmeticSku: sku,
  presetId: "nameplate-frame-neon",
  slot: "nameplate",
  displayName: sku,
  description: "",
  collection: "Main",
  priceLuna: "500000",
  owned: true,
});
const wardrobe = (): WardrobeResponse => ({
  entitlements: ["gold", "blue"].map((cosmeticSku) => ({ cosmeticSku }) as never),
  loadout: { ...equipped },
  shop: [plate("gold"), plate("blue")],
  featured: [],
});

let host: HTMLElement;
const preview = vi.fn();
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const press = (sel: string): void => host.querySelector<HTMLButtonElement>(sel)!.click();
const equipBtn = ".wardrobe-panel__actions .gw__btn--primary";
const pick = (sku: string): void => press(`.wardrobe-shelf__tile[title="${sku}"]`);
/** What the shelf says: the equipped item. */
const shown = (): string | null | undefined =>
  host.querySelector(".wardrobe-shelf__tile.is-equipped")?.getAttribute("title");

beforeEach(async () => {
  equipped = { auraSku: null, nameplateSku: null, chatBubbleSku: null, trailSku: null };
  answers = [];
  preview.mockClear();
  host = document.createElement("div");
  await mountWardrobePanel(host, "NQ", { onPreviewSlot: preview }).refresh();
});

it("equips at the press and stays so when the server says yes", async () => {
  pick("gold");
  press(equipBtn);
  expect(shown()).toBe("gold");
  await settle();
  answers[0]!(true);
  await settle();
  expect(shown()).toBe("gold");
  expect(preview).toHaveBeenLastCalledWith("nameplate", undefined);
});

it("goes back when the server says no", async () => {
  pick("gold");
  press(equipBtn);
  await settle();
  answers[0]!(false);
  await settle();
  expect(shown()).toBe(undefined);
  const note = host.querySelector<HTMLElement>(".wardrobe-panel__note")!;
  expect([note.hidden, note.textContent]).toEqual([false, "Error: not_owned"]);
});

it("shows the last of quick choices", async () => {
  pick("gold");
  press(equipBtn);
  pick("blue");
  press(equipBtn);
  await settle();
  answers[0]!(true);
  await settle();
  expect(shown()).toBe("blue");
  answers[1]!(false);
  await settle();
  expect(shown()).toBe("gold");
});

it("offers to take off what is worn", () => {
  pick("gold");
  press(equipBtn);
  pick("gold");
  expect(host.querySelector(equipBtn)?.textContent).toBe("Unequip");
});

it("leaves the place alone when another panel is there by the time of the answer", async () => {
  pick("gold");
  press(equipBtn);
  await settle();
  const next = mountWardrobePanel(host, "NQ", {});
  await next.refresh();
  const mine = host.innerHTML;
  equipped = { ...equipped, nameplateSku: "blue" };
  answers[0]!(false);
  await settle();
  expect(host.innerHTML).toBe(mine);
});
