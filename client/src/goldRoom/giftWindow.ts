/** Pick a Space, say how long, pay, and see what came of it. */
import { t } from "@nspace/i18n";
import { landOwnerHue } from "../land/rules.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow, type GameWindow } from "../ui/window.js";
import { GoldMap } from "./mapView.js";
import { addGoldStyle, button, clock, el, nim } from "./style.js";
import type { GoldGift, GoldPlaces, GoldSpace } from "./types.js";

/** Same limit as the server. */
const NAME_MAX = 20;
const HITS = 60;

export type GiftWindowActions = {
  me(): string;
  gift(what: { roomId: string; zoneId: number; minutes: number; luna: number; by: string }): void;
  pay(): void;
  cancel(): void;
  allow(on: boolean): void;
  go(): void;
  again(): void;
  close(): void;
};

export type PayState = "ready" | "opening" | "confirming";
type Hit = { room: GoldPlaces["rooms"][number]; space: GoldSpace };
/** `hits`: the list of the search field, in the place of the map. */
type Step = "where" | "hits" | "long" | "help";

export class GiftWindow {
  private readonly w: GameWindow;
  private readonly helpButton: HTMLButtonElement;
  private readonly say = el("p", "gw__note gold-say");
  private step: Step = "where";
  private beforeHelp: Step = "where";

  private places: GoldPlaces | null = null;
  private gift: GoldGift | null = null;
  private payState: PayState = "ready";
  private receivedAt = performance.now();
  private asked = false;

  // Picking is built once and updated in place, so typing and panning are never disturbed.
  private readonly map: GoldMap;
  private readonly find = el("div", "gold-find");
  private readonly search = el("input", "gw__input");
  private readonly rooms = el("select", "gw__input");
  private readonly hits = el("div", "gold-hits");
  private readonly help = el("div", "gold-help");
  private readonly spot = el("div", "gold-spot");
  private readonly allow = el("label", "gold-allow");
  private readonly times = el("div", "gold-times");
  private readonly name = el("input", "gw__input");
  private readonly nextButton: HTMLButtonElement;
  private readonly payButton: HTMLButtonElement;
  private room = "";
  private zone = 0;
  private minutes = 20;
  /** Preselected Space, until the list is there. */
  private want: { roomId: string; zoneId: number } | null;

  constructor(
    parent: HTMLElement,
    private readonly a: GiftWindowActions,
    want: { roomId: string; zoneId: number } | null
  ) {
    addGoldStyle();
    this.want = want;
    this.w = gameWindow({ parent, id: "gold", className: "gold-gift", onClose: a.close, onBack: () => this.back() });
    this.map = new GoldMap((s) => this.choose(s));
    this.nextButton = button(t("common.continue"), () => this.show("long"), "gw__btn gold-go");
    this.payButton = button("", () => this.ask(), "gw__btn gold-go gold-pay");
    this.helpButton = button("?", () => {
      this.beforeHelp = this.step;
      this.show("help");
    }, "gold-q");
    this.helpButton.setAttribute("aria-label", t("gold.explain"));
    this.w.head.close.before(this.helpButton);
    for (const k of ["1", "2", "3"]) this.help.append(el("p", "gw__text", t(`gold.help.${k}`)));
    this.say.setAttribute("role", "status");
    this.w.body.after(this.say);
    this.buildPick();
    this.render();
    windowOpened("gold", a.close);
    this.w.root.hidden = false;
  }

  dispose(): void {
    this.w.root.hidden = true;
    windowClosed("gold");
    this.map.dispose();
    this.w.pages.destroy();
    this.w.root.remove();
  }

  private show(step: Step): void {
    this.step = step;
    this.say.textContent = "";
    this.render();
    this.w.pages.first();
  }

  /** One step back. Nothing at the first one: the window closes. */
  private back(): boolean {
    // While the wallet asks, a press on the back button is more likely meant for the wallet.
    if (this.gift) {
      if (this.payState === "opening") return true;
      if (!this.canPickAgain()) return false;
      this.a.cancel();
      return true;
    }
    if (this.step === "where") return false;
    if (this.step === "hits") this.search.blur();
    this.show(this.step === "help" ? this.beforeHelp : "where");
    return true;
  }

  /** Not while a payment is on its way. */
  private canPickAgain(): boolean {
    return this.gift?.state === "open" && this.payState === "ready";
  }

  // ------------------------------------------------------------------ what the server says

  setPlaces(p: GoldPlaces): void {
    this.places = p;
    const wanted = this.want ?? this.firstOwn();
    if (!this.zone && wanted) {
      this.room = wanted.roomId;
      this.zone = wanted.zoneId;
    }
    if (!p.rooms.some((r) => r.id === this.room)) {
      // The room with the most going on.
      this.room = [...p.rooms].sort((a, b) => b.spaces.length - a.spaces.length)[0]?.id ?? "";
      this.zone = 0;
    }
    this.rooms.replaceChildren(
      ...p.rooms.map((r) => {
        const o = el("option", "", r.name);
        o.value = r.id;
        return o;
      })
    );
    this.rooms.value = this.room;
    this.rooms.hidden = p.rooms.length < 2;
    const first = this.want !== null || this.map.root.dataset.drawn !== "1";
    this.want = null;
    this.drawMap(first);
    this.asked = false;
    this.render();
  }

  setGift(g: GoldGift | null): void {
    if (g?.id !== this.gift?.id || g?.state !== "open") this.payState = "ready";
    this.gift = g;
    this.receivedAt = performance.now();
    this.asked = false;
    if (g) this.notice("");
    this.render();
  }

  setPayState(s: PayState): void {
    this.payState = s;
    this.render();
  }

  notice(text: string): void {
    this.say.textContent = text;
    this.asked = false;
    this.render();
  }

  // ------------------------------------------------------------------ picking

  private buildPick(): void {
    this.search.type = "search";
    this.search.autocomplete = "off";
    this.search.placeholder = t("gold.search");
    this.search.setAttribute("aria-label", t("gold.search"));
    this.search.addEventListener("input", () => this.showHits());
    this.search.addEventListener("focus", () => this.showHits());
    this.rooms.setAttribute("aria-label", t("gold.room"));
    this.rooms.addEventListener("change", () => {
      this.room = this.rooms.value;
      this.zone = 0;
      this.show("where");
      this.drawMap(false);
    });
    this.find.append(this.search, this.rooms);
    const box = el("input");
    box.type = "checkbox";
    box.addEventListener("change", () => this.a.allow(box.checked));
    this.allow.append(box, el("span", "", t("gold.allow")));
    this.times.setAttribute("role", "radiogroup");
    this.times.setAttribute("aria-label", t("gold.howLong"));
    this.name.maxLength = NAME_MAX;
    this.name.autocomplete = "off";
    this.name.placeholder = t("gold.name");
    this.name.setAttribute("aria-label", t("gold.name"));
  }

  private firstOwn(): { roomId: string; zoneId: number } | null {
    const own = this.all().find(({ space }) => space.owner === this.a.me() && !space.no);
    return own ? { roomId: own.room.id, zoneId: own.space.id } : null;
  }

  private all(): Hit[] {
    return (this.places?.rooms ?? []).flatMap((room) => room.spaces.map((space) => ({ room, space })));
  }

  private chosen(): GoldSpace | null {
    return this.all().find((h) => h.room.id === this.room && h.space.id === this.zone)?.space ?? null;
  }

  private drawMap(show: boolean): void {
    const room = this.places?.rooms.find((r) => r.id === this.room);
    if (!room) return;
    this.map.setRoom(room);
    this.map.root.dataset.drawn = "1";
    this.map.pick(this.chosen(), show);
  }

  private choose(s: GoldSpace): void {
    this.zone = s.id;
    this.map.pick(s);
    this.say.textContent = "";
    this.render();
  }

  private showHits(): void {
    const q = this.search.value.trim().toLowerCase();
    const me = this.a.me();
    const list = this.all()
      .filter(({ space: s }) => !s.no && `${s.name} ${s.ownerName}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.space.owner === me) - Number(a.space.owner === me) || b.space.players - a.space.players)
      .slice(0, HITS);
    this.hits.replaceChildren(
      ...(list.length === 0
        ? [el("p", "gw__text", t("gold.noHits"))]
        : list.map(({ room, space }) => {
            const b = button("", () => {
              this.search.value = "";
              this.room = this.rooms.value = room.id;
              this.zone = space.id;
              this.show("where");
              this.drawMap(true);
            });
            const dot = el("i");
            dot.style.background = `hsl(${landOwnerHue(space.owner)} 70% 62%)`;
            b.append(
              dot,
              el("span", "", space.name || t("gold.spaceOf", { name: space.ownerName })),
              el("small", "", space.owner === me ? t("gold.yours") : space.name ? space.ownerName : "")
            );
            return b;
          }))
    );
    if (this.step === "hits") this.w.pages.first();
    else this.show("hits");
  }

  private ask(): void {
    const price = this.places?.prices.find((p) => p.minutes === this.minutes);
    if (!price || !this.zone || this.asked) return;
    this.say.textContent = "";
    this.asked = true;
    this.a.gift({ roomId: this.room, zoneId: this.zone, minutes: this.minutes, luna: price.luna, by: this.name.value });
    this.render();
    // Whatever goes wrong on the way, the button comes back.
    window.setTimeout(() => {
      if (!this.asked) return;
      this.asked = false;
      this.render();
    }, 15_000);
  }

  private renderPick(): void {
    const p = this.places;
    const { head, body, foot } = this.w;
    const step = this.step;
    head.title.textContent = t(step === "help" ? "gold.explain" : step === "long" ? "gold.howLong" : "gold.where");
    head.back.hidden = step === "where";
    this.helpButton.hidden = step === "help";
    this.w.root.classList.toggle("is-map", step === "where" || step === "hits");
    // Only what is new, so that the field that is typed in stays where it is.
    this.find.hidden = step !== "where" && step !== "hits";
    if (!this.find.isConnected) head.root.after(this.find);
    this.put(
      body,
      { where: [this.map.root, this.allow], hits: [this.hits], long: [this.spot, this.times, this.name], help: [this.help] }[step]
    );
    this.put(foot, { where: [this.spot, this.nextButton], hits: [], long: [this.payButton], help: [] }[step]);
    const s = this.chosen();
    const mine = s?.owner === this.a.me();
    const text = el("div");
    if (!p) text.append(el("span", "", t("gold.loading")));
    else if (this.all().length === 0) text.append(el("span", "", t("gold.noSpaces")));
    else if (!s) text.append(el("span", "", t("gold.tap")));
    else {
      const who = mine ? t("gold.yours") : t("gold.ownedBy", { name: s.ownerName });
      const why = s.no ? t(`gold.no.${s.no}`) : s.players > 0 ? t("gold.playersHere", { n: s.players }) : t("gold.nobodyHere");
      text.append(el("b", "", s.name || t("gold.spaceOf", { name: s.ownerName })), el("span", "", `${who} · ${why}`));
    }
    this.spot.replaceChildren(text);
    if (s && !s.no && p) this.spot.append(el("em", "", t("gold.startsIn", { time: Math.max(1, Math.round(p.waitMs / 60_000)) })));
    this.allow.hidden = !mine || p?.allow == null;
    this.allow.querySelector("input")!.checked = p?.allow === true;
    const focused = document.activeElement?.getAttribute("data-m");
    this.times.replaceChildren(
      ...(p?.prices ?? []).map(({ minutes, usd }) => {
        const b = button("", () => {
          this.minutes = minutes;
          this.render();
        });
        b.dataset.m = String(minutes);
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(minutes === this.minutes));
        b.append(el("b", "", t("gold.minutes", { n: minutes })), el("span", "", `$${usd}`));
        return b;
      })
    );
    if (focused) this.times.querySelector<HTMLElement>(`[data-m="${focused}"]`)?.focus();
    const price = p?.prices.find((x) => x.minutes === this.minutes);
    this.nextButton.disabled = !s || s.no !== undefined || !p?.prices.length;
    this.payButton.disabled = !s || s.no !== undefined || !price || this.asked;
    this.payButton.textContent = this.asked
      ? t("gold.asking")
      : p && !price
        ? t("gold.noPrice")
        : price
          ? t("gold.pay", { usd: price.usd, nim: nim(price.luna) })
          : "…";
  }

  /** The same content again changes nothing. The page buttons in the foot stay. */
  private put(box: HTMLElement, content: HTMLElement[]): void {
    const now = [...box.children].filter((c) => c !== this.w.pages.bar);
    if (now.length === content.length && now.every((c, i) => c === content[i])) return;
    for (const c of now) if (!content.includes(c as HTMLElement)) c.remove();
    box.append(...content);
  }

  // ------------------------------------------------------------------ after picking

  /** Called every second, for the clocks. */
  tick(): void {
    if (this.gift) this.renderGift(this.gift);
  }

  private render(): void {
    if (this.gift) this.renderGift(this.gift);
    else this.renderPick();
  }

  private drawn = "";

  private renderGift(g: GoldGift): void {
    const gone = performance.now() - this.receivedAt;
    const place = g.onPlaza ? t("gold.middle") : g.spaceName;
    const num = (value: string, label: string): HTMLElement => {
      const d = el("div");
      d.append(el("b", "", value), document.createTextNode(label));
      return d;
    };
    const rows: HTMLElement[] = [];
    const nums = el("div", "gold-nums");
    const buttons: HTMLButtonElement[] = [];
    let title = "";
    if (g.state === "open") {
      title = t("gold.payTitle", { place, n: g.minutes });
      nums.append(num(nim(Number(g.amountLuna)), t("gold.price")), num(clock(g.payMsLeft - gone), t("gold.toPay")), num(g.by, t("gold.onBanner")));
      const pay = button(
        t(this.payState === "ready" ? (g.test ? "gold.payTest" : "gold.payNow") : this.payState === "opening" ? "gold.inWallet" : "gold.confirming"),
        this.a.pay,
        "gw__btn gold-go gold-pay"
      );
      pay.disabled = this.payState !== "ready";
      buttons.push(pay);
      rows.push(nums);
      if (g.test) rows.unshift(el("div", "gold-test", t("gold.testNote")));
    } else if (g.state === "done") {
      title = t("gold.doneTitle");
      nums.append(num(String(g.players), t("gold.came")), num(nim(Number(g.minedLuna)), t("gold.minedOf")), num(t("gold.minutes", { n: g.minutes }), place));
      buttons.push(button(t("gold.again"), this.a.again, "gw__btn gold-go"));
      rows.push(nums);
    } else {
      const on = g.state === "gold";
      title = on ? t("gold.nowGold", { place }) : t("gold.onItsWay", { place });
      nums.append(
        on ? num(String(g.players), t("gold.came")) : num(clock(g.waitMs - gone), t("gold.untilGold")),
        num(on ? nim(Number(g.minedLuna)) : t("gold.minutes", { n: g.minutes }), on ? t("gold.minedOf") : t("gold.long")),
        num(g.by, t("gold.onBanner"))
      );
      rows.push(nums);
      if (g.onPlaza) rows.push(el("p", "gw__text", t("gold.movedToMiddle")));
      buttons.push(button(t("gold.again"), this.a.again, "gw__btn"));
      if (g.state !== "queued") buttons.push(button(t("gold.goThere"), this.a.go, "gw__btn gold-go"));
    }
    const { head, body, foot } = this.w;
    head.title.textContent = title;
    head.back.hidden = !this.canPickAgain();
    this.helpButton.hidden = true;
    this.find.hidden = true;
    this.w.root.classList.remove("is-map");
    // Next time picking starts at the beginning.
    this.step = "where";
    this.put(body, rows);
    // Only when something changed, so a button never disappears under a finger.
    const look = buttons.map((b) => b.outerHTML).join("");
    if (look === this.drawn && foot.contains(this.giftButtons[0] ?? null)) return;
    this.drawn = look;
    this.giftButtons = buttons;
    this.put(foot, buttons);
  }

  private giftButtons: HTMLButtonElement[] = [];
}
