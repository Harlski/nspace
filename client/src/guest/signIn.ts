/**
 * "Sign in" over the game, for a guest who wants more than the Arcade has. They stay where they are until it has
 * worked: closing the window, or changing their mind in the wallet, costs nothing.
 */
import { t } from "@nspace/i18n";
import { accountName } from "../auth/accountNames.js";
import { completeWalletPayloadAuthWithTermsPrivacyRetry } from "../auth/authTermsPrivacyVerify.js";
import { signInWithWallet, type UsernamePromptStatus } from "../auth/nimiq.js";
import { runQrPayLoginDesktop } from "../auth/qrPayLoginDesktop.js";
import { isTokenExpired, listCachedSessions, saveCachedSession } from "../auth/session.js";
import { runUsernamePromptGate } from "../auth/usernamePromptGate.js";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { inPost } from "../post/inPost.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../termsPrivacyVersion.js";
import { hudBarIcon } from "../ui/hudBarIcons.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow, type GameWindow } from "../ui/window.js";
import "../ui/login-windows.css";
import "./visitor.css";

export type Account = { token: string; address: string; nimiqPay?: boolean; freshSignIn?: boolean; needsTutorial?: boolean; newPlayer: boolean };

/** What an account is for, each with its picture in the Player Menu. */
const FOR = [["forum", "chat"], ["homes", "home"], ["courses", "invite"], ["achievements", "scores"]] as const;
/** So many accounts of this browser are offered. */
const KNOWN_MAX = 3;

/** `into`: they have an account now, and a name. `through`: they were on their way through the gateway. */
export function createSignIn(parent: HTMLElement, into: (account: Account, through: boolean) => void) {
  let w: GameWindow | null = null;
  let busy = false;
  let through = false;

  function close(): void {
    if (!w) return;
    const gone = w;
    w = null;
    windowClosed("sign-in");
    gone.destroy();
  }

  function open(o: { through?: boolean } = {}): void {
    if (w) return;
    through = o.through === true;
    windowOpened("sign-in", close);
    const it = (w = gameWindow({ parent, id: "sign-in", className: "guest-signin", onClose: close }));
    it.head.title.textContent = t("guest.signIn.title");
    const list = document.createElement("ul");
    list.className = "guest-signin__for";
    list.append(...FOR.map(([icon, what]) => {
      const li = document.createElement("li");
      li.append(hudBarIcon(icon), t(`guest.signIn.${what}`));
      return li;
    }));
    const says = document.createElement("p");
    says.className = "gw__text guest-signin__says";
    says.setAttribute("role", "status");
    const say = (text: string): void => {
      says.textContent = text;
    };
    if (inPost()) {
      // Never from inside another page: there they could not see whom they give it to.
      it.body.append(list);
      it.foot.append(Object.assign(document.createElement("a"), { className: "gw__btn gw__btn--primary", href: "/", target: "_blank", rel: "noopener", textContent: t("post.open") }));
      it.root.hidden = false;
      return;
    }
    say(t("guest.signIn.new"));
    const known = listCachedSessions().filter((s) => !isTokenExpired(s.token)).slice(0, KNOWN_MAX);
    it.body.append(list, ...known.map((s) => account(s.address, () => run(say, async () => ({ token: s.token, address: s.address, nimiqPay: s.nimiqPay })))), says);

    const button = (cls: string, text: string, press: () => void): HTMLButtonElement => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `gw__btn ${cls}`.trim();
      b.textContent = text;
      b.addEventListener("click", press);
      return b;
    };
    const wallet = button("gw__btn--primary", t("mainMenu.signInWallet"), () =>
      run(say, async () => {
        // They said yes to these before their first game.
        const v = await completeWalletPayloadAuthWithTermsPrivacyRetry((nonce) => signInWithWallet(nonce), { initialAcceptedTermsPrivacy: TERMS_PRIVACY_DOCS_VERSION });
        return { token: v.token, address: v.address, nimiqPay: v.nimiqPay, prompt: v.usernamePrompt, needsTutorial: v.tutorial?.needsTutorial, fresh: true };
      })
    );
    const phone = button("", t("qrPayLogin.menuButton"), () =>
      run(say, async () => {
        const v = await runQrPayLoginDesktop();
        return { token: v.token, address: v.address, nimiqPay: v.nimiqPay, prompt: v.usernamePrompt, needsTutorial: v.needsTutorial, fresh: true };
      }, (code) => (code === "qr_login_cancelled" ? "" : t(code === "qr_login_expired" ? "qrPayLogin.expired" : "qrPayLogin.signFailed")))
    );
    // A phone cannot look at its own screen.
    phone.hidden = matchMedia("(pointer: coarse)").matches;
    it.foot.append(phone, wallet);
    it.root.hidden = false;
  }

  /** An account that is signed in on this device already. */
  function account(address: string, press: () => void): HTMLElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gw__btn guest-signin__known";
    const face = document.createElement("img");
    face.alt = "";
    void identiconDataUrl(address).then((url) => (face.src = url), () => (face.hidden = true));
    b.append(face, t("guest.signIn.as", { name: accountName(address) }));
    b.addEventListener("click", press);
    return b;
  }

  type Got = { token: string; address: string; nimiqPay?: boolean; prompt?: UsernamePromptStatus; needsTutorial?: boolean; fresh?: boolean };
  /** From here on the wallet has the word, and it may take them minutes. */
  function run(say: (text: string) => void, get: () => Promise<Got>, why: (code: string) => string = () => t("guest.signIn.failed")): void {
    if (busy) return;
    busy = true;
    const here = w;
    here?.root.classList.add("is-busy");
    say(t("qrPayLogin.signing"));
    void (async () => {
      try {
        const got = await get();
        saveCachedSession(got.token, got.address, got.nimiqPay);
        const gate = await runUsernamePromptGate(got.token, got.address, got.prompt);
        if (gate === "blocked") return say("");
        // The window is still up then: it goes softly, with the rest of what a guest has.
        into({
          token: got.token, address: got.address, newPlayer: gate === "saved",
          ...(got.nimiqPay ? { nimiqPay: true } : {}), ...(got.fresh ? { freshSignIn: true } : {}), ...(got.needsTutorial ? { needsTutorial: true } : {}),
        }, through);
        close();
      } catch (e) {
        say(why(e instanceof Error ? e.message : ""));
      } finally {
        busy = false;
        here?.root.classList.remove("is-busy");
      }
    })();
  }

  return { open, close, isOpen: (): boolean => w !== null, isBusy: (): boolean => busy };
}
