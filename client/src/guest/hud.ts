/**
 * What is on screen for a guest in the Arcade: the button to sign in, how many people are online, their own picture
 * with a very short menu, the sound, and the emojis they can say. Everything else of the HUD is hidden (`visitor.css`), not removed, so the rest of the
 * game does not have to know. See `docs/guests.md`.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import { ACTION_WHEEL_EMOTES } from "../ui/emoteWheelEmotes.js";
import { inPost } from "../post/inPost.js";
import { getSoundSettings, onSoundSettings, setSoundChannel } from "../sound/settings.js";
import { appendTextWithFlags } from "../ui/flags.js";
import { tryRequestFullscreen } from "../ui/pseudoFullscreen.js";
import { layerOpened } from "../ui/window.js";
import "./visitor.css";

/** A small number says that nobody is here, and so it is not said. Once it is there it does not come and go. */
const MANY = 3;
const FEW = 2;
const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>';
const SOUND_ON = `${SPEAKER}<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>`;
const CORNERS = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const WIDE = CORNERS("M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5");
const NARROW = CORNERS("M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5");
const SOUND_OFF = `${SPEAKER}<path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;

export type VisitorHud = {
  /** So many people are in the game now, with and without an account. */
  online: (count: number) => void;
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
  const people = document.createElement("div");
  people.className = "visitor__online";
  people.hidden = true;
  let count = 0;
  const sound = button("visitor__sound", () => {
    const on = !hears();
    for (const channel of ["music", "effects"] as const) setSoundChannel(channel, { on });
  });
  const hears = (): boolean => getSoundSettings().music.on || getSoundSettings().effects.on;
  /** Out of a post on X and over the whole screen. Not every browser lets a page in a page do that. */
  const screen = button("visitor__sound visitor__screen", () => void (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : tryRequestFullscreen()));
  screen.hidden = !inPost() || !document.fullscreenEnabled;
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
    people.textContent = t("guest.online", { n: count.toLocaleString() });
    const to = t(hears() ? "guest.soundOff" : "guest.soundOn");
    sound.innerHTML = hears() ? SOUND_ON : SOUND_OFF;
    sound.setAttribute("aria-label", to);
    sound.title = to;
    const wide = document.fullscreenElement !== null;
    screen.innerHTML = wide ? NARROW : WIDE;
    screen.title = t(wide ? "post.narrow" : "post.wide");
    screen.setAttribute("aria-label", screen.title);
    signIn.textContent = t(inPost() ? "guest.gateway" : "guest.signIn");
    open.setAttribute("aria-label", t("guest.emojis"));
    open.title = t("guest.emojis");
    panel.setAttribute("aria-label", t("guest.emojis"));
  };
  label();
  const unlabel = getSharedTranslator().subscribe(label);
  const unhear = onSoundSettings(label);
  document.addEventListener("fullscreenchange", label);
  o.hud.append(people, signIn, open, sound, screen, panel);
  return {
    online(n) {
      count = n;
      people.hidden = n < (people.hidden ? MANY : FEW);
      label();
    },
    toggleEmojis: toggle,
    dispose() {
      toggle(false);
      unlabel();
      unhear();
      document.removeEventListener("fullscreenchange", label);
      for (const e of [people, signIn, open, sound, screen, panel]) e.remove();
      o.hud.classList.remove("hud--visitor");
    },
  };
}
