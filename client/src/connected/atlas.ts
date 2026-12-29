/**
 * The world map window: every public room as an island, who is there and what is going on.
 *
 * The map itself is one 2D canvas. The list holds the same islands as real buttons, so the map can be
 * used without seeing or dragging it. On a large screen the map is on the left, and the list or the
 * chosen room beside it. On a phone they are steps of one window, and below the map a line says which
 * island is chosen. Pictures of rooms: `atlasPreviews.ts`.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import type { ServerMessage } from "../net/ws.js";
import { isMobilePlayHostDocument } from "../ui/pseudoFullscreen.js";
import { CLOSE_ICON, gameWindow } from "../ui/window.js";
import { drawAtlas, islandAt, roomColor, type Scene, type Shown } from "./atlasDraw.js";
import {
  boxOf, CORE_REGION, fitCamera, holdCamera, neighbour, placeOf, routesOf, toMap, zoomAt,
  type Box, type Camera, type Place, type Point, type Route, type Size,
} from "./atlasLayout.js";
import type { AtlasPreviews } from "./atlasPreviews.js";
import type { AtlasActivity, AtlasLiveRoom, AtlasMessage, AtlasRoom } from "./atlasTypes.js";
import type { WorldController, WorldHost } from "./shared.js";
import "./atlas.css";

export type { AtlasMessage } from "./atlasTypes.js";

/** What the window shows on a phone. On a large screen the map is always there. */
type Step = "map" | "list" | "room";
type Filter = "all" | "people" | "games" | "fresh" | "unexplored" | "saved";
const FILTERS: readonly Filter[] = ["all", "people", "games", "fresh", "unexplored", "saved"];
/** Named regions; the ones farther out share a name and get a number. */
const NAMED_REGIONS = 18;
const FRESH_MS = 3 * 86_400_000;
const ANSWER_MS = 8_000;
const GLIDE_MS = 420;
/** The rings on the water need no more than this. */
const BEAT_FRAME_MS = 50;
const BEAT_MS = 2_600;
/** From this scale on an island is large enough for its real picture. */
const PICTURE_SCALE = 0.24;
/** From this width on, the map and the list are next to each other. */
const WIDE_PX = 900;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

const SVG = (path: string): string =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const ICONS = {
  plus: SVG('<path d="M12 5v14M5 12h14"/>'),
  minus: SVG('<path d="M5 12h14"/>'),
  fit: SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  here: SVG('<path d="M12 21s-7-6.4-7-11a7 7 0 0 1 14 0c0 4.6-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  list: SVG('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
};

function iconButton(cls: string, icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = button(cls, "", onClick);
  b.innerHTML = icon;
  b.setAttribute("aria-label", label);
  b.title = label;
  return b;
}

const matchMedia = (q: string): boolean => window.matchMedia?.(q).matches ?? false;
const plain = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** "3 days ago" in the language of the game. */
export function ago(at: number, now: number, locale: string): string {
  const s = Math.max(0, (now - at) / 1000);
  const f = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (s < 3_600) return f.format(-Math.max(1, Math.round(s / 60)), "minute");
  if (s < 86_400) return f.format(-Math.round(s / 3_600), "hour");
  if (s < 86_400 * 45) return f.format(-Math.round(s / 86_400), "day");
  return f.format(-Math.round(s / (86_400 * 30.4)), "month");
}

export function regionName(region: number): string {
  if (region === CORE_REGION) return t("atlas.region.core");
  if (region <= NAMED_REGIONS) return t(`atlas.region.${region}`);
  return t("atlas.region.far", { n: region - NAMED_REGIONS });
}

export function activityName(a: AtlasActivity): string {
  const locale = getSharedTranslator().getLocale();
  if (a.titles) return a.titles[locale] ?? a.titles[locale.split("-")[0]!] ?? a.titles.en ?? t("atlas.activity.event");
  return t(`atlas.activity.${a.kind}`);
}

type Data = {
  rooms: AtlasRoom[];
  places: Map<string, Place>;
  routes: Route[];
  box: Box;
  live: Map<string, AtlasLiveRoom>;
  visited: Set<string>;
  saved: Set<string>;
  here: string | null;
  guest: boolean;
  more: number;
  /** Server clock minus ours. */
  clock: number;
};
export function createAtlas(host: WorldHost): WorldController {
  let data: Data | null = null;
  let view: ReturnType<typeof mount> | null = null;
  let previews: AtlasPreviews | null = null;
  let disposed = false;
  // Kept while the game runs, so the map opens where you left it.
  let camera: Camera | null = null;
  let filter: Filter = "all";

  const coarse = matchMedia("(pointer: coarse)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  async function loadPreviews(): Promise<void> {
    if (previews) return;
    const { AtlasPreviews, previewLimit } = await import("./atlasPreviews.js");
    if (disposed || previews) return;
    previews = new AtlasPreviews({
      token: () => host.token(),
      limit: previewLimit(coarse),
      ready: (id) => view?.pictureReady(id),
    });
    view?.lookAround();
  }

  function mount() {
    const cameFrom = document.activeElement as HTMLElement | null;
    const w = gameWindow({ parent: host.parent, id: "atlas", className: "atlas", onClose: close, onBack: () => stepBack() });
    const { root, head, body, foot, pages } = w;
    let step: Step = "map";
    let wide = false;

    // ---- frame ---------------------------------------------------------------------------------
    const listButton = iconButton("gw__close atlas__list-button", ICONS.list, t("atlas.list"), () => goTo("list"));
    head.close.before(listButton);

    const stage = el("div", "atlas__stage");
    const canvas = el("canvas", "atlas__map");
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", t("atlas.mapAria"));
    const tools = el("div", "atlas__tools");
    const hereButton = iconButton("atlas__icon", ICONS.here, t("atlas.findMe"), () => data?.here && focusRoom(data.here));
    tools.append(
      iconButton("atlas__icon atlas__zoom", ICONS.plus, t("atlas.zoomIn"), () => zoom(1.5)),
      iconButton("atlas__icon atlas__zoom", ICONS.minus, t("atlas.zoomOut"), () => zoom(1 / 1.5)),
      iconButton("atlas__icon", ICONS.fit, t("atlas.showAll"), showAll),
      hereButton
    );
    /** On a phone the filter is a step away, so the map says that one is on. A tap takes it off. */
    const filtered = button("atlas__filtered", "", () => {
      filter = "all";
      search.value = "";
      refresh();
      canvas.focus({ preventScroll: true });
    });
    const status = el("div", "atlas__status");
    status.setAttribute("role", "status");
    const spoken = el("div", "atlas__spoken");
    spoken.setAttribute("aria-live", "polite");
    stage.append(canvas, tools, filtered, status, spoken);

    const find = el("div", "atlas__find");
    const search = el("input", "gw__input atlas__search");
    search.type = "search";
    search.placeholder = t("atlas.searchShort");
    search.setAttribute("aria-label", t("atlas.search"));
    search.autocomplete = "off";
    search.maxLength = 60;
    const pick = el("select", "gw__input atlas__filter");
    pick.setAttribute("aria-label", t("atlas.filter"));
    const optionOf = new Map(FILTERS.map((f) => [f, el("option")] as const));
    for (const [f, option] of optionOf) option.value = f;
    pick.append(...optionOf.values());
    pick.addEventListener("change", () => {
      filter = pick.value as Filter;
      refresh();
      pages.first();
    });
    find.append(search, pick);

    const stats = el("p", "atlas__stats");
    const list = el("div", "atlas__list");
    const card = el("article", "atlas__card");
    body.append(list, card);

    // The chosen island, below the map on a phone: what it is, and the way there.
    const about = button("atlas__about", "", () => goTo("room"));
    const saveButton = button("gw__btn atlas__save", "", () => {
      const s = focus ? byId.get(focus) : undefined;
      if (s && !host.send({ type: "atlasSave", roomId: s.room.id, saved: !s.saved })) host.toast(t("atlas.offline"));
    });
    const goButton = button("gw__btn gw__btn--primary atlas__go", t("atlas.go"), () => focus && travel(focus));
    foot.append(about, saveButton, goButton);
    body.before(stage, find);

    const ctx = canvas.getContext("2d");
    let size: Size = { width: 0, height: 0 };
    let shown: Shown[] = [];
    let byId = new Map<string, Shown>();
    let focus: string | null = null;
    let hover: string | null = null;
    let glide: { from: Camera; to: Camera; at: number } | null = null;
    let raf = 0;
    let beatTimer = 0;
    let lookTimer = 0;
    let answerTimer = 0;
    let listSig = "";
    let cardSig = "";
    let listPage = 0;
    let started = false;
    let gone = false;

    // ---- steps -----------------------------------------------------------------------------------
    /** Shows what belongs to the step. On a large screen the map stays, and so there are only two. */
    function layout(): void {
      wide = !isMobilePlayHostDocument() && host.parent.clientWidth >= WIDE_PX;
      if (wide) step = focus ? "room" : "list";
      else if (step === "room" && !focus) step = "map";
      const s = focus ? byId.get(focus) : undefined;
      root.classList.toggle("atlas--wide", wide);
      root.dataset.step = step;
      stage.hidden = !wide && step !== "map";
      find.hidden = list.hidden = step !== "list";
      card.hidden = step !== "room";
      body.hidden = step === "map";
      listButton.hidden = wide || step !== "map" || !data;
      head.back.hidden = step === (wide ? "list" : "map");
      head.title.textContent = !wide && step === "room" ? s!.room.name : t(!wide && step === "list" ? "atlas.list" : "atlas.title");
      paintFoot();
      draw();
    }

    function goTo(next: Step): void {
      if (step === "list") listPage = pages.page();
      step = next;
      layout();
      pages.refresh();
      pages.go(next === "list" ? listPage : 0);
      const at = next === "map" ? canvas : next === "room" ? head.back : coarse ? null : search;
      at?.focus({ preventScroll: true });
    }

    /** ‹, Escape and the back button of the phone. False: there was nothing to go back to. */
    function stepBack(): boolean {
      if (wide && step === "room") focusRoom(null);
      else if (!wide && step !== "map") goTo("map");
      else return false;
      return true;
    }

    // ---- what is on the map --------------------------------------------------------------------
    const matches = (s: Shown, f: Filter): boolean =>
      f === "all" ||
      (f === "people" && s.players > 0) ||
      (f === "games" && (s.live || !!s.toPlay)) ||
      (f === "fresh" && s.fresh) ||
      (f === "unexplored" && !s.visited) ||
      (f === "saved" && s.saved);

    function gather(): void {
      if (!data) return;
      const d = data;
      const now = Date.now() + d.clock;
      const words = plain(search.value).split(/\s+/).filter(Boolean);
      shown = d.rooms.map((room) => {
        const live = d.live.get(room.id);
        const place = d.places.get(room.id)!;
        const goingOn = live?.activities.find((a) => a.phase !== "available");
        const toPlay = live?.activities.find((a) => a.phase === "available");
        const s: Shown = {
          room,
          place,
          players: live?.players ?? 0,
          activity: goingOn ? activityName(goingOn) : "",
          live: !!goingOn,
          toPlay: toPlay ? activityName(toPlay) : "",
          visited: d.visited.has(room.id),
          saved: d.saved.has(room.id),
          fresh: room.builtAt !== null && now - room.builtAt < FRESH_MS,
          faint: false,
        };
        const text = plain(`${room.name} ${room.ownerName} ${regionName(place.region)} ${s.activity} ${s.toPlay}`);
        s.faint = !matches(s, filter) || !words.every((w) => text.includes(w));
        return s;
      });
      shown.sort((a, b) => a.place.y - b.place.y || a.place.x - b.place.x);
      byId = new Map(shown.map((s) => [s.room.id, s]));
      if (focus && !byId.has(focus)) focus = null;
    }

    function refresh(): void {
      if (!data) return;
      gather();
      paintFind();
      paintList();
      layout();
      paintCard();
      hereButton.disabled = !data.here;
    }

    function paintFind(): void {
      if (!data) return;
      const online = shown.reduce((n, s) => n + s.players, 0);
      const games = shown.reduce((n, s) => n + (data!.live.get(s.room.id)?.activities.filter((a) => a.phase !== "available").length ?? 0), 0);
      const visited = shown.filter((s) => s.visited).length;
      stats.textContent = [
        t("atlas.stats.people", { count: online }),
        t("atlas.stats.games", { count: games }),
        ...(data.guest ? [] : [t("atlas.stats.explored", { visited, total: shown.length })]),
      ].join(" · ");
      for (const [f, option] of optionOf) {
        const label = `${t(`atlas.filter.${f}`)} (${shown.filter((s) => matches(s, f)).length})`;
        // Only when it changed: a phone would close the list it is showing.
        if (option.textContent !== label) option.textContent = label;
        option.hidden = data.guest && (f === "unexplored" || f === "saved");
      }
      pick.value = filter;
      const words = search.value.trim();
      filtered.hidden = filter === "all" && !words;
      filtered.textContent = [filter === "all" ? "" : t(`atlas.filter.${filter}`), words].filter(Boolean).join(" · ");
      filtered.insertAdjacentHTML("beforeend", CLOSE_ICON);
      filtered.setAttribute("aria-label", t("atlas.clearFilter"));
    }

    // ---- list ------------------------------------------------------------------------------------
    function paintList(): void {
      const rows = shown
        .filter((s) => !s.faint)
        .sort(
          (a, b) =>
            Number(b.live) - Number(a.live) || b.players - a.players || b.room.likes - a.room.likes || a.room.name.localeCompare(b.room.name)
        );
      const groups: Array<[string, Shown[]]> = [
        [t("atlas.group.now"), rows.filter((s) => s.live || s.players > 0)],
        [t("atlas.group.core"), rows.filter((s) => !s.live && s.players === 0 && s.room.kind === "core")],
        [t("atlas.group.official"), rows.filter((s) => !s.live && s.players === 0 && s.room.kind === "official")],
        [t("atlas.group.player"), rows.filter((s) => !s.live && s.players === 0 && s.room.kind === "player")],
      ];
      const sig = JSON.stringify([
        focus,
        data?.here,
        filter,
        groups.map(([, g]) => g.map((s) => [s.room.id, s.room.name, s.players, s.activity, s.toPlay, s.saved, s.visited, s.fresh])),
      ]);
      if (sig === listSig) return;
      listSig = sig;
      const had = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".atlas__row")?.dataset.room;
      list.replaceChildren(stats);
      for (const [name, group] of groups) {
        if (group.length === 0) continue;
        const ul = el("ul", "atlas__rows");
        ul.append(...group.map(row));
        list.append(el("h3", "gw__heading", name), ul);
      }
      if (rows.length === 0) list.append(el("p", "gw__text atlas__none", t(filter === "saved" && !search.value ? "atlas.none.saved" : "atlas.none")));
      if (data?.more) list.append(el("p", "gw__text atlas__none", t("atlas.more", { count: data.more })));
      if (had) list.querySelector<HTMLElement>(`[data-room="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
    }

    /** One line about a room: what is going on there, or where it is. */
    const inShort = (s: Shown): string =>
      s.activity ||
      [
        s.room.id === data?.here ? t("atlas.youAreHere") : "",
        s.toPlay && t("atlas.toPlay", { game: s.toPlay }),
        !s.visited && !data?.guest ? t("atlas.unexplored") : "",
        s.fresh ? t("atlas.fresh") : "",
        regionName(s.place.region),
      ]
        .filter(Boolean)
        .slice(0, 2)
        .join(" · ");

    /** Color, name, one line about it, bookmark and people: a row of the list, and the line below the map. */
    function summary(s: Shown): HTMLElement[] {
      const mark = el("span", `atlas__mark${s.visited || data?.guest ? "" : " atlas__mark--new"}`);
      mark.style.setProperty("--room", roomColor(s.room, 52));
      mark.setAttribute("aria-hidden", "true");
      const text = el("span", "atlas__row-text");
      text.append(el("span", "atlas__row-name", s.room.name), el("span", s.activity ? "atlas__row-live" : "atlas__row-about", inShort(s)));
      const out: HTMLElement[] = [mark, text];
      const sign = (cls: string, show: string, label: string): void => {
        const n = el("span", cls, show);
        n.setAttribute("role", "img");
        n.setAttribute("aria-label", label);
        out.push(n);
      };
      if (s.saved) sign("atlas__star", "★", t("atlas.saved"));
      if (s.players > 0) sign("atlas__people", String(s.players), t("atlas.stats.people", { count: s.players }));
      return out;
    }

    function row(s: Shown): HTMLLIElement {
      const li = el("li");
      const b = button("atlas__row", "", () => {
        focusRoom(s.room.id);
        if (!wide) goTo("map");
      });
      b.dataset.room = s.room.id;
      if (s.room.id === focus) b.setAttribute("aria-current", "true");
      b.append(...summary(s));
      li.append(b);
      return li;
    }

    // ---- chosen room -----------------------------------------------------------------------------
    function paintFoot(): void {
      const s = focus ? byId.get(focus) : undefined;
      const open = !!s && step === "room";
      about.hidden = !s || step !== "map";
      goButton.hidden = !s || step === "list" || s.room.id === data?.here || !!data?.guest;
      saveButton.hidden = !open || !!data?.guest;
      if (!s) return;
      if (!about.hidden) about.replaceChildren(...summary(s));
      saveButton.textContent = s.saved ? `★ ${t("atlas.saved")}` : `☆ ${t("atlas.save")}`;
      saveButton.setAttribute("aria-pressed", String(s.saved));
    }

    function paintCard(): void {
      const s = focus ? byId.get(focus) : undefined;
      if (!s || !data) {
        cardSig = "";
        card.replaceChildren();
        return;
      }
      const { room } = s;
      const live = data.live.get(room.id);
      const at = room.id === data.here;
      const sig = JSON.stringify([room, live, at, s.saved, s.visited, Math.floor(Date.now() / 60_000), !!previews?.get(room.id)]);
      if (sig === cardSig) return;
      cardSig = sig;
      const held = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".atlas__way")?.dataset.to;

      const picture = el("canvas", "atlas__picture");
      picture.setAttribute("aria-hidden", "true");
      const image = previews?.get(room.id)?.image;
      if (image) {
        picture.width = image.width;
        picture.height = image.height;
        picture.getContext("2d")?.drawImage(image, 0, 0);
      }
      const frame = el("div", "atlas__frame");
      frame.dataset.pageKeep = "";
      frame.style.setProperty("--room", roomColor(room, 30));
      frame.classList.toggle("atlas__frame--empty", !image);
      frame.append(picture);

      const by = el("p", "atlas__by");
      if (room.kind === "player" && room.ownerName) {
        if (room.ownerAddress) {
          const face = el("img", "atlas__face");
          face.alt = "";
          void identiconDataUrl(room.ownerAddress).then((src) => (face.src = src)).catch(() => face.remove());
          by.append(face);
        }
        by.append(t("atlas.by", { name: room.ownerName }));
      } else by.append(t(room.kind === "official" ? "atlas.official" : "atlas.core"));
      by.append(` · ${regionName(s.place.region)}`);

      const facts = el("ul", "atlas__facts");
      const fact = (cls: string, text: string): void => facts.append(el("li", cls, text));
      for (const a of live?.activities ?? []) {
        fact("is-live", t(a.phase === "available" ? "atlas.toPlay" : a.phase === "open" ? "atlas.openGame" : "atlas.liveGame", { game: activityName(a), count: a.players }));
      }
      if (at) fact("is-here", t("atlas.youAreHere"));
      fact(s.players > 0 ? "is-people" : "", s.players > 0 ? t("atlas.peopleHere", { count: s.players }) : t("atlas.empty"));
      if (room.builtAt !== null) {
        fact(s.fresh ? "is-fresh" : "", t("atlas.built", { when: ago(room.builtAt, Date.now() + data.clock, getSharedTranslator().getLocale()) }));
      }
      if (room.likes > 0) fact("", t("atlas.likes", { count: room.likes }));
      if (!data.guest && !at) fact("", t(s.visited ? "atlas.beenHere" : "atlas.notBeenHere"));
      if (data.guest) fact("", t("atlas.guest"));

      const words = el("div", "atlas__words");
      words.append(el("h3", "atlas__name", room.name), by, facts);
      card.replaceChildren(frame, words);

      const ways = data.routes
        .filter((r) => r.kind === "way" && (r.a === room.id || r.b === room.id))
        .map((r) => byId.get(r.a === room.id ? r.b : r.a))
        .filter((o): o is Shown => !!o)
        .slice(0, 6);
      if (ways.length > 0) {
        const line = el("div", "atlas__ways");
        for (const o of ways) {
          const way = button("atlas__way", o.room.name, () => focusRoom(o.room.id));
          way.dataset.to = o.room.id;
          line.append(way);
        }
        card.append(el("h4", "gw__heading", t("atlas.ways")), line);
      }
      if (held) card.querySelector<HTMLElement>(`[data-to="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
    }

    function travel(roomId: string): void {
      close();
      host.join(roomId);
    }

    /** Chooses an island, and brings it into view. Null: none. */
    function focusRoom(id: string | null): void {
      const had = card.contains(document.activeElement) || foot.contains(document.activeElement);
      if (step === "list") listPage = pages.page();
      const was = step;
      focus = id;
      const s = id ? byId.get(id) : undefined;
      paintCard();
      paintList();
      layout();
      pages.refresh();
      if (step === "room") pages.first();
      else if (step === "list" && was !== "list") pages.go(listPage);
      if (s) {
        spoken.textContent = [s.room.name, s.activity, s.players > 0 ? t("atlas.peopleHere", { count: s.players }) : ""].filter(Boolean).join(", ");
        glideTo({ x: s.place.x, y: s.place.y, scale: Math.max(camera?.scale ?? 1, 0.95) });
      }
      if (had && !stage.hidden && !document.activeElement?.closest(".atlas")) canvas.focus({ preventScroll: true });
      draw();
      look();
    }

    // ---- camera ----------------------------------------------------------------------------------
    const box = (): Box => data?.box ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };

    function setCamera(next: Camera): void {
      camera = holdCamera(next, box(), size);
      draw();
      look();
    }

    /** A chosen island at the edge comes to the middle, so a glide is not held to the islands. */
    function glideTo(to: Camera): void {
      if (still || !camera) {
        camera = to;
        return;
      }
      glide = { from: camera, to, at: performance.now() };
      draw();
    }

    function zoom(factor: number, at: Point = { x: size.width / 2, y: size.height / 2 }, smooth = true): void {
      if (!camera) return;
      const to = zoomAt(glide?.to ?? camera, factor, at, box(), size);
      if (smooth) glideTo(to);
      else {
        glide = null;
        setCamera(to);
      }
    }

    function showAll(): void {
      if (data) glideTo(fitCamera(box(), size));
      look();
    }

    function start(): void {
      if (started || !data || size.width < 2) return;
      started = true;
      if (camera) return setCamera(camera);
      const all = fitCamera(box(), size);
      camera = all;
      const here = data.here ? data.places.get(data.here) : undefined;
      // A big world opens around you, a small one all at once.
      if (here && all.scale < 0.55) glideTo({ x: here.x, y: here.y, scale: 0.7 });
      else draw();
      look();
    }

    /** Asks for pictures of what is in view, the middle first. */
    function look(): void {
      window.clearTimeout(lookTimer);
      lookTimer = window.setTimeout(lookNow, 180);
    }

    function lookNow(): void {
      if (gone || !camera || !data || !previews) return;
      if (camera.scale < PICTURE_SCALE) {
        const s = focus ? byId.get(focus) : undefined;
        previews.want(s ? [s.room] : []);
        return;
      }
      const a = toMap({ x: -60, y: -60 }, camera, size);
      const b = toMap({ x: size.width + 60, y: size.height + 60 }, camera, size);
      const far = (s: Shown): number =>
        s.room.id === focus ? -2 : s.room.id === data!.here ? -1 : (s.place.x - camera!.x) ** 2 + (s.place.y - camera!.y) ** 2 + (s.faint ? 1e9 : 0);
      previews.want(
        shown
          .filter((s) => s.room.id === focus || (s.place.x > a.x && s.place.x < b.x && s.place.y > a.y && s.place.y < b.y))
          .sort((p, q) => far(p) - far(q))
          .map((s) => s.room)
      );
    }

    // ---- drawing ---------------------------------------------------------------------------------
    const scene = (): Scene => ({
      islands: shown,
      routes: data?.routes ?? [],
      byId,
      regionName,
      picture: (id) => previews?.get(id) ?? null,
      here: data?.here ?? null,
      focus,
      hover,
      words: { fresh: t("atlas.fresh") },
      fog: !data?.guest,
    });

    function draw(): void {
      if (!raf && !gone) raf = requestAnimationFrame(frame);
    }

    function frame(now: number): void {
      raf = 0;
      if (gone || !ctx || !data || stage.hidden || size.width < 2) return;
      if (glide) {
        const p = Math.min(1, (now - glide.at) / GLIDE_MS);
        const e = 1 - (1 - p) ** 3;
        const { from, to } = glide;
        const scale = from.scale * (to.scale / from.scale) ** e;
        // The way over the map follows the zoom, so that the goal comes nearer in a straight line.
        const k = Math.abs(to.scale - from.scale) < 1e-4 ? e : (1 / scale - 1 / from.scale) / (1 / to.scale - 1 / from.scale);
        camera = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, scale };
        if (p < 1) draw();
        else {
          glide = null;
          look();
        }
      }
      if (!camera) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawAtlas(ctx, scene(), camera, size, still ? 0 : (now % BEAT_MS) / BEAT_MS);
      window.clearTimeout(beatTimer);
      if (!still && !document.hidden && !glide && (data.here || data.live.size > 0)) beatTimer = window.setTimeout(draw, BEAT_FRAME_MS);
    }

    function measure(): void {
      const next = { width: stage.clientWidth, height: stage.clientHeight };
      // Another step of the window is there: the map keeps the size it had.
      if (next.width < 2 || next.height < 2 || (next.width === size.width && next.height === size.height)) return;
      size = next;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(size.width * dpr);
      canvas.height = Math.round(size.height * dpr);
      start();
      // At once: another size has emptied the canvas, and it would blink.
      cancelAnimationFrame(raf);
      frame(performance.now());
      look();
    }

    // ---- hands -----------------------------------------------------------------------------------
    const fingers = new Map<number, Point>();
    let moved = 0;
    let speed = { x: 0, y: 0, at: 0 };

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture?.(e.pointerId);
      if (fingers.size === 0) moved = 0;
      else moved = 99;
      fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      glide = null;
      speed = { x: 0, y: 0, at: 0 };
    });
    canvas.addEventListener("pointermove", (e) => {
      const was = fingers.get(e.pointerId);
      const now = { x: e.offsetX, y: e.offsetY };
      if (!was) {
        if (!camera || e.pointerType === "touch") return;
        const over = islandAt(scene(), now.x, now.y, camera, size);
        if (over === hover) return;
        hover = over;
        canvas.classList.toggle("is-over", !!over);
        return draw();
      }
      if (!camera) return;
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      fingers.set(e.pointerId, now);
      moved += Math.hypot(now.x - was.x, now.y - was.y);
      if (moved < 5) return;
      canvas.classList.add("is-dragging");
      if (other) {
        // Two fingers: what was between them stays between them.
        const before = { x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 };
        const after = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
        const pinch = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
        const cam = { ...camera, x: camera.x - (after.x - before.x) / camera.scale, y: camera.y - (after.y - before.y) / camera.scale };
        return setCamera(zoomAt(cam, pinch, after, box(), size));
      }
      const dt = Math.max(1, e.timeStamp - (speed.at || e.timeStamp - 16));
      const ease = Math.min(1, dt / 60);
      speed = {
        x: speed.x + ((now.x - was.x) / dt - speed.x) * ease,
        y: speed.y + ((now.y - was.y) / dt - speed.y) * ease,
        at: e.timeStamp,
      };
      setCamera({ ...camera, x: camera.x - (now.x - was.x) / camera.scale, y: camera.y - (now.y - was.y) / camera.scale });
    });
    const lift = (e: PointerEvent): void => {
      if (!fingers.delete(e.pointerId) || fingers.size > 0 || !camera) return;
      canvas.classList.remove("is-dragging");
      if (e.type === "pointercancel") return;
      if (moved < 5) {
        const id = islandAt(scene(), e.offsetX, e.offsetY, camera, size);
        return focusRoom(id);
      }
      // Let go in the middle of a swing: glide a little further.
      if (!still && e.timeStamp - speed.at < 60 && Math.hypot(speed.x, speed.y) > 0.25) {
        const to = { ...camera, x: camera.x - (speed.x * 170) / camera.scale, y: camera.y - (speed.y * 170) / camera.scale };
        glideTo(holdCamera(to, box(), size));
      }
    };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("pointerleave", () => {
      if (!hover) return;
      hover = null;
      canvas.classList.remove("is-over");
      draw();
    });
    canvas.addEventListener("dblclick", (e) => zoom(1.8, { x: e.offsetX, y: e.offsetY }));
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const px = e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1);
        // A pinch on a trackpad arrives as small steps with ctrl held.
        zoom(Math.exp(-Math.max(-240, Math.min(240, px)) * (e.ctrlKey ? 0.01 : 0.0018)), { x: e.offsetX, y: e.offsetY }, false);
      },
      { passive: false }
    );

    canvas.addEventListener("keydown", (e) => {
      const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
      if (arrow && data && camera) {
        const from = (focus && data.places.get(focus)) || camera;
        const places = new Map(shown.filter((s) => !s.faint).map((s) => [s.room.id, s.place]));
        const next = focus ? neighbour(from, ...arrow, places) : (data.here ?? neighbour(from, ...arrow, places));
        if (next) focusRoom(next);
      } else if (e.key === "+" || e.key === "=") zoom(1.4);
      else if (e.key === "-") zoom(1 / 1.4);
      else if (e.key === "0") showAll();
      else if (e.key === "Enter" && !goButton.hidden) goButton.focus();
      else return;
      e.preventDefault();
    });
    let searchTimer = 0;
    search.addEventListener("input", () => {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        refresh();
        pages.first();
      }, 120);
    });
    search.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      window.clearTimeout(searchTimer);
      refresh();
      const first = list.querySelector<HTMLElement>(".atlas__row")?.dataset.room;
      if (!first) return;
      focusRoom(first);
      if (!wide) goTo("map");
    });

    // ---- waiting ---------------------------------------------------------------------------------
    function ask(): void {
      window.clearTimeout(answerTimer);
      const failed = (key: string): void => {
        if (data) return host.toast(t(key));
        status.hidden = false;
        status.replaceChildren(el("p", "", t(key)), button("gw__btn gw__btn--primary", t("atlas.retry"), ask));
      };
      if (!host.send({ type: "atlasOpen" })) return failed("atlas.offline");
      if (!data) {
        status.hidden = false;
        status.replaceChildren(el("span", "atlas__spinner"), el("p", "", t("atlas.loading")));
      }
      answerTimer = window.setTimeout(() => failed("atlas.failed"), ANSWER_MS);
    }

    const resize = new ResizeObserver(() => {
      if (wide !== (!isMobilePlayHostDocument() && host.parent.clientWidth >= WIDE_PX)) layout();
      measure();
    });

    return {
      show(): void {
        root.hidden = false;
        layout();
        resize.observe(stage);
        resize.observe(root);
        measure();
        if (data) this.arrived();
        ask();
        canvas.focus({ preventScroll: true });
      },
      ask,
      arrived(): void {
        status.hidden = true;
        refresh();
        start();
      },
      answered: () => window.clearTimeout(answerTimer),
      refresh,
      lookAround: lookNow,
      pictureReady(id: string): void {
        draw();
        if (id === focus) paintCard();
      },
      destroy(): void {
        gone = true;
        cancelAnimationFrame(raf);
        for (const timer of [beatTimer, lookTimer, answerTimer, searchTimer]) window.clearTimeout(timer);
        resize.disconnect();
        if (glide) camera = glide.to;
        w.destroy();
        if (cameFrom?.isConnected) cameFrom.focus?.({ preventScroll: true });
      },
    };
  }

  function take(msg: Extract<AtlasMessage, { type: "atlas" }>): void {
    const places = new Map(msg.rooms.map((r) => [r.id, placeOf(r)]));
    data = {
      rooms: msg.rooms,
      places,
      routes: routesOf(msg.rooms, places),
      box: boxOf(places.values()),
      live: new Map(msg.live.map((l) => [l.id, l])),
      visited: new Set([...msg.visited, ...(msg.here && !msg.guest ? [msg.here] : [])]),
      saved: new Set(msg.saved),
      here: msg.here,
      guest: msg.guest,
      more: msg.more,
      clock: msg.serverNow - Date.now(),
    };
    previews?.keepOnly(new Set(places.keys()));
  }

  function open(): void {
    if (view || disposed) return;
    view = mount();
    view.show();
    host.opened(close);
    void loadPreviews();
    view.lookAround();
  }

  function close(): void {
    if (!view) return;
    const v = view;
    view = null;
    previews?.pause();
    v.destroy();
    host.send({ type: "atlasClose" });
    host.closed();
  }

  return {
    open,
    close,
    reset(): void {
      close();
      data = null;
      camera = null;
      filter = "all";
    },
    dispose(): void {
      close();
      disposed = true;
      previews?.dispose();
      previews = null;
      data = null;
    },
    receive(msg: ServerMessage): void {
      const m = msg as AtlasMessage | { type: "welcome" };
      switch (m.type) {
        case "welcome":
          // Connected again: the server has forgotten that the map is open.
          view?.ask();
          return;
        case "atlas":
          take(m);
          view?.answered();
          view?.arrived();
          return;
        case "atlasLive":
          if (!data) return;
          data.live = new Map(m.live.map((l) => [l.id, l]));
          data.here = m.here;
          if (m.here && !data.guest) data.visited.add(m.here);
          view?.refresh();
          return;
        case "atlasSaved":
          if (!data) return;
          data.saved[m.saved ? "add" : "delete"](m.roomId);
          if (m.reason === "full") host.toast(t("atlas.savedFull"));
          else if (!m.ok) host.toast(t("atlas.notSaved"));
          view?.refresh();
      }
    },
  };
}
