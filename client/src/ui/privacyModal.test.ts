import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPrivacyModal, setPrivacyToken } from "./privacyModal.js";

type Call = { method: string; auth: string; body: unknown };
let calls: Call[];
let answer: () => Promise<Response>;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
  await new Promise((done) => setTimeout(done, 0));
};

beforeEach(() => {
  setSharedTranslator(createTranslator("en"));
  setPrivacyToken(() => "a-token");
  calls = [];
  answer = async () => json({ noAi: false, inVideos: false });
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ method: init.method!, auth: headers.authorization!, body: init.body ? JSON.parse(String(init.body)) : null });
    return answer();
  });
});
afterEach(() => {
  setPrivacyToken(null);
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function mount() {
  const modal = createPrivacyModal(document.body);
  const [ai, videos] = [...modal.root.querySelectorAll<HTMLInputElement>("input")] as [HTMLInputElement, HTMLInputElement];
  return { modal, ai, videos };
}

describe("Privacy window", () => {
  it("shows what the server has, and nothing to switch until it is known", async () => {
    const { modal, ai, videos } = mount();
    modal.open();
    expect([ai.disabled, videos.disabled]).toEqual([true, true]);
    await settle();
    expect(calls).toEqual([{ method: "GET", auth: "Bearer a-token", body: null }]);
    expect([ai.disabled, ai.checked, videos.checked]).toEqual([false, true, false]);
  });

  it("switching AI off is saved as an opt-out", async () => {
    const { modal, ai } = mount();
    modal.open();
    await settle();
    answer = async () => json({ noAi: true, inVideos: false });
    ai.click();
    await settle();
    expect(calls.at(-1)).toMatchObject({ method: "PUT", body: { noAi: true } });
    expect(ai.checked).toBe(false);
  });

  it("goes back to what the server has when saving fails", async () => {
    const { modal, ai } = mount();
    modal.open();
    await settle();
    answer = async () => json({}, 500);
    ai.click();
    await settle();
    expect(ai.checked).toBe(true);
    expect(modal.root.querySelector("[role=status]")!.textContent).toContain("did not work");
  });

  it("leaves the switches locked when the choices could not be read", async () => {
    answer = async () => Promise.reject(new Error("offline"));
    const { modal, ai } = mount();
    modal.open();
    await settle();
    expect(ai.disabled).toBe(true);
  });
});
