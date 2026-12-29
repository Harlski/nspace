/** My home and other players' front doors: windows, cards and the displays in the room. Server: `connected/homes.ts`. */
import { getSharedTranslator, t } from "@nspace/i18n";
import { localizedAchievementTitle } from "../achievements/localized.js";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import type { ServerMessage } from "../net/ws.js";
import { notes } from "../ui/notes.js";
import { gameWindow } from "../ui/window.js";
import { HomeDisplays } from "./homesDisplay.js";
import { drawScene } from "./homesScene.js";
import type {
  HomeDisplayKind,
  HomeDoor,
  HomeFurnitureId,
  HomeHereWire,
  HomeLayoutId,
  HomeNoteWire,
  HomePaletteId,
  HomeScene,
  HomeSouvenir,
  HomeTrophy,
  HomesMessage,
  MyHomeWire,
} from "./homesTypes.js";
import type { WorldController, WorldHost } from "./shared.js";
import "./homes.css";

export type { HomesMessage } from "./homesTypes.js";

/** What can be opened from the first page of My home. */
const PARTS = ["furniture", "walls", "photos", "book", "door", "move"] as const;
type Tab = "home" | (typeof PARTS)[number];
const DOORS: readonly HomeDoor[] = ["friends", "friendsIn", "everyone", "closed"];
const WALLS: readonly HomeDisplayKind[] = ["photo", "trophies", "souvenirs", "book"];
const NOTE_MAX = 140;
const NAME_MAX = 48;
const PHOTO_BACKGROUND = "#1c2c4a";
/** Colours that stand for a palette: wall, soft furniture, accent, floor. */
const SWATCHES: Record<HomePaletteId, readonly string[]> = {
  sunny: ["#f2dfc0", "#e07a5f", "#f2b134", "#c99a6b"],
  sea: ["#dcebf2", "#4a90b8", "#f3c969", "#d9c7a5"],
  forest: ["#b08a62", "#6f8f4e", "#d98e3b", "#3f7d44"],
  night: ["#4a4f8c", "#8d6bb8", "#ff8fa3", "#e9b213"],
};

/** `mine`: my home. `door`: somebody's front door. `visit`: the home I am in. */
type View = { kind: "mine" } | { kind: "door"; address: string } | { kind: "visit" };
type Card = Extract<HomesMessage, { op: "card" }>;
type Book = Extract<HomesMessage, { op: "book" }>;
type Doorbell = { kind: "knock" | "waiting" | "open"; address: string; name: string; until: number };

const compact = (address: string): string => address.replace(/\s+/g, "").toUpperCase();
const same = (a: string, b: string): boolean => compact(a) === compact(b);

type PictureSize = { width: number; height: number; background?: string; owner?: string };
type Child = Node | string | null | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
}

export function createHomes(host: WorldHost): WorldController & { openPlayer(address: string): void } {
  let view: View | null = null;
  let tab: Tab = "home";
  let me: MyHomeWire | null = null;
  let here: HomeHereWire | null = null;
  let card: Card | null = null;
  let book: Book | null = null;
  let bells: Doorbell[] = [];
  /** Looking at the starter homes although there is a home already. */
  let building = false;
  /** What a second press confirms, e.g. deleting a photo. */
  let sure = "";
  let layout: HomeLayoutId = "cabin";
  let palette: HomePaletteId | null = null;
  let turn = 0;
  let name = "";
  let note = "";
  let sent = false;
  let ticker: ReturnType<typeof setInterval> | null = null;
  /** Photo whose buttons are shown. */
  let picked: number | null = null;
  const scenes = new Map<string, HomeScene>();
  const asked = new Set<string>();
  const faces = new Map<string, HTMLImageElement>();
  /** Pictures in the window that may still wait for their scene. */
  /** Buttons below the window, set while it is drawn. */
  let footer: Child[] = [];
  const pictures = new WeakMap<HTMLCanvasElement, { key: string; size: PictureSize }>();

  // --- Frame ----------------------------------------------------------------------------------------

  const { root, panel: dialog, head, body: panel, foot, pages } = gameWindow({ parent: host.parent, id: "homes", className: "cwh", onClose: () => close(), onBack: stepBack });
  dialog.tabIndex = -1;

  /** From a part of my home to its first page. */
  function stepBack(): boolean {
    if (view?.kind !== "mine" || !me?.home || (tab === "home" && !building)) return false;
    if (building) building = false;
    else tab = "home";
    sure = "";
    picked = null;
    render();
    pages.first();
    return true;
  }

  const bar = el("div", "cwh-bar");
  bar.hidden = true;
  const cards = el("div", "cwh-cards");
  cards.setAttribute("role", "region");
  cards.setAttribute("aria-live", "polite");
  notes(host.parent).append(bar);
  (host.notices ?? host.parent).append(cards);
  for (const box of [bar, cards, root]) {
    for (const ev of ["pointerdown", "pointerup", "wheel"]) box.addEventListener(ev, (e) => e.stopPropagation());
  }

  const displays = new HomeDisplays(host.game, (kind) => {
    if (!here || view) return;
    if (!here.mine) return show({ kind: "visit" });
    tab = kind === "book" ? "book" : kind === "photo" ? "photos" : "walls";
    show({ kind: "mine" });
  });

  function send(a: string, rest: Record<string, unknown> = {}): boolean {
    if (host.send({ type: "homes", a, ...rest })) return true;
    host.toast(t("homes.offline"));
    return false;
  }

  // --- Pieces ---------------------------------------------------------------------------------------

  /** `key` keeps the focus where it is when the window is drawn again. */
  function btn(text: string, run: () => void, o: { kind?: "primary" | "danger"; key?: string; off?: boolean; label?: string } = {}): HTMLButtonElement {
    const b = el("button", `cw-btn${o.kind ? ` cw-btn--${o.kind}` : ""}`, text);
    b.type = "button";
    b.disabled = o.off ?? false;
    b.dataset.key = o.key ?? text;
    if (o.label) b.setAttribute("aria-label", o.label);
    b.addEventListener("click", run);
    return b;
  }

  /** Asks once more before something is gone. */
  function sureBtn(text: string, id: string, run: () => void, label?: string): HTMLButtonElement {
    const armed = sure === id;
    return btn(
      armed ? t("homes.sure") : text,
      () => {
        sure = armed ? "" : id;
        if (armed) run();
        render();
      },
      { kind: "danger", key: id, label: armed ? undefined : label }
    );
  }

  function face(address: string): HTMLImageElement {
    const key = compact(address);
    const img = el("img", "cwh__face");
    img.alt = "";
    void faceImage(key).then((f) => (img.src = f.src));
    return img;
  }

  async function faceImage(address: string): Promise<HTMLImageElement> {
    const key = compact(address);
    const known = faces.get(key);
    if (known) return known;
    const img = new Image();
    img.src = await identiconDataUrl(key);
    await img.decode?.().catch(() => undefined);
    faces.set(key, img);
    return img;
  }

  const section = (heading: string, ...children: Child[]): HTMLElement =>
    el("section", "cwh__section", el("h3", "cwh__heading", heading), ...children);
  const hint = (text: string): HTMLElement => el("p", "cwh__hint cw-muted", text);
  const actions = (...children: Child[]): HTMLElement => el("div", "cwh__actions", ...children);

  function person(p: { address: string; name: string }, ...buttons: Child[]): HTMLElement {
    return el("li", "cwh__row", face(p.address), el("span", "cwh__name", p.name), el("span", "cwh__buttons", ...buttons));
  }

  function picture(key: string, label: string, o: PictureSize): HTMLCanvasElement {
    const c = el("canvas", "cwh__picture");
    c.style.aspectRatio = `${o.width} / ${o.height}`;
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", label);
    pictures.set(c, { key, size: o });
    const scene = scenes.get(key);
    if (scene) paint(c, scene, o);
    else if (!asked.has(key) && host.send({ type: "homes", a: "scene", key })) asked.add(key);
    return c;
  }

  function paint(c: HTMLCanvasElement, scene: HomeScene, o: PictureSize): void {
    const me = o.owner && scene.me ? (faces.get(compact(o.owner)) ?? null) : null;
    drawScene(c, scene, { ...o, me });
    if (o.owner && scene.me && !me) {
      void faceImage(o.owner).then((img) => c.isConnected && drawScene(c, scene, { ...o, me: img }));
    }
  }

  /** One of several pictures or colours. */
  function choice(group: string, checked: boolean, label: string, run: () => void, ...children: Child[]): HTMLElement {
    const b = el("button", "cwh__choice", ...children);
    b.type = "button";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(checked));
    b.setAttribute("aria-label", label);
    b.dataset.key = `${group}:${label}`;
    b.addEventListener("click", run);
    return b;
  }

  function radios(label: string, className: string, ...children: Child[]): HTMLElement {
    const g = el("div", className, ...children);
    g.setAttribute("role", "radiogroup");
    g.setAttribute("aria-label", label);
    g.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      const all = [...g.querySelectorAll<HTMLElement>("[role=radio], input[type=radio]")];
      const at = all.indexOf(document.activeElement as HTMLElement);
      if (!step || at < 0 || all[at] instanceof HTMLInputElement) return;
      e.preventDefault();
      const next = all[(at + step + all.length) % all.length]!;
      next.focus();
      next.click();
    });
    return g;
  }

  function check(on: boolean, label: string, sub: string, key: string, run: (on: boolean) => void): HTMLElement {
    const input = el("input", "");
    input.type = "checkbox";
    input.checked = on;
    input.dataset.key = key;
    input.addEventListener("change", () => run(input.checked));
    return el("label", "cwh__check", input, el("span", "", el("b", "", label), sub && el("small", "cw-muted", sub)));
  }

  /** A few choices with a line about the chosen one. */
  function options<V extends string>(label: string, name: string, values: readonly V[], chosen: V, words: (v: V) => string, about: string, run: (v: V) => void): HTMLElement {
    const box = el("div", "cw-choices cw-choices--two", ...values.map((v) => {
      const input = el("input", "");
      input.type = "radio";
      input.name = `cwh-${name}`;
      input.checked = v === chosen;
      input.dataset.key = `${name}:${v}`;
      input.addEventListener("change", () => run(v));
      return el("label", "cw-choice", input, el("span", "", words(v)));
    }));
    box.setAttribute("role", "radiogroup");
    box.setAttribute("aria-label", label);
    return section(label, box, hint(about));
  }

  const colours = (): HomePaletteId => palette ?? me?.home?.palette ?? "sunny";

  function palettes(ids: readonly HomePaletteId[]): HTMLElement {
    return radios(
      t("homes.colours"),
      "cwh__palettes",
      ...ids.map((id) =>
        choice(
          "palette",
          colours() === id,
          t(`homes.palette.${id}`),
          () => {
            palette = id;
            render();
          },
          el("span", "cwh__swatch", ...SWATCHES[id].map((c) => {
            const i = el("i", "");
            i.style.background = c;
            return i;
          })),
          el("span", "", t(`homes.palette.${id}`))
        )
      )
    );
  }

  // --- My home: icons for its parts, all drawn with lines ---
  const PART_ICONS: Record<(typeof PARTS)[number], string> = {
    furniture: "M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 17v2M18 17v2",
    walls: "M4 4h16v12H4zM8 20h8M12 16v4M8 12l3-4 2 2.500 1.500-1.500L17 12",
    photos: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7",
    book: "M12 6.500C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13",
    door: "M6 21V4h12v17M3 21h18M14.500 12.500v.1",
    move: "M4 8h13m-3-3 3 3-3 3M20 16H7m3-3-3 3 3 3",
  };
  function partIcon(id: (typeof PARTS)[number]): SVGSVGElement {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", PART_ICONS[id]);
    svg.append(path);
    return svg;
  }

  // --- My home --------------------------------------------------------------------------------------

  function setup(m: MyHomeWire): Child[] {
    const others = m.rooms.filter((r) => r.id !== m.home?.roomId);
    const nameInput = el("input", "gw__input cwh__input");
    nameInput.value = name;
    nameInput.placeholder = t("homes.namePlaceholder");
    nameInput.maxLength = NAME_MAX;
    nameInput.dataset.key = "name";
    nameInput.setAttribute("aria-label", t("homes.name"));
    nameInput.addEventListener("input", () => (name = nameInput.value));
    if (m.canCreate) {
      footer = [
        btn(
          t("homes.moveIn"),
          () => {
            sent = send("create", { layout, palette: colours(), name: name.trim() || t("homes.namePlaceholder") });
            // The game may hold it back, e.g. during a round of tag.
            setTimeout(() => sent && ((sent = false), render()), 4000);
            render();
          },
          { kind: "primary", off: sent }
        ),
      ];
    }
    return [
      m.canCreate
        ? section(
            t("homes.pickLook"),
            radios(
              t("homes.pickLook"),
              "cwh__looks",
              ...m.layouts.map((id) =>
                choice(
                  "layout",
                  layout === id,
                  t(`homes.layout.${id}`),
                  () => {
                    layout = id;
                    render();
                  },
                  picture(`look:${id}:${colours()}`, "", { width: 300, height: 210 }),
                  el("b", "", t(`homes.layout.${id}`))
                )
              )
            ),
            hint(t(`homes.layout.${layout}Sub`)),
            palettes(m.palettes),
            nameInput,
            hint(t("homes.pickLookHint"))
          )
        : hint(t("homes.roomsFull", { n: m.rooms.length })),
      others.length > 0 && section(t("homes.useRoom"), hint(t("homes.useRoomHint")), roomList(others)),
    ];
  }

  function roomList(rooms: MyHomeWire["rooms"]): HTMLElement {
    return el(
      "ul",
      "cwh__list",
      ...rooms.map((r) =>
        el(
          "li",
          "cwh__row",
          el("span", "cwh__name", r.name),
          el(
            "span",
            "cwh__buttons",
            r.knockOnly &&
              btn(t("homes.openCode"), () => send("code", { roomId: r.id, open: true }), {
                key: `code:${r.id}`,
                label: t("homes.openCodeLabel", { room: r.name }),
              }),
            btn(t("homes.makeHome"), () => send("use", { roomId: r.id }) && ((building = false), render()), {
              key: `use:${r.id}`,
              label: t("homes.makeHomeLabel", { room: r.name }),
            })
          )
        )
      )
    );
  }

  function homeTab(m: MyHomeWire, home: NonNullable<MyHomeWire["home"]>): Child[] {
    footer = [home.here ? null : btn(t("homes.goHome"), () => send("go") && close(), { kind: "primary" })];
    const movable = m.canCreate || m.rooms.some((r) => r.id !== home.roomId);
    return [
      el(
        "p",
        "cwh__facts",
        home.here && el("b", "cwh__tag", t("homes.youAreHome")),
        t("homes.facts", { visitors: home.visitors, notes: home.notes })
      ),
      el("div", "cwh__parts", ...PARTS.filter((id) => id !== "move" || movable).map((id) => {
        const b = btn(t(id === "move" ? "homes.moveHome" : `homes.tab.${id}`), () => {
          tab = id;
          sure = "";
          picked = null;
          if (id === "book") send("book", { address: host.self() });
          render();
          pages.first();
        }, { key: `tab:${id}` });
        b.prepend(partIcon(id));
        b.classList.add("cwh__part");
        return b;
      })),
      home.guests.length > 0 && section(
        t("homes.guests"),
        el(
          "ul",
          "cwh__list",
          ...home.guests.map((g) =>
            person(
              g,
              sureBtn(t("homes.showOut"), `out:${g.address}`, () => send("showOut", { address: g.address })),
              sureBtn(t("homes.block"), `block:${g.address}`, () => send("block", { address: g.address, on: true }))
            )
          )
        )
      ),
      home.here && !home.guests.length && hint(t("homes.noGuests")),
      home.here && hint(t("homes.buildHint")),
    ];
  }

  function moveTab(m: MyHomeWire, home: NonNullable<MyHomeWire["home"]>): Child[] {
    const others = m.rooms.filter((r) => r.id !== home.roomId);
    if (m.canCreate) footer = [btn(t("homes.buildAnother"), () => ((building = true), (sent = false), render(), pages.first()))];
    return [others.length > 0 ? hint(t("homes.useRoomHint")) : hint(t("homes.pickLookHint")), others.length > 0 && roomList(others)];
  }

  function doorTab(m: MyHomeWire, home: NonNullable<MyHomeWire["home"]>): Child[] {
    // Without friends a door for them is only shown to whoever has one.
    const doors = DOORS.filter((d) => d === home.door || !d.startsWith("friends") || host.friendsOpen?.() !== false);
    return [
      home.isPublic && el("p", "cwh__warn", t("homes.publicHint")),
      options(t("homes.whoKnocks"), "door", doors, home.door, (d) => t(`homes.door.${d}`), t(`homes.door.${home.door}Sub`), (door) => send("door", { door })),
      section(
        t("homes.code"),
        check(home.codeOpen, t("homes.codeOpen"), t("homes.codeOpenSub"), "codeOpen", (open) =>
          send("code", { roomId: home.roomId, open })
        )
      ),
      m.blocked.length > 0 &&
        section(
          t("homes.blocked"),
          el(
            "ul",
            "cwh__list",
            ...m.blocked.map((b) =>
              person(b, btn(t("homes.unblock"), () => send("block", { address: b.address, on: false }), { key: `un:${b.address}` }))
            )
          )
        ),
    ];
  }

  function picker<T extends { id: string }>(
    kind: "trophies" | "souvenirs",
    list: { all: T[]; chosen: string[]; auto: boolean; max: number },
    label: (x: T) => string,
    icon: (x: T) => string
  ): Child[] {
    if (!list.all.length) return [hint(t(`homes.${kind}.none`))];
    const save = (ids: string[] | null): void => void send("pins", { kind, ids });
    return [
      check(list.auto, t(`homes.${kind}.auto`), "", `${kind}:auto`, (on) => save(on ? null : list.chosen)),
      el(
        "div",
        "cwh__pins",
        ...list.all.map((x) => {
          const on = list.chosen.includes(x.id);
          const b = el("button", "cwh__pin", el("i", "", icon(x)), label(x));
          b.type = "button";
          b.dataset.key = `pin:${x.id}`;
          b.setAttribute("aria-pressed", String(on));
          b.disabled = !on && !list.auto && list.chosen.length >= list.max;
          b.addEventListener("click", () => {
            const now = list.auto ? [] : list.chosen;
            save(on && !list.auto ? now.filter((id) => id !== x.id) : [...now, x.id]);
          });
          return b;
        })
      ),
      hint(t("homes.pickUpTo", { n: list.max })),
    ];
  }

  const medal = (x: HomeTrophy): string => (x.points >= 50 ? "🏆" : x.points >= 25 ? "🥈" : "🥉");
  const trophyName = (x: HomeTrophy): string => localizedAchievementTitle(x.id, x.title);
  const souvenirName = (x: HomeSouvenir): string => (x.kind === "key" ? t("homes.key", { name: x.name }) : x.name);
  const souvenirIcon = (x: HomeSouvenir): string => (x.kind === "key" ? "🗝️" : "💎");

  function wallsTab(m: MyHomeWire, home: NonNullable<MyHomeWire["home"]>): Child[] {
    return [
      section(
        t("homes.places"),
        hint(home.here ? t("homes.placesHint") : t("homes.placesAway")),
        el(
          "ul",
          "cwh__list",
          ...WALLS.map((kind) => {
            const up = home.displays[kind] !== undefined;
            const act = (what: string): void => void send("display", { kind, do: what });
            const what = t(`homes.wall.${kind}`);
            const labelled = (k: string): { key: string; off: boolean; label: string } => ({
              key: `${k}:${kind}`,
              off: !home.here,
              label: `${what}: ${t(`homes.${k}`)}`,
            });
            return el(
              "li",
              "cwh__row",
              el("span", "cwh__name", what),
              el(
                "span",
                "cwh__buttons",
                up && btn(t("homes.turn"), () => act("turn"), labelled("turn")),
                up && btn(t("homes.takeDown"), () => act("off"), labelled("takeDown")),
                btn(t("homes.putHere"), () => act("here"), labelled("putHere"))
              )
            );
          })
        )
      ),
      section(t("homes.wall.trophies"), ...picker("trophies", m.trophies, trophyName, medal)),
      section(t("homes.wall.souvenirs"), ...picker("souvenirs", m.souvenirs, souvenirName, souvenirIcon)),
    ];
  }

  function furnitureTab(m: MyHomeWire, home: NonNullable<MyHomeWire["home"]>): Child[] {
    footer = [
      btn(t("homes.facing", { side: t(`homes.side.${turn}`) }), () => ((turn = (turn + 1) % 4), render()), { key: "turn" }),
      btn(t("homes.undo"), () => send("undo"), { off: !home.here }),
    ];
    return [
      palettes(m.palettes),
      hint(home.here ? t("homes.furnitureHint") : t("homes.placesAway")),
      el(
        "div",
        "cwh__shop",
        ...m.furniture.map((id: HomeFurnitureId) => {
          const what = t(`homes.furniture.${id}`);
          const b = el("button", "cwh__choice", picture(`piece:${id}:${colours()}`, "", { width: 150, height: 110 }), el("span", "", what));
          b.type = "button";
          b.disabled = !home.here;
          b.dataset.key = `piece:${id}`;
          b.addEventListener("click", () => send("furnish", { piece: id, turn, palette: colours() }));
          return b;
        })
      ),
    ];
  }

  function photosTab(m: MyHomeWire, home: NonNullable<MyHomeWire["home"]>): Child[] {
    const chosen = m.photos.find((p) => p.id === picked);
    const up = !!chosen && home.photo === chosen.id;
    footer = chosen
      ? [
          sureBtn(t("homes.delete"), `photo:${chosen.id}`, () => send("dropPhoto", { id: chosen.id })),
          btn(up ? t("homes.takeDown") : t("homes.hang"), () => send("hang", { id: up ? null : chosen.id }), { key: `hang:${chosen.id}`, kind: "primary" }),
        ]
      : [btn(t("homes.takePhoto"), () => send("photo"), { kind: "primary", off: !m.canPhoto || m.photos.length >= m.photosMax })];
    return [
      hint(`${t(m.canPhoto ? "homes.photosHint" : "homes.photoNotHere")} ${t("homes.album", { n: m.photos.length, max: m.photosMax })}`),
      el(
        "div",
        "cwh__photos",
        ...m.photos.map((p) => {
          const b = el(
            "button",
            "cwh__choice cwh__photo",
            picture(`photo:${p.id}`, p.place, { width: 270, height: 180, background: PHOTO_BACKGROUND, owner: host.self() }),
            el("b", "", p.place),
            el("small", "cw-muted", home.photo === p.id ? t("homes.onWall") : day(p.at))
          );
          b.type = "button";
          b.dataset.key = `pick:${p.id}`;
          b.setAttribute("aria-pressed", String(p.id === picked));
          b.addEventListener("click", () => {
            picked = p.id === picked ? null : p.id;
            sure = "";
            render();
          });
          return b;
        })
      ),
    ];
  }

  const day = (at: number): string => new Intl.DateTimeFormat(getSharedTranslator().getLocale(), { dateStyle: "medium" }).format(at);

  function bookView(owner: string, mine: boolean): Child[] {
    const b = book && same(book.owner, owner) ? book : null;
    if (!b) return [hint(t("homes.loading"))];
    const area = el("textarea", "gw__input cwh__input");
    area.value = note;
    area.maxLength = NOTE_MAX;
    area.rows = 2;
    area.placeholder = t("homes.notePlaceholder");
    area.setAttribute("aria-label", t("homes.notePlaceholder"));
    area.dataset.key = "note";
    const left = el("span", "cw-muted", t("homes.charsLeft", { n: NOTE_MAX - note.length }));
    area.addEventListener("input", () => {
      note = area.value;
      left.textContent = t("homes.charsLeft", { n: NOTE_MAX - note.length });
    });
    return [
      mine &&
        check(b.open, t("homes.bookOpen"), t("homes.bookOpenSub"), "bookOpen", (open) => send("bookOpen", { open })),
      b.canSign
        ? el(
            "div",
            "cwh__sign",
            area,
            actions(btn(t("homes.signBook"), () => send("sign", { address: owner, text: note }), { kind: "primary" }), left)
          )
        : !mine && hint(t("homes.bookClosed")),
      b.notes.length
        ? el("ul", "cwh__notes", ...b.notes.map((n) => noteRow(owner, mine, n)))
        : hint(t(mine ? "homes.noNotesMine" : "homes.noNotes")),
    ];
  }

  function noteRow(owner: string, mine: boolean, n: HomeNoteWire): HTMLElement {
    const own = same(n.address, host.self());
    return el(
      "li",
      "cwh__note",
      face(n.address),
      el(
        "div",
        "",
        el("p", "", n.text),
        el("small", "cw-muted", `${n.name} · ${day(n.at)}`),
        n.canErase &&
          actions(
            sureBtn(t("homes.erase"), `erase:${n.id}`, () => send("erase", { address: owner, id: n.id })),
            mine && !own && sureBtn(t("homes.block"), `block:${n.id}`, () => send("block", { address: n.address, on: true }))
          )
      )
    );
  }

  // --- Other homes ----------------------------------------------------------------------------------

  function doorView(address: string): Child[] {
    const c = card && same(card.address, address) ? card : null;
    if (!c) return [hint(t("homes.loading"))];
    const { state } = c;
    const waiting = bells.some((b) => b.kind === "waiting" && same(b.address, address));
    const line = waiting ? "waiting" : state;
    return [
      el("div", "cwh__door", face(address), el("p", "", t(`homes.state.${line}`, { name: c.name }))),
      actions(
        waiting && btn(t("homes.stopWaiting"), () => stopWaiting(address)),
        !waiting && state === "knock" && btn(t("homes.knock"), () => send("knock", { address }), { kind: "primary" }),
        !waiting && state === "in" && btn(t("homes.goIn"), () => send("enter", { address }) && close(), { kind: "primary" }),
        state === "here" && btn(t("homes.lookAround"), () => show({ kind: "visit" }), { kind: "primary" })
      ),
      !waiting && state === "knock" && hint(t("homes.knockHint")),
    ];
  }

  function visitView(h: HomeHereWire): Child[] {
    const photo = h.photo;
    let shot: HTMLElement | null = null;
    if (photo) {
      const c = el("canvas", "cwh__picture");
      c.style.aspectRatio = "3 / 2";
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", photo.place);
      paint(c, photo.scene, { width: 450, height: 300, background: PHOTO_BACKGROUND, owner: h.owner });
      shot = el("figure", "cwh__photo cwh__photo--big", c, el("figcaption", "", el("b", "", photo.place)));
    }
    const list = (items: [string, string][]): HTMLElement =>
      el("ul", "cwh__things", ...items.map(([icon, text]) => el("li", "", el("i", "", icon), text)));
    return [
      shot,
      h.trophies.length > 0 && section(t("homes.wall.trophies"), list(h.trophies.map((x) => [medal(x), trophyName(x)]))),
      h.souvenirs.length > 0 &&
        section(t("homes.wall.souvenirs"), list(h.souvenirs.map((x) => [souvenirIcon(x), souvenirName(x)]))),
      section(t("homes.wall.book"), ...bookView(h.owner, h.mine)),
    ];
  }

  // --- Window ---------------------------------------------------------------------------------------

  function render(): void {
    if (!view) return;
    const active = document.activeElement as HTMLElement | null;
    const focus = active && dialog.contains(active) ? active.dataset.key : undefined;
    const caret = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement ? active.selectionStart : null;
    let body: Child[];
    footer = [];
    let heading = t("homes.title");
    const home = view.kind === "mine" ? me?.home : null;
    if (view.kind === "door") {
      heading = card && same(card.address, view.address) ? t("homes.of", { name: card.name }) : t("homes.front");
      body = doorView(view.address);
    } else if (view.kind === "visit") {
      if (!here) return close();
      heading = t("homes.of", { name: here.name });
      body = visitView(here);
    } else if (!me) {
      body = [hint(t("homes.loading"))];
    } else if (!home || building) {
      heading = t(home ? "homes.buildAnother" : "homes.first");
      body = setup(me);
    } else {
      heading = tab === "home" ? home.name : t(tab === "move" ? "homes.moveHome" : `homes.tab.${tab}`);
      body =
        tab === "home"
          ? homeTab(me, home)
          : tab === "door"
            ? doorTab(me, home)
            : tab === "walls"
              ? wallsTab(me, home)
              : tab === "furniture"
                ? furnitureTab(me, home)
                : tab === "photos"
                  ? photosTab(me, home)
                  : tab === "move"
                    ? moveTab(me, home)
                    : bookView(host.self(), true);
    }
    head.title.textContent = heading;
    head.back.hidden = !home || (tab === "home" && !building);
    panel.replaceChildren(...body.filter((c): c is Node | string => !!c));
    for (const old of [...foot.children]) if (old !== pages.bar) old.remove();
    foot.append(...footer.filter((c): c is Node | string => !!c));
    if (focus !== undefined) {
      const again = [...dialog.querySelectorAll<HTMLElement>("[data-key]")].find((x) => x.dataset.key === focus);
      (again ?? dialog).focus({ preventScroll: true });
      if (caret !== null && (again instanceof HTMLTextAreaElement || (again instanceof HTMLInputElement && again.type === "text"))) {
        again.setSelectionRange(caret, caret);
      }
    }
  }

  function show(next: View): void {
    const opening = view === null;
    view = next;
    sure = "";
    building = false;
    sent = false;
    picked = null;
    pages.first();
    if (opening) {
      host.opened(close);
      root.hidden = false;
    }
    if (next.kind === "mine") {
      send("state");
      if (tab === "book") send("book", { address: host.self() });
    } else if (next.kind === "door") {
      card = null;
      send("card", { address: next.address });
    } else if (here) send("book", { address: here.owner });
    render();
    renderCards();
  }

  function close(): void {
    if (!view) return;
    view = null;
    root.hidden = true;
    panel.replaceChildren();
    renderCards();
    host.closed();
  }

  // --- In the room ----------------------------------------------------------------------------------

  function renderBar(): void {
    bar.hidden = !here;
    if (!here) return void bar.replaceChildren();
    const { mine, owner, name: whose } = here;
    const main = btn(mine ? t("homes.title") : t("homes.of", { name: whose }), () => {
      tab = "home";
      show(mine ? { kind: "mine" } : { kind: "visit" });
    });
    main.replaceChildren(mine ? "🏠" : face(owner), el("span", "cwh-bar__name", main.textContent ?? ""));
    main.className = "cwh-bar__main";
    const guestbook = btn(`📖 ${here.notes}`, () => {
      tab = "book";
      show(mine ? { kind: "mine" } : { kind: "visit" });
    }, { label: t("homes.wall.book") });
    guestbook.className = "cwh-bar__book";
    bar.replaceChildren(main, guestbook);
  }

  function ring(b: Omit<Doorbell, "until">, msLeft: number): void {
    bells = bells.filter((x) => !(same(x.address, b.address) && (x.kind === "knock") === (b.kind === "knock")));
    if (msLeft > 0) bells.push({ ...b, until: performance.now() + msLeft });
    renderCards();
  }

  function stopWaiting(address: string): void {
    send("cancel", { address });
    bells = bells.filter((b) => b.kind === "knock" || !same(b.address, address));
    renderCards();
    render();
  }

  /** The window at that door says it already. */
  const inWindow = (b: Doorbell): boolean => b.kind !== "knock" && view?.kind === "door" && same(view.address, b.address);

  function renderCards(): void {
    cards.replaceChildren(
      ...bells.filter((b) => !inWindow(b)).map((b) => {
        const drop = (): void => {
          bells = bells.filter((x) => x !== b);
          renderCards();
        };
        const answer = (open: boolean) => () => send("answer", { address: b.address, open }) && drop();
        const c = el(
          "div",
          "cwh-card",
          el("div", "cwh__door", face(b.address), el("p", "", t(`homes.card.${b.kind}`, { name: b.name }))),
          b.kind === "knock"
            ? actions(
                btn(t("homes.letIn"), answer(true), { kind: "primary" }),
                btn(t("homes.notNow"), answer(false)),
                me?.home && !me.home.here
                  ? btn(t("homes.letInAndGo"), () => {
                      answer(true)();
                      send("go");
                    })
                  : null
              )
            : b.kind === "open"
              ? actions(btn(t("homes.goIn"), () => send("enter", { address: b.address }) && (drop(), close()), { kind: "primary" }), btn(t("homes.later"), drop))
              : actions(btn(t("homes.stopWaiting"), () => stopWaiting(b.address))),
          el("i", "cwh-card__time")
        );
        c.dataset.until = String(b.until);
        return c;
      })
    );
    tick();
    if (bells.length && !ticker) ticker = setInterval(tick, 500);
  }

  function tick(): void {
    const now = performance.now();
    const over = bells.filter((b) => b.until <= now);
    if (over.length) {
      bells = bells.filter((b) => b.until > now);
      renderCards();
      render();
      return;
    }
    for (const c of cards.children) {
      const left = (Number((c as HTMLElement).dataset.until) - now) / 1000;
      (c as HTMLElement).style.setProperty("--left", String(Math.max(0, Math.min(1, left / 60))));
    }
    if (!bells.length && ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function receive(raw: ServerMessage): void {
    const msg = raw as unknown as HomesMessage | { type: "welcome" };
    if (msg.type === "welcome") {
      // Also after a reconnect: what was asked before may never have arrived.
      asked.clear();
      const waiting = bells.find((b) => b.kind === "waiting");
      if (waiting) host.send({ type: "homes", a: "card", address: waiting.address });
      if (view?.kind === "mine") host.send({ type: "homes", a: "state" });
      return;
    }
    if (msg.type !== "homes") return;
    switch (msg.op) {
      case "state":
        if (msg.me.home?.roomId !== me?.home?.roomId) building = false;
        me = msg.me;
        sent = false;
        for (const k of msg.me.knocks) ring({ kind: "knock", ...k }, k.msLeft);
        break;
      case "scene":
        scenes.set(msg.key, msg.scene);
        for (const c of panel.querySelectorAll("canvas")) {
          const p = pictures.get(c);
          if (p?.key === msg.key) paint(c, msg.scene, p.size);
        }
        return;
      case "here": {
        here = msg.home;
        const now = here;
        displays.show(now, now ? (faces.get(compact(now.owner)) ?? null) : null);
        if (now?.photo?.scene.me && !faces.has(compact(now.owner))) {
          void faceImage(now.owner).then((img) => here === now && displays.show(now, img));
        }
        renderBar();
        break;
      }
      case "book":
        book = msg;
        break;
      case "card": {
        card = msg;
        const waiting = bells.find((b) => b.kind === "waiting" && same(b.address, msg.address));
        if (msg.waitingMs > 0) ring({ kind: "waiting", address: msg.address, name: msg.name }, msg.waitingMs);
        else if (waiting) ring(waiting, 0);
        if (msg.show) {
          show({ kind: "door", address: msg.address });
          card = msg;
        }
        break;
      }
      case "knock":
        if (!me) host.send({ type: "homes", a: "state" });
        ring({ kind: "knock", address: msg.address, name: msg.name }, msg.msLeft);
        break;
      case "knockOver":
        ring({ kind: "knock", address: msg.address, name: "" }, 0);
        break;
      case "waiting":
        ring({ kind: "waiting", address: msg.address, name: msg.name }, msg.msLeft);
        break;
      case "answer":
        ring({ kind: "open", address: msg.address, name: msg.name }, msg.open ? msg.msLeft : 0);
        if (!msg.open) host.toast(t("homes.noAnswer", { name: msg.name }));
        if (view?.kind === "door" && same(view.address, msg.address)) send("card", { address: msg.address });
        break;
      case "notice":
        sent = false;
        if (msg.key === "noteThanks") note = "";
        // Pictures that were asked for too quickly are asked for again.
        if (msg.key === "tooFast") for (const k of [...asked]) if (!scenes.has(k)) asked.delete(k);
        host.toast(t(`homes.notice.${msg.key}`));
        if (msg.key === "ready") close();
        break;
    }
    render();
  }

  return {
    open() {
      tab = "home";
      show({ kind: "mine" });
    },
    openPlayer(address: string) {
      if (same(address, host.self())) {
        tab = "home";
        show({ kind: "mine" });
      } else show({ kind: "door", address });
    },
    close,
    receive,
    reset() {
      close();
      me = card = book = null;
      bells = [];
      renderCards();
      receive({ type: "homes", op: "here", home: null });
    },
    dispose() {
      close();
      if (ticker) clearInterval(ticker);
      ticker = null;
      displays.dispose();
      pages.destroy();
      for (const box of [bar, cards, root]) box.remove();
    },
  };
}
