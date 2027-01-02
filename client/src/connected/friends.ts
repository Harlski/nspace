/** Friends window, and the small cards that ask about requests, party invites and party calls. */
import { getSharedTranslator, t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import type { ServerMessage } from "../net/ws.js";
import { gameWindow } from "../ui/window.js";
import { walletDisplayName } from "../walletDisplayName.js";
import { GAME_COLORS } from "./hallTypes.js";
import type { WorldController, WorldHost } from "./shared.js";
import "./friends.css";

export type Availability = "open" | "friends" | "busy" | "hidden";
export type ArrivalAlerts = "off" | "favourites" | "all";
export type FriendsSettings = { availability: Availability; requests: boolean; arrivals: ArrivalAlerts };
export type PersonWire = { address: string; name: string };
export type FriendWire = PersonWire & {
  favourite: boolean;
  status: "online" | "busy" | "offline";
  /** Public room they are in and may be visited; null for everything else. */
  place: string | null;
  here: boolean;
  canGo: boolean;
  /** The game of the Experience Hall they are in, when this player can come to it. */
  game?: string;
  /** For others to play with. */
  waits?: true;
};
export type OnlinePersonWire = PersonWire & {
  place: string | null;
  here: boolean;
};
export type PartyWire = {
  leader: string;
  members: Array<PersonWire & { leader: boolean; online: boolean; here: boolean }>;
  invited: PersonWire[];
  place: string | null;
  destination: string;
  canTravel: boolean;
};
export type PartyInviteWire = { id: string; from: PersonWire; size: number; expiresInMs: number };

/** Mirrors `server/src/connected/friends.ts`. */
export type FriendsMessage =
  | {
      type: "friendsState";
      friends: FriendWire[];
      incoming: PersonWire[];
      outgoing: PersonWire[];
      settings: FriendsSettings;
      party: PartyWire | null;
      invites: PartyInviteWire[];
    }
  | { type: "friendsPeople"; people: OnlinePersonWire[] }
  | { type: "friendsNotice"; key: string; tone: "ok" | "warn"; name?: string }
  | { type: "friendsRequest"; from: PersonWire }
  | { type: "friendsArrival"; friend: PersonWire }
  | { type: "friendsMeet"; leader: PersonWire; place: string; destination: string; expiresInMs: number };

type State = Extract<FriendsMessage, { type: "friendsState" }>;
type Tab = "friends" | "find" | "settings";

const TABS: readonly Tab[] = ["friends", "find", "settings"];
const REFRESH_MS = 5000;
const REQUEST_CARD_MS = 20_000;

const compact = (address: string): string => address.replace(/\s+/g, "").toUpperCase();
const same = (a: string, b: string): boolean => compact(a) === compact(b);

type Child = Node | string | null | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
}

export function createFriends(host: WorldHost): WorldController & { openPlayer(address: string): void } {
  let state: State | null = null;
  let people: OnlinePersonWire[] | null = null;
  let tab: Tab = "friends";
  /** Player whose card is on top, from their player menu. */
  let focused = "";
  /** Friend whose extra buttons are open, and whether removing them is being confirmed. */
  let expanded = "";
  let removing = false;
  /** They are choosing what to play with that friend. */
  let choosing = false;
  let refresh: ReturnType<typeof setInterval> | null = null;
  const faces = new Map<string, string>();

  const { root, panel: dialog, head, body, pages } = gameWindow({ parent: host.parent, id: "friends", className: "cwf", onClose: () => close() });
  const tabs = el("div", "gw__tabs");
  tabs.setAttribute("role", "tablist");
  const tabButtons = TABS.map((id) => {
    const b = el("button", "gw__tab");
    b.type = "button";
    b.id = `cwf-tab-${id}`;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", body.id);
    b.addEventListener("click", () => showTab(id));
    tabs.append(b);
    return b;
  });
  dialog.insertBefore(tabs, body);
  body.setAttribute("role", "tabpanel");
  // Stays in place while the list around it is drawn again, so typing is never interrupted.
  const form = el("form", "cwf__form");
  const label = el("label", "cwf__heading");
  label.htmlFor = "cwf-address";
  const input = el("input", "gw__input");
  input.id = "cwf-address";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.maxLength = 64;
  input.placeholder = "NQ…";
  const addBtn = el("button", "cw-btn cw-btn--primary");
  addBtn.type = "submit";
  form.append(label, el("div", "cwf__form-row", input, addBtn));
  const content = el("div", "cwf__content");
  body.append(form, content);

  const prompts = el("div", "cwf-prompts");
  prompts.setAttribute("role", "region");
  prompts.setAttribute("aria-live", "polite");
  (host.notices ?? host.parent).append(prompts);

  function send(msg: { type: string; [k: string]: unknown }): boolean {
    if (host.send(msg)) return true;
    host.toast(t("friends.offlineNow"));
    return false;
  }

  // Pieces.

  function button(key: string, text: string, onClick: () => void, o: { kind?: "primary" | "danger"; label?: string; disabled?: boolean } = {}): HTMLButtonElement {
    const b = el("button", `cw-btn${o.kind ? ` cw-btn--${o.kind}` : ""}`, text);
    b.type = "button";
    b.dataset.k = key;
    if (o.label) b.setAttribute("aria-label", o.label);
    b.disabled = o.disabled === true;
    b.addEventListener("click", onClick);
    return b;
  }

  function face(address: string): HTMLImageElement {
    const img = el("img", "cwf__face");
    img.alt = "";
    const key = compact(address);
    const known = faces.get(key);
    if (known) img.src = known;
    else {
      identiconDataUrl(address).then(
        (url) => {
          faces.set(key, url);
          img.src = url;
        },
        () => {}
      );
    }
    return img;
  }

  function row(p: PersonWire, sub: string, buttons: Child[], extra = ""): HTMLLIElement {
    return el(
      "li",
      `cwf__row${extra}`,
      face(p.address),
      el("div", "cwf__text", el("span", "cwf__name", p.name), sub ? el("span", "cwf__sub cw-muted", sub) : null),
      el("div", "cwf__buttons", ...buttons)
    );
  }

  function section(heading: string, rows: HTMLElement[]): HTMLElement | null {
    if (rows.length === 0) return null;
    return el("section", "cwf__section", el("h3", "cwf__heading", heading), el("ul", "cwf__list", ...rows));
  }

  const act = (type: string, p: PersonWire): void => void send({ type, address: p.address });

  const addButton = (p: PersonWire): HTMLButtonElement =>
    button(`add:${p.address}`, t("friends.add"), () => act("friendsAdd", p), { kind: "primary", label: t("friends.addLabel", { name: p.name }) });

  const answerButtons = (p: PersonWire): HTMLButtonElement[] => [
    button(`yes:${p.address}`, t("friends.accept"), () => act("friendsAccept", p), { kind: "primary", label: t("friends.acceptLabel", { name: p.name }) }),
    button(`no:${p.address}`, t("friends.decline"), () => act("friendsDecline", p), { label: t("friends.declineLabel", { name: p.name }) }),
  ];

  const takeBackButton = (p: PersonWire): HTMLButtonElement =>
    button(`back:${p.address}`, t("friends.takeBack"), () => act("friendsCancel", p), { label: t("friends.takeBackLabel", { name: p.name }) });

  // Friends.

  function friendSub(f: FriendWire): string {
    if (f.here) return t("friends.status.here");
    if (f.game) return t(f.waits ? "friends.waiting" : "friends.playing", { game: t(`hall.game.${f.game}`) });
    const status = t(`friends.status.${f.status}`);
    return f.place ? `${status} · ${f.place}` : status;
  }

  /** What can be done with one friend, apart from going to them. */
  function friendExtras(f: FriendWire): HTMLElement {
    if (removing) {
      return el(
        "div",
        "cwf__extras",
        el("span", "cwf__ask", t("friends.removeSure", { name: f.name })),
        button(`keep:${f.address}`, t("friends.keep"), () => {
          removing = choosing = false;
          render(`remove:${f.address}`);
        }),
        button(`sure:${f.address}`, t("friends.remove"), () => {
          act("friendsRemove", f);
          removing = choosing = false;
          expanded = "";
          render();
        }, { kind: "danger" })
      );
    }
    if (choosing) {
      return el(
        "div",
        "cwf__extras cwf__games",
        ...(host.games?.() ?? []).map((game) => {
          const b = button(`game:${game}`, t(`hall.game.${game}`), () => {
            if (send({ type: "hall", op: "to", address: f.address, game })) close();
          }, { label: t("friends.playWithLabel", { name: f.name, game: t(`hall.game.${game}`) }) });
          b.style.setProperty("--cwx-color", GAME_COLORS[game]);
          return b;
        })
      );
    }
    const party = state?.party;
    const inParty = !!party && [...party.members, ...party.invited].some((m) => same(m.address, f.address));
    const canInvite = f.status === "online" && !inParty && (!party || same(party.leader, host.self()));
    return el(
      "div",
      "cwf__extras",
      // Whoever is in a game already has the button for that beside their name.
      f.status === "online" && !f.game && !!host.games?.().length && button(`games:${f.address}`, t("friends.playWith"), () => {
        choosing = true;
        render(`game:${host.games?.()[0]}`);
      }, { kind: "primary" }),
      host.visitHome && button(`home:${f.address}`, t("world.visitHome"), () => host.visitHome?.(f.address)),
      canInvite && button(`invite:${f.address}`, t("friends.party.invite"), () => act("friendsInvite", f)),
      button(`remove:${f.address}`, t("friends.remove"), () => {
        removing = true;
        render(`keep:${f.address}`);
      }, { kind: "danger" })
    );
  }

  function friendRow(f: FriendWire): HTMLElement {
    const open = same(expanded, f.address);
    const star = button(`star:${f.address}`, f.favourite ? "★" : "☆", () => send({ type: "friendsFavourite", address: f.address, on: !f.favourite }), {
      label: t("friends.favourite", { name: f.name }),
    });
    star.classList.add("cwf__icon", "cwf__star");
    star.setAttribute("aria-pressed", String(f.favourite));
    const more = button(`more:${f.address}`, "⋯", () => {
      expanded = open ? "" : f.address;
      removing = choosing = false;
      render();
      const again = content.querySelector(`[data-k="more:${f.address}"]`);
      if (again) pages.show(again.closest("li")!);
    }, { label: t("friends.more", { name: f.name }) });
    more.classList.add("cwf__icon");
    more.setAttribute("aria-expanded", String(open));
    // Right into their game: to play with them, or to watch until the next one begins. Whoever does not wait for anybody is asked.
    const { game } = f;
    const play =
      game &&
      button(`play:${f.address}`, t(f.waits ? "friends.joinGame" : "friends.playWith"), () => {
        if (send({ type: "hall", op: "to", address: f.address })) close();
      }, { kind: "primary", label: t(f.waits ? "friends.joinGameLabel" : "friends.playWithLabel", { name: f.name, game: t(`hall.game.${game}`) }) });
    const go =
      !play &&
      f.canGo &&
      button(`go:${f.address}`, t("friends.go"), () => {
        close();
        host.follow(f.address);
      }, { kind: "primary", label: t("friends.goLabel", { name: f.name, place: f.place ?? "" }) });
    const li = row(f, friendSub(f), [play, go, star, more], f.status === "offline" ? " cwf__row--away" : "");
    if (open) li.append(friendExtras(f));
    return li;
  }

  function travel(place: string, destination: string): void {
    // The room they said yes to. If the leader went on meanwhile, the server asks again.
    if (send({ type: "friendsTravel", place, destination })) close();
  }

  function partyBox(party: PartyWire): HTMLElement {
    const leading = same(party.leader, host.self());
    const leader = party.members.find((m) => m.leader);
    const name = leader?.name ?? "";
    const members = party.members.map((m) => {
      const status = t(m.here ? "friends.status.here" : m.online ? "friends.status.online" : "friends.status.offline");
      const kick =
        leading &&
        !m.leader &&
        button(`kick:${m.address}`, "×", () => act("friendsKick", m), { label: t("friends.party.kickLabel", { name: m.name }) });
      if (kick) kick.classList.add("cwf__icon");
      return row(m, m.leader ? `${t("friends.party.leader")} · ${status}` : status, [kick], m.online ? "" : " cwf__row--away");
    });
    const invited = party.invited.map((p) => {
      const back = leading && button(`uninvite:${p.address}`, "×", () => act("friendsInviteCancel", p), { label: t("friends.party.takeBackLabel", { name: p.name }) });
      if (back) back.classList.add("cwf__icon");
      return row(p, t("friends.party.waiting"), [back], " cwf__row--away");
    });
    const place = party.place;
    return el(
      "section",
      "cwf__section cwf__party",
      el("h3", "cwf__heading", `${t("friends.party")} · ${t("friends.party.count", { count: party.members.length })}`),
      el("ul", "cwf__list", ...members, ...invited),
      el(
        "p",
        "cwf__hint cw-muted",
        leading ? t("friends.party.callHint") : place ? t("friends.party.leaderIn", { name, place }) : t("friends.party.leaderAway", { name })
      ),
      el(
        "div",
        "cwf__actions",
        leading && party.members.length > 1
          ? button("meet", t("friends.party.call"), () => send({ type: "friendsMeet" }), { kind: "primary", disabled: place === null })
          : null,
        !leading && party.canTravel && place !== null
          ? button("travel", t("friends.party.goTo", { name }), () => travel(place, party.destination), { kind: "primary", label: t("friends.goLabel", { name, place }) })
          : null,
        button("leave", t("friends.party.leave"), () => send({ type: "friendsLeave" }))
      )
    );
  }

  /** The player somebody opened this window for. */
  function focusedCard(s: State): HTMLElement | null {
    if (!focused || same(focused, host.self())) return null;
    const is = (p: PersonWire): boolean => same(p.address, focused);
    const friend = s.friends.find(is);
    if (friend) return section(t("friends.status.friend"), [friendRow(friend)]);
    const asking = s.incoming.find(is);
    const asked = s.outgoing.find(is);
    const p = asking ?? asked ?? people?.find(is) ?? { address: focused, name: walletDisplayName(compact(focused)) };
    const buttons = asking ? answerButtons(asking) : asked ? [takeBackButton(asked)] : [addButton(p)];
    return el("section", "cwf__section cwf__focused", el("ul", "cwf__list", row(p, asking ? t("friends.request", { name: p.name }) : asked ? t("friends.sent") : "", buttons)));
  }

  function invitesSection(s: State): HTMLElement[] {
    return s.invites.map((i) =>
      el(
        "section",
        "cwf__section cwf__party",
        el("p", "cwf__hint", t("friends.invite", { name: i.from.name })),
        s.party ? el("p", "cwf__hint cw-muted", t("friends.invite.leaves")) : null,
        el(
          "div",
          "cwf__actions",
          button(`join:${i.id}`, t("friends.invite.join"), () => send({ type: "friendsInviteAccept", id: i.id }), { kind: "primary" }),
          button(`pass:${i.id}`, t("friends.invite.no"), () => send({ type: "friendsInviteDecline", id: i.id }))
        )
      )
    );
  }

  function friendsTab(s: State): Child[] {
    const others = (list: readonly PersonWire[]): PersonWire[] => list.filter((p) => !focused || !same(p.address, focused));
    const friends = s.friends.filter((f) => !focused || !same(f.address, focused));
    return [
      focusedCard(s),
      ...invitesSection(s),
      s.party && partyBox(s.party),
      section(t("friends.requests"), others(s.incoming).map((p) => row(p, "", answerButtons(p)))),
      section(t("friends.list"), friends.map(friendRow)),
      s.friends.length === 0 && s.incoming.length === 0 && !focused
        ? el("div", "cwf__empty", el("p", "cw-muted", t("friends.empty")), button("find", t("friends.tab.find"), () => showTab("find"), { kind: "primary" }))
        : null,
      section(t("friends.sent"), others(s.outgoing).map((p) => row(p, "", [takeBackButton(p)]))),
    ];
  }

  function findTab(s: State): Child[] {
    if (!people) return [el("p", "cwf__empty cw-muted", t("friends.loading"))];
    const has = (list: readonly PersonWire[], p: PersonWire): boolean => list.some((v) => same(v.address, p.address));
    const rows = people.map((p) => {
      const friend = s.friends.find((f) => same(f.address, p.address));
      const buttons = friend
        ? [el("span", "cwf__tag cw-muted", t("friends.status.friend"))]
        : has(s.incoming, p)
          ? answerButtons(p)
          : has(s.outgoing, p)
            ? [el("span", "cwf__tag cw-muted", t("friends.asked"))]
            : [addButton(p)];
      return row(p, p.here ? t("friends.status.here") : (p.place ?? t("friends.status.online")), buttons);
    });
    return [section(t("friends.find.online"), rows) ?? el("p", "cwf__empty cw-muted", t("friends.find.nobody"))];
  }

  /** A row of choices, with a line about the chosen one. */
  function choices<V extends string>(name: string, heading: string, values: readonly V[], chosen: V, words: (v: V) => string, about: string, onPick: (v: V) => void): HTMLElement {
    const options = values.map((v) => {
      const radio = el("input", "");
      radio.type = "radio";
      radio.name = `cwf-${name}`;
      radio.checked = v === chosen;
      radio.dataset.k = `${name}:${v}`;
      radio.addEventListener("change", () => onPick(v));
      return el("label", "cw-choice", radio, el("span", "", words(v)));
    });
    return el(
      "fieldset",
      "cwf__section cwf__group",
      el("legend", "cwf__heading", heading),
      el("div", "cw-choices", ...options),
      about ? el("p", "cwf__hint cw-muted", about) : null
    );
  }

  function settingsTab({ settings }: State): Child[] {
    const set = (change: Partial<FriendsSettings>): void => {
      if (send({ type: "friendsSettings", ...change }) && state) state = { ...state, settings: { ...state.settings, ...change } };
      render();
    };
    const requests = el("input", "");
    requests.type = "checkbox";
    requests.checked = settings.requests;
    requests.dataset.k = "requests";
    requests.addEventListener("change", () => set({ requests: requests.checked }));
    return [
      choices("availability", t("friends.settings.availability"), ["open", "friends", "busy", "hidden"], settings.availability, (v) => t(`friends.settings.${v}`), t(`friends.settings.${settings.availability}.hint`), (availability) => set({ availability })),
      choices("arrivals", t("friends.settings.arrivals"), ["off", "favourites", "all"], settings.arrivals, (v) => t(`friends.settings.arrivals.${v}`), "", (arrivals) => set({ arrivals })),
      el("label", "cwf__check", requests, el("span", "", t("friends.settings.requests"))),
      el("p", "cwf__hint cw-muted", t("friends.settings.private")),
    ];
  }

  // Drawing.

  function render(focusKey?: string): void {
    if (root.hidden) return;
    const n = state?.incoming.length ?? 0;
    head.title.textContent = t("friends.title");
    prompts.setAttribute("aria-label", t("friends.prompts"));
    TABS.forEach((id, i) => {
      const b = tabButtons[i]!;
      b.textContent = t(`friends.tab.${id}`) + (id === "friends" && n > 0 ? ` (${n})` : "");
      b.setAttribute("aria-selected", String(tab === id));
      b.tabIndex = tab === id ? 0 : -1;
    });
    body.setAttribute("aria-labelledby", `cwf-tab-${tab}`);
    label.textContent = t("friends.find.address");
    addBtn.textContent = t("friends.find.add");
    form.hidden = tab !== "find";
    const active = document.activeElement as HTMLElement | null;
    const inside = !!active && content.contains(active);
    const key = focusKey ?? (inside ? active.dataset.k : undefined);
    const parts = !state ? [el("p", "cwf__empty cw-muted", t("friends.loading"))] : tab === "friends" ? friendsTab(state) : tab === "find" ? findTab(state) : settingsTab(state);
    content.replaceChildren(...parts.filter((c): c is Node | string => !!c));
    if (key === undefined && !inside) return;
    const again = [...content.querySelectorAll<HTMLElement>("[data-k]")].find((b) => b.dataset.k === key);
    // The button they pressed is gone: stay in the window instead of falling back to the game.
    (again ?? tabButtons[TABS.indexOf(tab)]!).focus({ preventScroll: true });
  }

  function ask(): void {
    host.send({ type: "friendsList" });
    if (tab === "find" || focused) host.send({ type: "friendsPeople" });
  }

  function showTab(next: Tab): void {
    tab = next;
    focused = "";
    expanded = "";
    removing = choosing = false;
    pages.first();
    render();
    tabButtons[TABS.indexOf(next)]!.focus({ preventScroll: true });
    if (next === "find") host.send({ type: "friendsPeople" });
  }

  function show(address: string): void {
    focused = address;
    tab = "friends";
    expanded = address;
    removing = choosing = false;
    if (root.hidden) {
      root.hidden = false;
      host.opened(close);
      refresh = setInterval(ask, REFRESH_MS);
      for (const id of [...cards.keys()]) if (id.startsWith("request:")) dropPrompt(id);
      showPrompts();
    }
    pages.first();
    render();
    ask();
  }

  function close(): void {
    if (root.hidden) return;
    root.hidden = true;
    if (refresh) clearInterval(refresh);
    refresh = null;
    people = null;
    focused = "";
    host.closed();
    showPrompts();
  }

  // Cards over the game. They only ask; nothing happens until a button is pressed.

  type Prompt = { card: HTMLElement; timer: ReturnType<typeof setTimeout> };
  const cards = new Map<string, Prompt>();
  /** The window asks the same things, so the cards wait until it is closed. */
  const showPrompts = (): void => prompts.replaceChildren(...(root.hidden ? [...cards.values()].map((p) => p.card) : []));

  function dropPrompt(id: string): void {
    const p = cards.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    p.card.remove();
    cards.delete(id);
  }

  function prompt(id: string, text: string, note: string, ms: number, yes: [string, () => void], no: [string, () => void]): void {
    dropPrompt(id);
    const answer = ([words, run]: [string, () => void], kind?: "primary"): HTMLButtonElement =>
      button("", words, () => {
        dropPrompt(id);
        run();
      }, kind ? { kind } : {});
    const card = el(
      "div",
      "cwf-prompt",
      el("p", "cwf-prompt__text", text),
      note ? el("p", "cwf-prompt__note cw-muted", note) : null,
      el("div", "cwf__actions", answer(yes, "primary"), answer(no))
    );
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", text);
    cards.set(id, { card, timer: setTimeout(() => dropPrompt(id), ms) });
    showPrompts();
  }

  const meetKey = (destination: string, place: string): string => `${destination}:${place}`;

  function syncPrompts(s: State): void {
    for (const id of [...cards.keys()]) {
      const kind = id.slice(0, id.indexOf(":"));
      const rest = id.slice(kind.length + 1);
      if (kind === "invite" && !s.invites.some((i) => i.id === rest)) dropPrompt(id);
      if (kind === "request" && !s.incoming.some((p) => compact(p.address) === rest)) dropPrompt(id);
      if (kind === "meet" && (!s.party?.canTravel || rest !== meetKey(s.party.destination, s.party.place ?? ""))) dropPrompt(id);
    }
    for (const i of s.invites) {
      if (cards.has(`invite:${i.id}`)) continue;
      prompt(
        `invite:${i.id}`,
        t("friends.invite", { name: i.from.name }),
        s.party ? t("friends.invite.leaves") : "",
        i.expiresInMs,
        [t("friends.invite.join"), () => send({ type: "friendsInviteAccept", id: i.id })],
        [t("friends.invite.no"), () => send({ type: "friendsInviteDecline", id: i.id })]
      );
    }
  }

  function receive(msg: ServerMessage): void {
    switch (msg.type) {
      case "friendsState":
        state = msg;
        syncPrompts(msg);
        render();
        break;
      case "friendsPeople":
        people = msg.people;
        render();
        break;
      case "friendsNotice":
        host.toast(t(msg.key, { name: msg.name ?? "" }));
        break;
      case "friendsArrival":
        host.toast(t("friends.arrived", { name: msg.friend.name }));
        break;
      case "friendsRequest":
        if (!root.hidden) break;
        prompt(
          `request:${compact(msg.from.address)}`,
          t("friends.request", { name: msg.from.name }),
          "",
          REQUEST_CARD_MS,
          [t("friends.accept"), () => act("friendsAccept", msg.from)],
          [t("friends.later"), () => {}]
        );
        break;
      case "friendsMeet":
        prompt(
          `meet:${meetKey(msg.destination, msg.place)}`,
          t("friends.meet", { name: msg.leader.name, place: msg.place }),
          "",
          msg.expiresInMs,
          [t("friends.meet.go"), () => travel(msg.place, msg.destination)],
          [t("friends.meet.stay"), () => {}]
        );
        break;
    }
  }

  function reset(): void {
    close();
    state = null;
    for (const id of [...cards.keys()]) dropPrompt(id);
  }

  // Events.

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const address = input.value.trim();
    if (address && send({ type: "friendsAdd", address })) input.value = "";
  });
  tabs.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    showTab(TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!);
  });
  const unsubscribe = getSharedTranslator().subscribe(() => render());

  return {
    open: () => show(""),
    openPlayer: show,
    close,
    receive,
    reset,
    dispose() {
      unsubscribe();
      reset();
      pages.destroy();
      root.remove();
      prompts.remove();
    },
  };
}
