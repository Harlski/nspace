import { afterEach, describe, expect, it } from "vitest";
import { ENGAGED_STALE_MS } from "./decide.js";
import { addReloadGuard, holdReload, holdReloadWhile, reloadSafety, watchDrafts } from "./safety.js";

const SAFE = { holds: [], engaged: false };

function type(el: HTMLElement, text: string): void {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.value = text;
  else el.textContent = text;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function add<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K] {
  return document.body.appendChild(document.createElement(tag));
}

afterEach(() => {
  document.body.innerHTML = "";
  expect(reloadSafety()).toEqual(SAFE);
});

describe("reloadSafety", () => {
  it("holds until every flow is over, also when one fails", async () => {
    const release = holdReload("payment");
    let fail = (_: Error): void => {};
    const signing = holdReloadWhile("signing", () => new Promise((_, no) => (fail = no)));
    expect(reloadSafety().holds).toEqual(["payment", "signing"]);
    release();
    release();
    expect(reloadSafety().holds).toEqual(["signing"]);
    fail(new Error("cancelled"));
    await expect(signing).rejects.toThrow("cancelled");
  });

  it("asks the guards, and holds when one breaks", () => {
    const remove = [addReloadGuard(() => "engaged"), addReloadGuard(() => "game")];
    expect(reloadSafety()).toEqual({ holds: ["game"], engaged: true });
    remove.push(
      addReloadGuard(() => {
        throw new Error("half built");
      })
    );
    expect(reloadSafety().holds).toContain("unknown");
    for (const r of remove) r();
  });

  it("notices unsent text in any field until it is sent or cleared", () => {
    watchDrafts();
    const fields = [add("input"), add("textarea"), add("div")];
    fields[2]!.contentEditable = "true";
    for (const el of fields) {
      type(el, "hello");
      expect(reloadSafety().holds, el.tagName).toEqual(["draft"]);
      type(el, " ");
      expect(reloadSafety(), el.tagName).toEqual(SAFE);
    }
    type(fields[1]!, "hello");
    fields[1]!.remove();
    expect(reloadSafety()).toEqual(SAFE);
  });

  it("forgets text in a form that was put away long ago", () => {
    watchDrafts();
    const form = add("div");
    const name = form.appendChild(document.createElement("input"));
    type(name, "My room");
    const later = Date.now() + ENGAGED_STALE_MS;
    expect(reloadSafety(later).holds).toEqual(["draft"]);
    form.hidden = true;
    expect(reloadSafety().holds).toEqual(["draft"]);
    expect(reloadSafety(later)).toEqual(SAFE);
  });

  it("ignores sliders, and text the page wrote itself", () => {
    watchDrafts();
    const slider = add("input");
    slider.type = "range";
    type(slider, "40");
    add("textarea").value = "restored";
    expect(reloadSafety()).toEqual(SAFE);
  });

  it("sees an open window, but not one that is closed or only says Disconnected", () => {
    const win = add("div");
    win.setAttribute("role", "dialog");
    expect(reloadSafety()).toEqual({ holds: [], engaged: true });
    win.hidden = true;
    expect(reloadSafety()).toEqual(SAFE);
    win.hidden = false;
    win.className = "hud-disconnect-modal__dialog";
    expect(reloadSafety()).toEqual(SAFE);
  });
});
