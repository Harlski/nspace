/**
 * What is on screen for a guest in the Arcade: the button to sign in, their own picture with a very short menu, and
 * the emojis they can say. Everything else of the HUD is hidden (`visitor.css`), not removed, so the rest of the
 * game does not have to know. See `docs/guests.md`.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import { ACTION_WHEEL_EMOTES } from "../ui/emoteWheelEmotes.js";
import { appendTextWithFlags } from "../ui/flags.js";
import { layerOpened } from "../ui/window.js";
import "./visitor.css";

export type VisitorHud = {
  /** The emojis, or away with them. */
  toggleEmojis: (open?: boolean) => void;
  dispose: () => void;
};

export function mountVisitorHud(o: { hud: HTMLElement; say: (emoji: string) => void; signIn: () => void }): VisitorHud {
  o.hud.classList.add("hud--visitor");
  const button = (cls: string, press: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      press();
    });
    return b;
  };
  const signIn = button("visitor__signin", o.signIn);
  const open = button("visitor__emoji", () => toggle());
  open.textContent = "😊";
  open.setAttribute("aria-expanded", "false");
  const panel = document.createElement("div");
  panel.className = "visitor__emojis";
  panel.setAttribute("role", "group");
  panel.hidden = true;
  panel.append(...ACTION_WHEEL_EMOTES.map((emoji) => {
    const b = button("visitor__one", () => o.say(emoji));
    appendTextWithFlags(b, emoji);
    b.setAttribute("aria-label", emoji);
    return b;
  }));

  let closed: (() => void) | null = null;
  function toggle(want = panel.hidden): void {
    if (want === !panel.hidden) return;
    panel.hidden = !want;
    open.setAttribute("aria-expanded", String(want));
    if (want) {
      closed = layerOpened("visitor-emojis", () => toggle(false));
      window.addEventListener("pointerdown", elsewhere, true);
    } else {
      window.removeEventListener("pointerdown", elsewhere, true);
      closed?.();
      closed = null;
    }
  }
  /** It stays for a second and a third one. A press anywhere else is for the game. */
  const elsewhere = (e: PointerEvent): void => {
    if (e.target instanceof Node && !panel.contains(e.target) && !open.contains(e.target)) toggle(false);
  };

  const label = (): void => {
    signIn.textContent = t("guest.signIn");
    open.setAttribute("aria-label", t("guest.emojis"));
    open.title = t("guest.emojis");
    panel.setAttribute("aria-label", t("guest.emojis"));
  };
  label();
  const unlabel = getSharedTranslator().subscribe(label);
  o.hud.append(signIn, open, panel);
  return {
    toggleEmojis: toggle,
    dispose() {
      toggle(false);
      unlabel();
      for (const e of [signIn, open, panel]) e.remove();
      o.hud.classList.remove("hud--visitor");
    },
  };
}
