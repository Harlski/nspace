/** Pick a Space, say how long, pay, and see what came of it. */
import { t } from "@nspace/i18n";
import { landOwnerHue } from "../land/rules.js";
import { GoldMap } from "./mapView.js";
import { addGoldStyle, button, clock, el, nim } from "./style.js";
import type { GoldGift, GoldPlaces, GoldSpace } from "./types.js";

/** Same limit as the server. */
const NAME_MAX = 20;
const HITS = 6;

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

export class GiftWindow {
  private readonly shade = el("div", "gold-shade");
  private readonly win = el("div", "gold-win");
  private readonly title = el("h2");
  private readonly help = el("div", "gold-help");
  private readonly body = el("div");
  private readonly say = el("div", "gold-say");
  private readonly before = document.activeElement;

  private places: GoldPlaces | null = null;
  private gift: GoldGift | null = null;
  private payState: PayState = "ready";
  private receivedAt = performance.now();
  private asked = false;

  // The picking page is built once and updated in place, so typing and panning are never disturbed.
  private readonly pickPage = el("div");
  private readonly map: GoldMap;
  private readonly search = el("input", "gold-in");
  private readonly hits = el("div", "gold-hits");
  private readonly rooms = el("select");
  private readonly spot = el("div", "gold-spot");
  private readonly allow = el("label", "gold-allow");
  private readonly times = el("div", "gold-times");
  private readonly name = el("input", "gold-in");
  private readonly payButton: HTMLButtonElement;
  private room = "";
  private zone = 0;
  private minutes = 20;
  /** Preselected Space, until the list is there. */
  private want: { roomId: string; zoneId: number } | null;

  constructor(
    host: HTMLElement,
    private readonly a: GiftWindowActions,
    want: { roomId: string; zoneId: number } | null
  ) {
    addGoldStyle();
    this.want = want;
    this.map = new GoldMap((s) => this.choose(s));
    this.payButton = button("", () => this.ask(), "gold-btn go");
    this.win.setAttribute("role", "dialog");
    this.win.setAttribute("aria-modal", "true");
    this.title.id = "gold-win-title";
    this.win.setAttribute("aria-labelledby", this.title.id);
    this.say.setAttribute("role", "status");
    const q = button("?", () => {
      this.help.hidden = !this.help.hidden;
      q.setAttribute("aria-expanded", String(!this.help.hidden));
    }, "gold-q");
    q.setAttribute("aria-label", t("gold.explain"));
    q.setAttribute("aria-expanded", "false");
    this.help.hidden = true;
    for (const k of ["1", "2", "3"]) this.help.append(el("p", "", t(`gold.help.${k}`)));
    const x = button("✕", a.close, "x");
    x.setAttribute("aria-label", t("gold.close"));
    const head = el("div", "gold-head");
    head.append(this.title, q, x);
    this.buildPick();
    this.win.append(head, this.help, this.body, this.say);
    this.body.style.display = this.pickPage.style.display = "contents";
    this.shade.append(this.win);
    this.shade.addEventListener("pointerdown", (e) => {
      if (e.target === this.shade) a.close();
    });
    // Nothing in here reaches the game: no walking, no hotkeys.
    for (const ev of ["pointerdown", "pointerup", "click", "wheel", "keyup"]) this.shade.addEventListener(ev, (e) => e.stopPropagation());
    // Wherever the focus went, for instance with a button that is gone now.
    window.addEventListener("keydown", this.onKey, true);
    host.append(this.shade);
    x.focus();
    this.render();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === "Escape") {
      // Otherwise the browser empties the search field, which opens the list again.
      e.preventDefault();
      if (this.hits.hidden) this.a.close();
      else this.hits.hidden = true;
    }
    if (e.key === "Tab") this.keepFocus(e);
  };

  dispose(): void {
    window.removeEventListener("keydown", this.onKey, true);
    this.map.dispose();
    this.shade.remove();
    if (this.before instanceof HTMLElement) this.before.focus();
  }

  private keepFocus(e: KeyboardEvent): void {
    const all = [...this.win.querySelectorAll<HTMLElement>("button:not(:disabled), input, select")].filter(
      (n) => n.tabIndex >= 0 && n.offsetParent !== null
    );
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (all.length === 0 || (at >= 0 && (e.shiftKey ? at > 0 : at < all.length - 1))) return;
    e.preventDefault();
    (e.shiftKey ? all.at(-1)! : all[0]!).focus();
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
    const find = el("div", "gold-find");
    this.search.type = "search";
    this.search.autocomplete = "off";
    this.search.placeholder = t("gold.search");
    this.search.setAttribute("aria-label", t("gold.search"));
    this.search.addEventListener("input", () => this.showHits());
    this.search.addEventListener("focus", () => this.showHits());
    this.hits.hidden = true;
    this.win.addEventListener("pointerdown", (e) => {
      if (!find.contains(e.target as Node)) this.hits.hidden = true;
    });
    this.rooms.setAttribute("aria-label", t("gold.room"));
    this.rooms.addEventListener("change", () => {
      this.room = this.rooms.value;
      this.zone = 0;
      this.drawMap(false);
      this.render();
    });
    find.append(this.search, this.rooms, this.hits);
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
    const row = el("div", "gold-row");
    row.append(this.name, this.payButton);
    this.pickPage.append(find, this.map.root, this.spot, this.allow, this.times, row);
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
    this.hits.hidden = false;
    this.hits.replaceChildren(
      ...(list.length === 0
        ? [el("p", "", t("gold.noHits"))]
        : list.map(({ room, space }) => {
            const b = button("", () => {
              this.search.value = "";
              this.hits.hidden = true;
              this.room = this.rooms.value = room.id;
              this.zone = space.id;
              this.drawMap(true);
              this.say.textContent = "";
              this.render();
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
    this.title.textContent = t("gold.where");
    if (this.pickPage.parentElement !== this.body) this.body.replaceChildren(this.pickPage);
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
    this.payButton.disabled = !s || s.no !== undefined || !price || this.asked;
    this.payButton.textContent = this.asked
      ? t("gold.asking")
      : p && !price
        ? t("gold.noPrice")
        : price
          ? t("gold.pay", { usd: price.usd, nim: nim(price.luna) })
          : "…";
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
    const wait = g.waitMs - gone;
    const place = g.onPlaza ? t("gold.middle") : g.spaceName;
    const num = (value: string, label: string): HTMLElement => {
      const d = el("div");
      d.append(el("b", "", value), document.createTextNode(label));
      return d;
    };
    const rows: HTMLElement[] = [];
    const nums = el("div", "gold-nums");
    const row = el("div", "gold-row");
    let title = "";
    if (g.state === "open") {
      title = t("gold.payTitle", { place, n: g.minutes });
      nums.append(num(nim(Number(g.amountLuna)), t("gold.price")), num(clock(g.payMsLeft - gone), t("gold.toPay")), num(g.by, t("gold.onBanner")));
      const pay = button(
        t(this.payState === "ready" ? (g.test ? "gold.payTest" : "gold.payNow") : this.payState === "opening" ? "gold.inWallet" : "gold.confirming"),
        this.a.pay,
        "gold-btn go"
      );
      pay.disabled = this.payState !== "ready";
      row.append(button(t("gold.back"), this.a.cancel, "gold-btn"), pay);
      rows.push(nums, row);
      if (g.test) rows.unshift(el("div", "gold-test", t("gold.testNote")));
    } else if (g.state === "done") {
      title = t("gold.doneTitle");
      nums.append(num(String(g.players), t("gold.came")), num(nim(Number(g.minedLuna)), t("gold.minedOf")), num(t("gold.minutes", { n: g.minutes }), place));
      row.append(button(t("gold.close"), this.a.close, "gold-btn"), button(t("gold.again"), this.a.again, "gold-btn go"));
      rows.push(nums, row);
    } else {
      const on = g.state === "gold";
      title = on ? t("gold.nowGold", { place }) : t("gold.onItsWay", { place });
      nums.append(
        on ? num(String(g.players), t("gold.came")) : num(clock(wait), t("gold.untilGold")),
        num(on ? nim(Number(g.minedLuna)) : t("gold.minutes", { n: g.minutes }), on ? t("gold.minedOf") : t("gold.long")),
        num(g.by, t("gold.onBanner"))
      );
      rows.push(nums);
      if (g.onPlaza) rows.push(el("div", "", t("gold.movedToMiddle")));
      row.append(button(t("gold.again"), this.a.again, "gold-btn"));
      if (g.state !== "queued") row.append(button(t("gold.goThere"), this.a.go, "gold-btn go"));
      rows.push(row);
    }
    // Only when something changed, so a button never disappears under a finger.
    const look = title + rows.map((r) => r.outerHTML).join("");
    if (look === this.drawn && this.body.firstElementChild !== this.pickPage) return;
    this.drawn = look;
    const label = document.activeElement instanceof HTMLButtonElement && this.body.contains(document.activeElement) ? document.activeElement.textContent : null;
    this.title.textContent = title;
    this.body.replaceChildren(...rows);
    if (label) [...this.body.querySelectorAll("button")].find((b) => b.textContent === label)?.focus();
  }
}
