/** Gold rooms on the client: the banner, the way there, and gifting one. The server decides everything. */
import { t } from "@nspace/i18n";
import type { Group } from "three";
import type { Game } from "../game/Game.js";
import { rectHas, type LandRect } from "../land/rules.js";
import { onWindowsChanged, topWindow } from "../ui/oneWindow.js";
import { isPaymentIntentUserCancel, sendPaymentIntentCheckout } from "../pay/sendPaymentIntent.js";
import { GoldBar } from "./bar.js";
import { dropGlow, goldGlow } from "./glow.js";
import { GiftWindow } from "./giftWindow.js";
import { takeGoldLink } from "./link.js";
import { GoldSign } from "./sign.js";
import { addGoldStyle } from "./style.js";
import type { GoldGift, GoldNow, GoldServerMsg, GoldThanks } from "./types.js";

export type GoldRoomOpts = {
  game: Game;
  getSocket(): WebSocket | null;
  selfAddress(): string;
  toast(text: string): void;
  /** The stream shows the banner, and nothing to press. */
  watchOnly: boolean;
  /** Tell the browser's back button that the window is open, and closed. */
  opened(close: () => void): void;
  closed(): void;
  /** Whether gifts are possible changed. */
  changed(): void;
  /** For the stream camera: where the gold is, or null. Called twice a second once that is known. */
  watch?(now: GoldNow | null): void;
};

const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();

export class GoldRoomController {
  private readonly bar: GoldBar;
  private readonly sign: GoldSign;
  private thanks: GoldThanks | null = null;
  private window: GiftWindow | null = null;
  private now: GoldNow | null = null;
  private at = 0;
  private heard = false;
  private event = "";
  private open = false;
  private gift: GoldGift | null = null;
  private glow: { group: Group; key: string } | null = null;
  private asked = false;

  constructor(private readonly o: GoldRoomOpts) {
    addGoldStyle();
    this.bar = new GoldBar(() => this.go());
    this.sign = new GoldSign(o.game, o.watchOnly);
    (o.game.renderer.domElement.closest<HTMLElement>(".game-frame") ?? document.body).append(this.bar.root);
    // The banner is above the HUD, so it would cover an open window.
    onWindowsChanged(() => this.bar.root.classList.toggle("behind", topWindow() !== null));
    // Beside the canvas, so that it is measured from the same corner and cut off at the same edge.
    o.game.renderer.domElement.parentElement?.append(this.sign.root);
    window.setInterval(() => this.tick(), 500);
  }

  /** Gifts are open to this player. */
  get enabled(): boolean {
    return this.open && !this.o.watchOnly;
  }

  handleMessage(msg: GoldServerMsg): void {
    switch (msg.type) {
      case "goldRoom": {
        this.now = msg.now;
        this.thanks = msg.thanks ?? null;
        this.at = performance.now();
        const event = msg.now ? `${msg.now.roomId}|${msg.now.zoneId}|${msg.now.by}` : "";
        if (event !== this.event) this.bar.fold(false);
        this.event = event;
        if (msg.enabled !== this.open) {
          this.open = msg.enabled;
          this.o.changed();
        }
        this.followLink();
        this.heard = true;
        return this.tick();
      }
      case "goldPlaces":
        return this.window?.setPlaces(msg);
      case "goldGift": {
        const asked = this.asked;
        this.asked = false;
        this.gift = msg.gift;
        this.window?.setGift(msg.gift);
        // Straight on to the wallet. If the browser blocks that, the Pay button is there.
        if (asked && this.window && msg.gift?.state === "open" && !msg.gift.test) void this.pay();
        return;
      }
      case "goldNotice": {
        this.asked = false;
        const text = t(`gold.notice.${msg.key}`);
        if (this.window) this.window.notice(text);
        else this.o.toast(text);
      }
    }
  }

  onRoomWelcome(): void {
    this.tick();
  }

  /** Came in through /gift or /gold. */
  private followLink(): void {
    if (this.o.watchOnly) return;
    const link = takeGoldLink();
    if (link === "gold" && this.now) this.go();
    else if (link) this.gate();
  }

  private gate(): void {
    if (this.enabled) this.openWindow();
    else this.o.toast(t("gold.notice.closed"));
  }

  private send(msg: Record<string, unknown>): void {
    const ws = this.o.getSocket();
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  private go(): void {
    this.closeWindow();
    this.send({ type: "goldGo" });
  }

  // ------------------------------------------------------------------ gifting

  /** `want`: a Space already chosen. */
  openWindow(want: { roomId: string; zoneId: number } | null = null): void {
    if (!this.enabled || this.window) return;
    const host = this.o.game.renderer.domElement.closest<HTMLElement>(".game-frame") ?? document.body;
    this.window = new GiftWindow(
      host,
      {
        me: () => compact(this.o.selfAddress()),
        gift: (what) => {
          this.asked = true;
          this.send({ type: "goldGift", ...what });
        },
        pay: () => void this.pay(),
        cancel: () => this.pickAgain(),
        allow: (on) => this.send({ type: "goldAllow", allow: on }),
        go: () => this.go(),
        again: () => this.pickAgain(),
        close: () => this.closeWindow(),
      },
      want
    );
    this.o.opened(() => this.closeWindow());
    // A Space was asked for: a gift already on its way is not what they came to see.
    if (this.gift && !(want && this.gift.state !== "open")) this.window.setGift(this.gift);
    this.send({ type: "goldPlaces" });
  }

  private pickAgain(): void {
    if (this.gift?.state === "open" || this.gift?.state === "done") {
      this.send({ type: "goldCancel" });
      this.gift = null;
    }
    this.window?.setGift(null);
    // After the pause the server wants between two messages.
    window.setTimeout(() => this.window && this.send({ type: "goldPlaces" }), 500);
  }

  private closeWindow(): void {
    if (!this.window) return;
    this.window.dispose();
    this.window = null;
    // Seen it: next time starts with picking.
    if (this.gift?.state === "done") {
      this.gift = null;
      this.send({ type: "goldCancel" });
    }
    this.o.closed();
  }

  /** The server watches the chain; here we only open the wallet. */
  private async pay(): Promise<void> {
    const g = this.gift;
    if (!g || g.state !== "open") return;
    if (g.test) {
      this.window?.setPayState("confirming");
      return this.send({ type: "goldPayTest" });
    }
    this.window?.setPayState("opening");
    try {
      await sendPaymentIntentCheckout(g);
      this.window?.setPayState("confirming");
    } catch (e) {
      this.window?.setPayState("ready");
      if (!isPaymentIntentUserCancel(e)) this.window?.notice(t("gold.notice.walletFailed"));
    }
  }

  // ------------------------------------------------------------------ on screen

  private tick(): void {
    this.window?.tick();
    if (this.heard) this.o.watch?.(this.now);
    const { game } = this.o;
    const n = this.now;
    const gone = performance.now() - this.at;
    const here = n !== null && game.getRoomId() === n.roomId;
    this.setGlow(here && n.phase === "gold" ? n : null);
    const own = n && this.thanks?.room ? n : null;
    const place = !n || n.zoneId === 0 ? t("gold.square") : n.spaceName || t("gold.spaceOf", { name: n.ownerName });
    this.sign.render(this.thanks, own && (own.phase === "soon" ? Math.max(1, own.msLeft - gone) : 0), n?.zoneId ? place : "");
    if (!n) return this.bar.render(null);
    const p = game.getSelfPosition();
    // One tile round it counts too: a walled-in Space is mined from the path.
    const near = (r: LandRect): LandRect => ({ minX: r.minX - 1, minZ: r.minZ - 1, maxX: r.maxX + 1, maxZ: r.maxZ + 1 });
    const inside = here && p !== null && n.parts.some((r) => rectHas(near(r), Math.round(p.x), Math.round(p.z)));
    this.place();
    this.bar.render({
      phase: n.phase,
      inside: inside || (this.o.watchOnly && here),
      by: n.by,
      place,
      msLeft: n.msLeft - gone,
      totalMs: n.totalMs,
      nextWaveMs: n.nextWaveMs - gone,
      lit: n.lit,
      perBlockLuna: n.perBlockLuna,
      mined: n.mined,
      canGo: !this.o.watchOnly,
    });
  }

  private setGlow(n: GoldNow | null): void {
    const key = n ? JSON.stringify([n.roomId, n.parts]) : "";
    if (key === (this.glow?.key ?? "")) return;
    if (this.glow) dropGlow(this.glow.group);
    this.glow = n && { group: goldGlow(n.parts), key };
    if (this.glow) this.o.game.scene.add(this.glow.group);
    this.o.game.requestRenderFor(200);
  }

  /** Under the game's top bar, and on phones under the land buttons. */
  private place(): void {
    const frame = this.bar.root.parentElement!.getBoundingClientRect();
    const top = document.querySelector(".hud-top-wrap")?.getBoundingClientRect();
    const land = document.querySelector(".land-acts:not([hidden])")?.getBoundingClientRect();
    const st = this.bar.root.style;
    st.setProperty("--gold-top", `${Math.round((top && top.height > 0 ? top.bottom - frame.top : 56) + 8)}px`);
    st.setProperty("--gold-under", `${land && land.height > 0 ? Math.round(land.height + 8) : 0}px`);
  }
}
