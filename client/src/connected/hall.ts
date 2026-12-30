/**
 * The Experience Hall, for players: the window to choose a game, the lobby where people of a game meet, and
 * everything around a run. What a game itself shows is in a file of its own (`HallGameUi`).
 * How it fits together: docs/experience-hall.md.
 */
import { t } from "@nspace/i18n";
import type { ServerMessage } from "../net/ws.js";
import { notes } from "../ui/notes.js";
import type { GameCall } from "../ui/gameCallCards.js";
import { CLOSE_ICON, gameWindow, isLayerOpen, layerOpened } from "../ui/window.js";
import { button, el, icon, redraw, type Child } from "./coursesDom.js";
import { HallCheers } from "./hallCheers.js";
import { Demo, type DemoOptions } from "./hallDemo.js";
import { HallDoorways } from "./hallDoorways.js";
import { faceOf } from "./hallFaces.js";
import { GAMES } from "./hallGames.js";
import { HallInfo } from "./hallInfo.js";
import { HallLobbyPanel, type HallWay } from "./hallLobby.js";
import { HallMeter, infoButton } from "./hallMeter.js";
import { RoomWalk } from "./hallWalk.js";
import { HallOver, endingOf, placeText, type EndScreen } from "./hallOver.js";
import {
  EXPERIENCE_HALL_ROOM_ID, GAME_COLORS, HALL_MODES, isHallRunRoom,
  type HallArea, type HallBoards, type HallCard, type HallGameId, type HallGameUi, type HallInviteAway, type HallLobby, type HallMessage, type HallMode, type HallRun, type HallStanding, type HallTask,
} from "./hallTypes.js";
import { isArcadeRoom } from "../guest/session.js";
import { guestBests, keepGuestBest } from "../guest/bests.js";
import type { WorldController, WorldHost } from "./shared.js";
import "./hall.css";

export type { HallMessage } from "./hallTypes.js";

/** What the card takes on a phone held sideways. The same as in `hall.css`. */
const CARD_WIDTH = 190;
/** The lobby of a game with a world of its own, as it is laid by the server (`lobbyFloor`). */
export const LOBBY_AREA: HallArea = { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
/** So long after everybody is there, a new room has come in. */
const VEIL_MS = 800;
/** So long Enter and Space do not go again yet. */
const AGAIN_AFTER_MS = 900;
/** Something from the server, and when it came. */
type Came<T> = { is: T; at: number };

/** What is on screen. `play`: they are in a game. `out`: they are not any more, and it goes on. `watch`: a game in a world of its own. */
type Shows = "none" | "play" | "end" | "lobby" | "out" | "watch";

export function createHall(host: WorldHost): Required<Pick<WorldController, "open" | "close" | "reset" | "dispose" | "receive" | "frame" | "hidesRoom" | "playing" | "calls" | "called">> {
  const { game } = host;
  let isOpen = false;
  let cards: Came<{ games: HallCard[]; dayEndsInMs: number }> | null = null;
  /** The game that the window is about, or null for all of them. */
  let picked: HallGameId | null = null;
  let mode: HallMode = "alone";
  const boards = new Map<HallGameId, HallBoards>();
  let lobby: HallLobby | null = null;
  /** Somebody somewhere else invites. */
  let invite: HallInviteAway | null = null;
  /** Invites that this player does not want to hear about. */
  const quiet = new Set<number>();
  /** The game they are in, or that they see from the lobby. */
  let run: Came<HallRun> | null = null;
  /** Through whose eyes a game in a world of its own is watched. */
  let follows = "";
  let ui: { of: HallGameId; is: HallGameUi } | null = null;
  /** The run is told that this screen shows its room. */
  let told = 0;
  let inRoom = false;
  let lastTile = "";
  let goUntil = 0;
  /** What the card says, so that it only moves when that is something else. */
  let said = "";
  /** The card never gets smaller during a run, so the floor next to it stands still. */
  let cardHeight = 0;
  /** What is left on the line, from 0 to 1. */
  let lineLeft = 0;
  let viewSize = "";
  let measuredAt = 0;
  /** Escape and the back button lead out of a run. */
  let runClosed: (() => void) | null = null;
  /** The sounds of Space wait. */
  let elsewhere = false;
  /** The world of a game has been drawn, and covers everything. */
  let worldShown = false;
  /** The run whose results are on screen. */
  let ended = 0;
  /** Since when they see how it ended, and what its main button does. */
  let endedAt = 0;
  let goAgain: (() => void) | null = null;
  /** They have only just come through a banner. */
  let lands = false;
  /** The way in still covers the window. */
  let covered = false;
  /** Each picture once, so it goes on where it was when the window is drawn again. */
  const demos = new Map<string, Demo>();

  const doorways = new HallDoorways(game, (id) => show(id));
  /** Not in the world of a game, which hears the keys itself. */
  const walk = new RoomWalk(game, () => {
    const how = shows();
    if (info.covers || isOpen) return false;
    if (how === "none") return !inRoom && (game.getRoomId() === EXPERIENCE_HALL_ROOM_ID || isArcadeRoom(game.getRoomId())) && !isLayerOpen();
    if (how === "lobby") return true;
    return (how === "play" || how === "out") && !!run && /ready|go/.test(run.is.phase) && !!ui && !ui.is.world && !ui.is.held(run.is);
  });
  const over = new HallOver(host.parent, () => host.self() ?? "", (what) => host.cue?.(what));
  /** A game with a world of its own has its end in there. */
  const theEnd = (): EndScreen => ui?.is.world?.over ?? over;
  const cheers = new HallCheers(host.parent, (n) => {
    send({ op: "cheer", cheer: n });
    // In the lobby it is over their own head. Next to the world of a game nobody would see that.
    if (shows() === "watch" || (shows() === "out" && ui?.is.world)) cheers.came(n, host.self() ?? "");
  });
  const panel = new HallLobbyPanel(host.parent, cheers.row, {
    play: (how) => {
      if (host.signIn && how !== "alone") host.signIn();
      else if (lobby) play(lobby.game, how);
    },
    join,
    quit: () => send({ op: "quit" }),
    start: () => send({ op: "start" }),
    watch: (id) => send({ op: "watch", id }),
    info: () => void (lobby && info.open(lobby.game)),
    leave,
    guests: (on) => send({ op: "guests", on }),
  });
  const info = new HallInfo(host.parent, (id, together) => demo(id, "page", together, 0, "info"));
  const aboutRun = (): void => {
    const r = run?.is;
    if (r && r.phase !== "choose") info.toggle(r.game, { beside: r.phase !== "over", together: r.mode === "together" });
  };
  /** Under the world of a game, for whoever does not play in it. */
  const aside = el("div", "cwx-watch");
  aside.hidden = true;
  host.parent.append(aside);
  const win = gameWindow({
    parent: host.parent, id: "hall", className: "cwx-win", onClose: () => close(),
    onBack: () => {
      if (!picked) return;
      pick(null);
      return true;
    },
  });
  const tabs = el("div", "gw__tabs");
  tabs.setAttribute("role", "tablist");
  win.body.before(tabs);
  const footButtons = el("div", "cwc-buttons");
  win.foot.append(footButtons);

  // All there is on screen in a game that is played in a room: the time, what to do now, and the way out.
  const time = el("div", "cww-time", el("i"));
  const card = el("div", "cwx-now");
  card.setAttribute("role", "status");
  const count = el("div", "cwc-count-in");
  const exit = button("leave", "cww-exit", null, leave);
  exit.innerHTML = CLOSE_ICON;
  exit.setAttribute("aria-label", t("hall.leave"));
  /** Over the floor until the room behind it is complete, so nobody sees it being built. */
  const veil = el("div", "cwx-veil is-gone");
  let veilUntil = 0;
  const meter = new HallMeter();
  const own = el("section", "cwx-alone", veil, time, meter.root, card, count, exit, infoButton(aboutRun));
  own.hidden = true;
  host.parent.append(own);
  const chip = el("div", "cwc-chip");
  chip.hidden = true;
  const top = el("div", "cwc cwc-notes cwx-notes", chip);
  notes(host.parent).append(top);

  const now = (): number => performance.now();
  const name = (id: HallGameId): string => t(`hall.game.${id}`);
  const points = (n: number): string => n.toLocaleString();
  const cardOf = (id: HallGameId | null): HallCard | undefined => cards?.is.games.find((c) => c.id === id);
  /** Not only looking on. */
  const inIt = (r: HallRun | undefined = run?.is): boolean => !!r && !r.watching;
  const isOut = (r: HallRun): boolean => r.phase === "go" && r.players.some((p) => p.me && p.out);
  function shows(): Shows {
    if (!inRoom) return "none";
    const r = run?.is;
    if (r && inIt(r)) return r.phase === "over" ? "end" : isOut(r) ? "out" : "play";
    return r && r.phase !== "choose" && ui?.is.world ? "watch" : lobby ? "lobby" : "none";
  }
  const send = (msg: object): void => {
    if (!host.send({ type: "hall", ...msg })) host.toast(t("hall.offline"));
  };
  /** Before the first time, how it goes. Before the only try of a day as well, as that one begins at once. */
  function play(id: HallGameId, how: HallMode): void {
    if (host.signIn && how === "daily") return host.signIn();
    // The server does not keep what a guest got to.
    const best = host.signIn && how === "alone" ? guestBests()[id] : undefined;
    const go = (): void => send({ op: "play", game: id, mode: how, ...(best ? { best } : {}) });
    if (info.knows(id, how === "together") && how !== "daily") go();
    else info.open(id, { go, together: how === "together" });
  }
  /** Whoever joins has the time until it starts. */
  function join(id: number): void {
    send({ op: "join", id });
    const of = lobby?.game ?? invite?.game;
    if (of && !info.knows(of, true)) info.open(of, { together: true });
  }

  /** At once, and out through the banner when they came in by one. From a game that they only watch, back to the lobby. */
  function leave(): void {
    const off = shows() === "watch";
    const door = off || !inRoom ? undefined : doorBack();
    const alone = run && !off && run.is.mode !== "together" && run.is.phase === "go" ? run.is.players.find((p) => p.me) : undefined;
    if (!host.send({ type: "hall", op: off ? "unwatch" : "leave" })) return host.toast(t("hall.offline"));
    if (door) host.outOf?.(door, inPicture());
    // Nobody has to wonder whether it was for nothing.
    if (alone?.points) host.toast(t("hall.left", { points: alone.points }));
  }
  const doorBack = (): string | undefined => run?.is.door ?? lobby?.door;
  /** What lies over the room now. */
  const inPicture = (): HTMLCanvasElement | null => (ui?.is.world ? ui.is.world.picture : over.picture);

  function demo(id: HallGameId, as: DemoOptions["as"], together = false, first = 0, place = ""): HTMLElement {
    const label = t(`hall.about.${id}`);
    const key = `${id}:${as}:${together}:${first}:${place}:${host.self()}:${label}`;
    let it = demos.get(key);
    if (!it) {
      const { scenes, side } = GAMES[id];
      demos.set(key, (it = new Demo(scenes(together), { side, me: host.self() ?? "", label, as, first })));
    }
    it.play();
    return it.root;
  }

  /* ---------------- window ---------------- */

  function open(): void {
    if (isOpen) return;
    if (playing()) return host.toast(t("hall.inRun"));
    show(null);
  }

  function show(id: HallGameId | null): void {
    if (!isOpen) {
      isOpen = true;
      host.opened(close);
      send({ op: "look" });
      win.root.hidden = false;
    }
    pick(id);
  }

  function pick(id: HallGameId | null): void {
    picked = id;
    const card = cardOf(id);
    // Somebody waits already: that is the way to play together.
    mode = card?.waiting ? "together" : "alone";
    if (id) send({ op: "boards", game: id });
    win.pages.first();
    renderWindow();
  }

  function close(): void {
    if (!isOpen) return;
    isOpen = false;
    win.root.hidden = true;
    host.closed();
    // The server only tells people who look. It hears of a lost connection by itself.
    host.send({ type: "hall", op: "away" });
  }

  function renderWindow(): void {
    if (!isOpen) return;
    const card = cardOf(picked);
    win.head.back.hidden = !card;
    win.head.title.textContent = card ? name(card.id) : t("world.experiences");
    tabs.hidden = !card;
    if (card) renderGame(card);
    else renderList();
  }

  function renderList(): void {
    const here = game.getRoomId() === EXPERIENCE_HALL_ROOM_ID;
    const made = host.playerMade;
    redraw(
      win.body,
      el("div", "cwx-list",
        ...(cards?.is.games ?? []).map((c) => {
          const b = button(`game-${c.id}`, "cwx-card", demo(c.id, "card"), () => pick(c.id));
          b.style.setProperty("--cwx-color", GAME_COLORS[c.id]);
          b.append(el("span", "", el("strong", "", name(c.id)), live(c) && el("span", "cwx-live", live(c))));
          return b;
        }),
        made && (() => {
          const b = button("made", "cwx-card", icon("finish"), () => {
            close();
            made();
          });
          b.append(el("span", "", el("strong", "", t("hall.made"))));
          return b;
        })())
    );
    redraw(footButtons, !here && button("hall", "gw__btn", t("hall.goThere"), () => {
      close();
      host.join(EXPERIENCE_HALL_ROOM_ID);
    }));
  }

  /** "2 waiting, 5 playing", or nothing. */
  function live(c: Pick<HallCard, "waiting" | "playing">): string {
    return [c.waiting && t("hall.waiting", { n: c.waiting }), c.playing && t("hall.playing", { n: c.playing })].filter(Boolean).join(" · ");
  }

  function renderGame(c: HallCard): void {
    redraw(tabs, ...HALL_MODES.map((m) => {
      const b = button(`mode-${m}`, "gw__tab", t(`hall.mode.${m}`), () => {
        mode = m;
        win.pages.first();
        renderWindow();
      });
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(m === mode));
      return b;
    }));
    const b = boards.get(c.id);
    const own = mode === "alone" ? c.best : mode === "daily" ? c.today : c.wins;
    const value = (n: number): string => (mode === "together" ? t("hall.wins", { n }) : points(n));
    const some = mode === "together" && live(c);
    redraw(
      win.body,
      el("div", "cwx-how", demo(c.id, "page", mode === "together"), badge(c)),
      some && el("p", "cwx-live", some),
      own && el("p", "cwx-own", mode === "together" ? value(own.points) : t(mode === "daily" ? "hall.yourToday" : "hall.yourBest", { points: points(own.points) }), placeText(own) && ` · ${placeText(own)}`),
      el("h3", "gw__heading", t(`hall.board.${mode}`)),
      b && !b[mode].length && el("p", "cw-muted cwx-none", t("hall.boardEmpty")),
      b && b[mode].length > 0 && el("ol", "cwc-best", ...b[mode].map((r) => el("li", r.me ? "is-me" : "", el("span", "", r.name), el("strong", "", value(r.points))))),
      mode === "daily" && b?.yesterday && el("p", "cw-muted cwx-none", t("hall.yesterday", { name: b.yesterday.name, points: points(b.yesterday.points) }))
    );
    redraw(footButtons, mainButton(c));
  }

  /** What is special about this way to play, in a corner of the picture. */
  function badge(c: HallCard): HTMLElement | false {
    if (mode === "daily") return el("span", "cwx-badge", t("hall.oneTry"));
    if (mode === "alone") return false;
    const people = el("span", "cwx-badge", icon("people"), `${c.min}–${c.max}`);
    people.setAttribute("aria-label", t("hall.players", { min: c.min, max: c.max }));
    return people;
  }

  function mainButton(c: HallCard): HTMLButtonElement {
    const done = mode === "daily" && c.dailyDone;
    const label = mode === "together" ? t(c.waiting ? "hall.invite.join" : "hall.invite.ask") : done ? t("hall.dailyNext", { time: untilTomorrow() }) : t("hall.play");
    const b = button("play", "gw__btn gw__btn--primary", label, () => {
      play(c.id, mode);
      // From here on they are in the lobby.
      if (mode === "together") close();
    });
    b.disabled = done;
    return b;
  }

  /** "3 h 20 min" until there is another challenge of the day. */
  function untilTomorrow(): string {
    const minutes = Math.max(1, Math.ceil(((cards?.is.dayEndsInMs ?? 0) - (now() - (cards?.at ?? 0))) / 60_000));
    return minutes >= 60 ? t("hall.hours", { h: Math.floor(minutes / 60), m: minutes % 60 }) : t("hall.minutes", { m: minutes });
  }

  /* ---------------- invites ---------------- */

  /** From somebody who has left this room for the lobby of a game. */
  function renderChip(): void {
    const i = invite;
    chip.hidden = !i || !!run || !!lobby || quiet.has(i.id);
    if (!i || chip.hidden) return;
    const about = el("button", "cwc-chip__text",
      el("strong", "", t("hall.invite.from", { name: i.players[0]?.name ?? "", game: name(i.game) })),
      el("span", "cw-muted", t("hall.invite.count", { n: i.players.length, max: i.max })));
    about.type = "button";
    about.dataset.id = "about";
    about.addEventListener("click", () => {
      if (host.signIn) return join(i.id);
      show(i.game);
      mode = "together";
      renderWindow();
    });
    const x = button("hide", "cwc-chip__x", null, () => {
      quiet.add(i.id);
      renderChip();
    });
    x.setAttribute("aria-label", t("hall.hide"));
    x.innerHTML = CLOSE_ICON;
    redraw(chip, el("span", "cwx-faces", ...i.players.slice(0, 3).map((p) => faceOf(p.address))), about, button("join", "cw-btn cw-btn--primary", t("hall.invite.join"), () => join(i.id)), x);
  }

  /** Over the head of everybody in the lobby who has invited others. */
  function calls(): GameCall[] {
    if (!lobby || shows() !== "lobby" || host.covered?.()) return [];
    const { max, min } = lobby;
    return lobby.invites.flatMap((i): GameCall[] => {
      const address = i.players[0]!.address;
      const at = game.playerCardAnchor(address);
      if (!at) return [];
      return [{ kind: "hall", address, isSelf: i.mine, party: i.players.map((p) => p.address), joined: i.joined, x: at.x, y: at.y, hall: { id: i.id, title: t("hall.mode.together"), count: t("hall.invite.count", { n: i.players.length, max }), ready: i.players.length >= min, full: i.players.length >= max } }];
    });
  }
  function called(action: string, id: number): void {
    if (action === "start") send({ op: "start" });
    else if (action === "join") join(id);
  }

  /* ---------------- a run ---------------- */

  function setRun(said: HallRun | null): void {
    const before = run?.is;
    const next = said && watched(said);
    run = next && { is: next, at: now() };
    if (next && inIt(next) && isOpen && next.phase !== "over") close();
    // What covers the floor is gone when it begins. In the lobby the server says again and again that there is no run yet.
    if ((before && before.phase !== "choose" && before.id !== next?.id) || (next && next.phase !== before?.phase && !/go|choose/.test(next.phase))) info.close();
    // Again starts on the same floor. Everything else is another room.
    if (before && before.id !== next?.id) game.forgetWalkGoal();
    if (before?.phase === "over" && inIt(before) && (next?.phase !== "over" || !inIt(next))) theEnd().leave(!!next, now());
    else if (!next) theEnd().leave(false, now());
    if (next && ui?.of !== next.game) {
      ui?.is.dispose();
      ui = {
        of: next.game,
        is: GAMES[next.game].ui({ game, cue: (what) => host.cue?.(what), parent: host.parent, play: { act: (msg) => void host.send({ type: "hall", op: "act", ...msg }), leave, desk: () => host.desk?.() ?? null, info: aboutRun } }),
      };
    }
    if (next && counted(next) && before?.phase === "ready" && next.phase === "go") goUntil = now() + 450;
    if (next?.phase === "gather" && inIt(next) && !lobby) veilUntil = Infinity;
    else if (veilUntil === Infinity) veilUntil = now() + VEIL_MS;
    if (next?.phase === "ready" && inRoom && counted(next)) host.countIn?.(countKey(next), next.leftMs);
    else if (before && !next) host.countIn?.(countKey(before), null);
    arrange();
    renderHud();
    renderChip();
  }

  /**
   * For whoever watches it is about nobody in particular. In a world of its own, a game is seen from where
   * somebody in it stands, and they stay with whoever that is, as the world shows everything for them.
   */
  function watched({ results, ...r }: HallRun): HallRun {
    if (!r.watching) return { ...r, ...(results ? { results } : {}) };
    if (results) return { ...watched(r), results: { ...results, rows: results.rows.map((p) => ({ ...p, me: false })) } };
    if (!GAMES[r.game].world) return r;
    if (run?.is.id !== r.id || !r.players.some((p) => p.address === follows)) {
      if (run?.is.id === r.id) ui?.is.update(null, now());
      const worth = (p: HallRun["players"][number]): number => (p.out ? -1 : p.points);
      follows = r.players.reduce<HallRun["players"][number] | undefined>((a, b) => (a && worth(a) >= worth(b) ? a : b), undefined)?.address ?? "";
    }
    return { ...r, players: r.players.map((p) => ({ ...p, me: p.address === follows })) };
  }

  const countKey = (r: HallRun): string => `hall:${r.id}`;
  /** Alone nobody waits for anybody. */
  const counted = (r: HallRun): boolean => r.mode === "together";

  /** What a run changes in the room, once that room is on screen. */
  function arrange(): void {
    const at = inRoom && run ? run.is : null;
    ui?.is.update(at, now());
    game.setWalkHeld(!!at && inIt(at) && (at.phase === "gather" || !!ui?.is.held(at)));
    if (inRoom !== elsewhere) host.elsewhere?.((elsewhere = inRoom));
    if (!at) worldShown = false;
    if (inRoom) game.requestRenderFor(400);
  }

  /** Next to the card, all of the floor is in sight. */
  function frameStage(): void {
    // Where things are on the page is slow to ask, and seldom changes.
    if (now() - measuredAt < 200) return;
    measuredAt = now();
    const how = shows();
    const area = how === "none" ? null : run && ui && !ui.is.world ? ui.is.stage(run.is) : lobby ? LOBBY_AREA : null;
    if (!area) return game.setStageView(null);
    const view = host.parent.getBoundingClientRect();
    const size = `${view.width}x${view.height}|${how}`;
    if (size !== viewSize) cardHeight = 0;
    viewSize = size;
    const box = card.getBoundingClientRect();
    if (box.height) cardHeight = Math.max(cardHeight, box.bottom - view.top);
    if (panel.open) {
      // Room for invites over the heads of those at the back, and for the chat at the front.
      const { left, top, height } = panel.side.getBoundingClientRect();
      const below = left - view.left < view.width / 3;
      const insets = { top: Math.max(cardHeight + 30, view.height < 480 ? 56 : 92), left: 8, right: 8, bottom: view.height < 480 ? 44 : 60 };
      if (below) insets.bottom = view.bottom - top + 10;
      else if (height) insets.right = view.right - left + 8;
      return game.setStageView({ area, insets });
    }
    // On a phone held sideways the card is at the left, and the floor has all the height.
    const beside = document.documentElement.classList.contains("nspace-mobile-landscape");
    // Upright, how it goes stands below the floor and not on it.
    const about = info.isOpen && !info.covers ? info.root.getBoundingClientRect().top : 0;
    const below = about > view.top + view.height / 3 ? view.bottom - about + 10 : 16;
    game.setStageView({ area, insets: beside ? { top: 10, bottom: 10, left: CARD_WIDTH, right: 0 } : { top: cardHeight + 4, bottom: below, left: 0, right: 0 } });
  }

  function renderHud(): void {
    const how = shows();
    const at = how === "none" || !run ? null : run.is;
    const world = !!at && !!ui?.is.world;
    const social = how === "lobby" || (how === "out" && !world);
    const { classList } = host.parent;
    classList.toggle("hud--game", how !== "none");
    // Whoever begins to play is not left typing.
    if (!social && classList.contains("hud--lobby")) (document.activeElement as HTMLElement | null)?.blur?.();
    classList.toggle("hud--lobby", social);
    own.hidden = !at || how === "end" || at.phase === "choose" || over.open || world;
    aside.hidden = !world || (how !== "watch" && how !== "out") || at?.phase === "over";
    if (!aside.hidden && cheers.row.parentElement !== aside) aside.append(cheers.row);
    if (social) renderLobby(how === "out");
    else panel.hide();
    if (at && (how === "play" || how === "end" || how === "watch" || (how === "out" && world))) {
      runClosed ??= layerOpened("hall-run", () => {
        leave();
        return true;
      });
    } else {
      runClosed?.();
      runClosed = null;
    }
    measuredAt = 0;
    if (!at || !ui) return;
    if (at.phase === "over" && (how === "end" || how === "watch")) return renderResults(at);
    meter.show(own.hidden || at.phase === "gather" || at.phase === "over" ? null : at, ui.is.meters?.(at) ?? {}, !inIt(at));
    if (own.hidden) return;
    const task = taskOf(at, ui.is);
    const key = `${at.id}|${at.view.round}|${task.text}`;
    if (key !== said) {
      said = key;
      // A new element comes in from the beginning.
      redraw(card, el("p", `cwx-task${task.tone ? ` is-${task.tone}` : ""}${task.wordless ? " is-wordless" : ""}`, task.mark, el("span", "", task.text)));
    }
    tickLine();
  }

  function taskOf(at: HallRun, is: HallGameUi): HallTask {
    if (at.phase === "gather" && at.mode === "together") return { text: t("hall.gather") };
    // From the lobby. Those who played have results of their own on screen.
    if (at.phase === "over") return { text: String(endingOf(at).title), tone: "good" };
    return is.task(at);
  }

  function renderResults(at: HallRun): void {
    const end = theEnd();
    if (ended !== at.id || !end.open) {
      ended = at.id;
      endedAt = now();
      const mine = at.results?.rows.find((r) => r.me);
      if (host.signIn && at.mode === "alone" && mine) keepGuestBest(at.game, mine.points);
      end.show(endingOf(at), now());
    }
    goAgain = null;
    if (!inIt(at)) return end.below(el("div", "cwx-buttons", button("leave", "cw-btn cw-btn--primary", t("hall.back"), leave)));
    const together = at.mode === "together";
    // Those who played with them may have invited already.
    const others = together ? Math.max(0, ...(lobby?.invites ?? []).map((i) => (i.players.length < lobby!.max ? i.players.length : 0))) : 0;
    // Only somebody with an account can invite. Until then a guest goes on alone.
    const waits = !!host.signIn && together && !others;
    goAgain = () => {
      play(at.game, together && !waits ? "together" : "alone");
      if (!together) end.push(now());
    };
    const again = button("again", "cw-btn cw-btn--primary", at.mode === "daily" || waits ? t("hall.over.alone") : others ? t("hall.over.againWith", { n: others }) : t("hall.again"), goAgain);
    end.below(el("div", "cwx-buttons", button("leave", "cw-btn", t("hall.leave"), leave), button("choose", "cw-btn", t("hall.menu"), () => send({ op: "choose" })), again));
  }

  /** The ways to play, and who else is about to. The people themselves are on the floor beside it. */
  function renderLobby(isOut: boolean): void {
    // Not while they cannot see it: it comes up when they have landed.
    covered = !!host.covered?.();
    if (!lobby || (covered && !panel.open)) return;
    if (cheers.row.parentElement !== panel.side) panel.side.append(cheers.row);
    const { game: id, invites, runs, min, max } = lobby;
    const c = cardOf(id);
    const own = (s: HallStanding | undefined, text: string): Child => s && el("span", "cwx-own", text);
    const guest = !!host.signIn;
    const best = guest ? guestBests()[id] : c?.best?.points;
    const locked = (): Child[] => [el("span", "", t("guest.withAccount"))];
    const ways: HallWay[] = [
      {
        mode: "alone", name: t("hall.mode.alone"), picture: demo(id, "way", false, 0),
        facts: [!!best && el("span", "cwx-own", t("hall.yourBest", { points: points(best) }))],
      },
      {
        mode: "daily", name: t("hall.mode.daily"), picture: demo(id, "way", false, 1), done: !!c?.dailyDone, locked: guest,
        facts: guest ? locked() : [own(c?.today, t("hall.yourToday", { points: points(c?.today?.points ?? 0) })), el("span", "", c?.dailyDone ? t("hall.dailyNext", { time: untilTomorrow() }) : t("hall.oneTry"))],
      },
      {
        mode: "together", name: t("hall.mode.together"), picture: demo(id, "way", true, 3), badge: !guest && el("span", "cwx-people", icon("people"), `${min}–${max}`), locked: guest,
        facts: guest ? locked() : [own(c?.wins, t("hall.wins", { n: c?.wins?.points ?? 0 }))],
      },
    ];
    panel.show({ title: name(id), ways, invites, runs, min, max, out: isOut, canOpen: !guest && lobby.guests === true }, lands);
    lands = false;
  }

  /** Only what changes with the clock. */
  function tickLine(): void {
    if (!run || !ui) return;
    const since = now() - run.at;
    const clock = ui.is.clock(run.is);
    const left = clock ? Math.max(0, clock.leftMs - since) / Math.max(1, clock.totalMs) : 0;
    // When everybody has chosen, it is seen to run out faster.
    lineLeft = left < lineLeft - 0.03 && clock ? lineLeft + (left - lineLeft) * 0.2 : left;
    time.hidden = !clock;
    time.style.setProperty("--left", lineLeft.toFixed(4));
    time.classList.toggle("is-soon", !!clock && clock.leftMs - since < 1000);
    const ready = Math.max(1, Math.ceil((run.is.leftMs - since) / 1000));
    const text = !counted(run.is) ? "" : run.is.phase === "ready" ? (ready > 3 ? "" : String(ready)) : now() < goUntil ? t("hall.go") : "";
    veil.classList.toggle("is-gone", now() >= veilUntil);
    if (count.textContent !== text) count.textContent = text;
    count.hidden = !text;
  }

  function frame(): void {
    const at = now();
    // A welcome is worked through while the next messages already come in.
    const there = (!!run || !!lobby) && isHallRunRoom(game.getRoomId());
    if (there !== inRoom) {
      inRoom = there;
      lands = there;
      arrange();
      renderHud();
      if (there && run?.is.phase === "ready" && counted(run.is)) host.countIn?.(countKey(run.is), run.is.leftMs - (at - run.at));
    }
    frameStage();
    if (covered && !host.covered?.()) {
      covered = false;
      renderHud();
    }
    if (inRoom && run) {
      if (inIt() && run.is.phase === "gather" && told !== run.is.id && !game.isRoomHeld() && !game.isRoomChangePending()) {
        told = run.is.id;
        host.send({ type: "hall", op: "ready" });
      }
      const drawn = ui?.is.frame(at) ?? false;
      if (ui?.is.turned?.(run.is)) renderHud();
      worldShown = drawn && !!ui?.is.world;
      const goneAt = run.is.phase === "go" && !over.open ? ui?.is.goneAt?.(run.is) : null;
      if (goneAt && at >= goneAt) {
        over.begin(at);
        renderHud();
      }
      if (!/over|choose/.test(run.is.phase)) {
        tickLine();
        if (!worldShown) game.requestRenderFor(120);
      }
    }
    walk.frame(at);
    doorways.show(game.getRoomId() === EXPERIENCE_HALL_ROOM_ID);
    enterDoorway();
  }

  /** Walking into a doorway opens the window of its game. */
  function enterDoorway(): void {
    const me = game.getRoomId() === EXPERIENCE_HALL_ROOM_ID ? game.getSelfPosition() : null;
    const tile = me && { x: Math.round(me.x), z: Math.round(me.z) };
    const key = tile ? `${tile.x},${tile.z}` : "";
    if (key === lastTile) return;
    lastTile = key;
    const id = doorways.at(tile);
    if (id && !inRoom) show(id);
  }

  /* ---------------- from the server ---------------- */

  function receive(msg: ServerMessage): void {
    if (msg.type === "welcome") {
      // What still holds is said again right after it.
      lobby = invite = null;
      setRun(null);
      if (isOpen) close();
      renderChip();
      return;
    }
    if (msg.type !== "hall") return;
    const m = msg as HallMessage;
    switch (m.kind) {
      case "games":
        cards = { is: m, at: now() };
        doorways.set(m.doorways);
        break;
      case "live":
        if (!cards) return;
        cards = { is: { ...cards.is, dayEndsInMs: cards.is.dayEndsInMs - (now() - cards.at), games: cards.is.games.map((c) => ({ ...c, ...m.games.find((g) => g.id === c.id) })) }, at: now() };
        break;
      case "boards":
        boards.set(m.game, m.boards);
        break;
      case "lobby":
        // Sent home by the server: the same way out as by the button.
        if (!m.lobby && inRoom && doorBack()) host.outOf?.(doorBack()!, inPicture());
        lobby = m.lobby;
        renderChip();
        break;
      case "invite":
        invite = m.invite;
        return renderChip();
      case "cheer": return cheers.came(m.cheer, m.address);
      case "run": return setRun(m.run);
      case "note": return host.toast(t(`hall.note.${m.note}`));
    }
    doorways.say((id) => {
      const c = cardOf(id);
      return { name: name(id), live: c ? live(c) : "" };
    });
    game.requestRenderFor(200);
    renderWindow();
    if (inRoom) renderHud();
  }

  /** "i" says how it goes, also in the middle of it. At the end Enter and Space go again. */
  function keyed(e: KeyboardEvent): void {
    const again = e.code === "Enter" || e.code === "Space";
    if ((e.code !== "KeyI" && !again) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
    const how = shows();
    if (again) {
      if (how !== "end" || info.isOpen || document.activeElement instanceof HTMLButtonElement) return;
      e.preventDefault();
      e.stopPropagation();
      // Whoever was still pressing it in the game does not mean this.
      if (now() - endedAt > AGAIN_AFTER_MS) goAgain?.();
      return;
    }
    if (how !== "play" && how !== "end" && how !== "watch") return;
    e.preventDefault();
    e.stopPropagation();
    aboutRun();
  }
  window.addEventListener("keydown", keyed, true);

  function forget(): void {
    close();
    info.close();
    lobby = invite = null;
    setRun(null);
    cards = null;
    boards.clear();
    quiet.clear();
    doorways.set([]);
    cheers.clear();
    inRoom = false;
    arrange();
    renderHud();
    renderChip();
    game.setStageView(null);
  }

  function playing(): boolean {
    return !!run && inIt() && run.is.phase !== "over";
  }

  return {
    open,
    close,
    receive,
    frame,
    reset: forget,
    playing,
    calls,
    called,
    // Not while a room comes or goes: that needs its pictures.
    hidesRoom: () => worldShown && inRoom && !!run && (!inIt() || run.is.phase !== "gather" || told === run.is.id) && !host.covered?.() && !game.isRoomChangePending() && !game.isRoomWarping(),
    dispose() {
      forget();
      ui?.is.dispose();
      for (const d of demos.values()) d.dispose();
      doorways.dispose();
      over.dispose();
      panel.dispose();
      info.dispose();
      walk.dispose();
      window.removeEventListener("keydown", keyed, true);
      cheers.dispose();
      aside.remove();
      win.destroy();
      own.remove();
      host.parent.classList.remove("hud--game", "hud--lobby");
      top.remove();
    },
  };
}
