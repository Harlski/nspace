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
import { topWindow } from "../ui/oneWindow.js";
import { button, el, icon, redraw } from "./coursesDom.js";
import { pressAnyhow } from "./press.js";
import { HallAsk } from "./hallAsk.js";
import { HallCheers } from "./hallCheers.js";
import { NewsClock, TimeLine } from "./hallClock.js";
import { Demo, type DemoOptions } from "./hallDemo.js";
import { HallDoorways } from "./hallDoorways.js";
import { PastDays, boardRow, gamesList } from "./hallBoard.js";
import { faceOf } from "./hallFaces.js";
import { GAMES } from "./hallGames.js";
import { HallInfo, howTo } from "./hallInfo.js";
import { countsRooms, worthOf, worthText } from "./hallWorth.js";
import { HallLobbyPanel, type HallWay } from "./hallLobby.js";
import { HallMeter, infoButton } from "./hallMeter.js";
import { RoomWalk } from "./hallWalk.js";
import { HallOver, endingOf, placeText, type EndScreen } from "./hallOver.js";
import {
  EXPERIENCE_HALL_ROOM_ID, GAME_COLORS, HALL_MODES, isHallRunRoom,
  type HallAfter, type HallArea, type HallBoards, type HallCard, type HallGameId, type HallGameUi, type HallInviteAway, type HallLobby, type HallMessage, type HallMode, type HallReplay, type HallRun, type HallStanding, type HallTask,
} from "./hallTypes.js";
import { gameLink } from "../invite/gameLink.js";
import { shareLink } from "./hallShare.js";
import { Show } from "./worlds/show.js";
import { WorldShell } from "./worlds/shell.js";
import type { Insets } from "./worlds/stage.js";
import type { OnScreen } from "./worlds/world.js";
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
/** So long the title of a game stays while a room changes under it. */
const BETWEEN_MS = 4000;
/** They leave a game that is played in a room: its floor is covered until the next one is there, or for so long. */
const LEAVES_MS = 2500;
/** So long Enter and Space do not go again yet. */
const AGAIN_AFTER_MS = 900;
/** A button that says something else now still does what it said, for so long. */
const OFFERED_MS = 900;
/** From one way to play to the next with the keys. */
const STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1, KeyA: -1, KeyD: 1, KeyW: -1, KeyS: 1 };
/** Something from the server, and when it came. */
type Came<T> = { is: T; at: number };

/** `from`: the place on the board before, null without one. */
type Fresh = { game: HallGameId; mode: HallMode; from: number | null };

type Page = "how" | "days" | "games";
type Seen = { is: { close(): void } | null };

/** What is on screen. `play`: they are in a game. `out`: they are not any more, and it goes on. `watch`: a game in a world of its own. */
type Shows = "none" | "play" | "end" | "lobby" | "out" | "watch";

/** For whoever jumps in through a banner. */
export type HallWayIn = {
  /** They are in the air: what the game needs can come already. */
  expects(id: string): void;
  /** Where they are in the picture of its world. Undefined: nothing has been drawn yet. Null: it is played in the room itself. */
  landing(): OnScreen | null | undefined;
};

export function createHall(host: WorldHost): Required<Pick<WorldController, "open" | "close" | "reset" | "dispose" | "receive" | "frame" | "hidesRoom" | "covers" | "roomShown" | "playing" | "calls" | "called">> & HallWayIn {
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
  /** Invites that this player does not want to hear about, and who asked them. */
  const quiet = new Set<string>();
  const quietKey = (i: HallInviteAway): string => `${i.id}:${i.by?.address ?? ""}`;
  /** The game they are in, or that they see from the lobby. */
  let run: Came<HallRun> | null = null;
  const news = new NewsClock();
  /** While they wait for others: the floor of the game, to walk about on. Only in a game with a world of its own. */
  let floor: Came<HallRun> | null = null;
  /** They are about to have a game of their own: what they want to do with it. */
  let begins: "people" | "share" | { ask: string } | null = null;
  /** What the large button said until a moment ago: they may have pressed it just as somebody else began. */
  let offered = { id: 0, until: 0 };
  /** The title has been there since they left their room: then that is one step back from waiting with others. */
  let sawTitle = false;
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
  const line = new TimeLine();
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
  /** The way to play that is chosen in the lobby. Null: whichever fits best. */
  let way: HallMode | null = null;
  /** What takes the place of the results there: how it goes, days that are over, or the best games with others. */
  let page: Page | null = null;
  /** A game that is over is looked at again (`hallReplay.ts`). Null: it is being loaded. */
  let replay: Seen | null = null;
  /** What goes on behind the title of a game with a world of its own, and since when nobody needs it. */
  let played: { of: HallGameId; is: Show | null } | null = null;
  let leftAt: number | null = null;
  /** A run alone that they left with the button: what they had before it, until the board says what came of it. */
  let quitted: { game: HallGameId; mode: HallMode; points: number; place: number | null } | null = null;
  /** It was better than ever. The title shows that on its board. */
  let fresh: Fresh | null = null;
  /** The game whose results are on their way. */
  let asked: HallGameId | null = null;
  /** Each picture once, so it goes on where it was when the window is drawn again. */
  const demos = new Map<string, Demo>();

  const doorways = new HallDoorways(game, (id) => show(id));
  /** Not in the world of a game, which hears the keys itself. */
  const walk = new RoomWalk(game, () => {
    const how = shows();
    if (info.covers || isOpen || replay || titled()) return false;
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
  const days = new PastDays((id, before) => send({ op: "history", game: id, ...(before ? { before } : {}) }));
  const turn = (to: Page | null): void => {
    page = to;
    // There can be another one since they looked last.
    if (to === "days") days.forget();
    renderHud();
  };
  const panel = new HallLobbyPanel(host.parent, cheers.row, {
    pick: (to) => {
      way = to;
      turn(null);
    },
    play: start,
    join,
    start: () => send({ op: "start" }),
    own: () => begin("people", true),
    no: decline,
    ask: (address) => send({ op: "ask", address }),
    howPage: () => (lobby ? howPage(lobby.game, "together") : el("div")),
    watch: (id) => send({ op: "watch", id }),
    how: () => turn(page ? null : "how"),
    more: () => turn(wayNow() === "daily" ? "days" : "games"),
    replay: look,
    leave,
    guests: (on) => send({ op: "guests", on }),
    remove: (address) => send({ op: "remove", address }),
    rules: (rules) => send({ op: "rules", rules }),
    share: () => void share(),
    signIn: () => host.signIn?.(),
  });
  const asks = new HallAsk(host.parent, { join, no: decline });
  const info = new HallInfo(host.parent, (id, together) => demo(id, "page", together, 0, "info"));
  const aboutRun = (): void => {
    const r = run?.is;
    if (r && r.phase !== "choose") info.toggle(r.game, { beside: r.phase !== "over", mode: r.mode });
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
  const exit = button("leave", "cww-exit", null, () => {});
  pressAnyhow(exit, leave);
  exit.innerHTML = CLOSE_ICON;
  exit.setAttribute("aria-label", t("hall.leave"));
  /** Over the floor until the room behind it is complete, so nobody sees it being built. */
  const veil = el("div", "cwx-veil is-gone");
  let veilUntil = 0;
  const meter = new HallMeter((level) => host.cue?.(level === 2 ? "won" : "step"));
  const own = el("section", "cwx-alone", veil, time, meter.root, card, count, exit, infoButton(aboutRun));
  own.hidden = true;
  host.parent.append(own);
  const chip = el("div", "cwc-chip");
  chip.hidden = true;
  const top = el("div", "cwc cwc-notes cwx-notes", chip);
  notes(host.parent).append(top);

  const now = (): number => performance.now();
  const name = (id: HallGameId): string => t(`hall.game.${id}`);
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
    if (!host.send({ type: "hall", ...msg })) tell(t("hall.offline"));
  };
  function play(id: HallGameId, how: HallMode): void {
    fresh = quitted = null;
    if (host.signIn && how === "daily") return host.signIn();
    // The server does not keep what a guest got to.
    const best = host.signIn && how === "alone" ? guestBests()[id] : undefined;
    send({ op: "play", game: id, mode: how, ...(best ? { best } : {}) });
  }
  /** The large button of the lobby. It starts at once: how a game goes is one press away. */
  function start(): void {
    if (!lobby) return;
    const mine = party();
    // The same key in a party: whoever asked begins, as soon as there are enough.
    if (mine) return void (mine.mine && mine.players.length >= lobby.min && send({ op: "start" }));
    const to = wayNow();
    const waits = to === "together" ? (openInvites()[0]?.id ?? (now() < offered.until ? offered.id : 0)) : 0;
    if (waits) return join(waits);
    if (host.signIn && to !== "alone") return host.signIn();
    if (to === "together") return begin("people");
    page = null;
    play(lobby.game, to);
    renderHud();
  }
  /** Those who wait already, and where this player can still come. Games with guests are not what they came for. */
  const openInvites = () => (lobby?.invites ?? []).filter((i) => !i.joined && i.players.length < lobby!.max && !(lobby!.guests && i.guests));
  /** A game with others that this player starts. `own`: although somebody waits already. */
  function begin(then: typeof begins, own = false): void {
    if (!lobby) return;
    if (host.signIn) return host.signIn();
    begins = then;
    page = null;
    fresh = quitted = null;
    send({ op: "play", game: lobby.game, mode: "together", ...(own ? { own: true } : {}) });
  }
  function decline(id: number): void {
    if (invite?.id === id) quiet.add(quietKey(invite));
    if (invite?.id === id && invite.by) host.send({ type: "hall", op: "decline", id });
    renderChip();
    if (inRoom) renderHud();
  }
  /** Where it is seen: on the title of a game nothing of Space is. */
  function tell(text: string): void {
    if (panel.open && !host.covered?.()) panel.tell(text);
    else host.toast(text);
  }
  /** The link to the game that they are in: whoever opens it is brought to it. */
  async function share(): Promise<void> {
    const mine = party();
    if (!mine) return begin("share");
    const { code } = mine;
    if (!code || !lobby) return;
    await shareLink(name(lobby.game), gameLink(code), t("hall.link.copied"), tell);
  }
  /** How a game went, over everything else. */
  function look(id: number): void {
    if (replay || playing()) return;
    send({ op: "replay", id });
  }
  function see(said: HallReplay): void {
    if (replay || playing()) return;
    const mine: Seen = (replay = { is: null });
    const over = (): void => {
      if (replay !== mine) return;
      replay = null;
      goElsewhere();
    };
    void import("./hallReplay.js").then(({ showReplay }) => showReplay(host.parent, said, over, {
      shared: () => send({ op: "share", id: said.id }),
      sound: { desk: () => host.desk?.() ?? null, cue: (what) => host.cue?.(what), countIn: (key, leftMs) => host.countIn?.(key, leftMs) },
    })).then((is) => {
      // Something else has begun meanwhile.
      if (replay !== mine) return is.close();
      mine.is = is;
      goElsewhere();
    }, (error) => {
      console.error("[hall] a replay cannot be shown", error);
      over();
      tell(t("hall.replay.failed"));
    });
  }
  function stopLooking(): void {
    const was = replay;
    replay = null;
    was?.is?.close();
    goElsewhere();
  }

  /** The invite they are in. */
  const party = () => lobby?.invites.find((i) => i.joined);
  function wayNow(): HallMode {
    if (party()) return "together";
    // Somebody waits already: that is the way to play together.
    return way ?? (openInvites().length ? "together" : "alone");
  }
  function join(id: number): void {
    send({ op: "join", id });
  }

  /**
   * One step back, at once: from a game to its lobby, and from there out through the banner when they came in by one.
   */
  function leave(): void {
    const from = shows();
    const shell = titled() ? ui?.is : ui?.is.world;
    const off = from === "watch";
    const inGame = from === "play" || from === "out" || from === "end";
    // Out of the game they wait for. Whoever came right into it from their room has nothing else to go back to.
    const mine = party();
    const quits = from === "lobby" && !!mine && sawTitle;
    const door = off || inGame || quits || !inRoom ? undefined : doorBack();
    const alone = inGame && run && run.is.mode !== "together" && run.is.phase === "go" ? run.is.players.find((p) => p.me) : undefined;
    // The answer takes a moment. Until then it is dark already, and a second press is not one more step back.
    if ((off || (inGame && from !== "end") || (titled() && !door && !quits)) && shell instanceof WorldShell && !shell.leaves()) return;
    if (own.classList.contains("is-leaving") && now() < veilUntil) return;
    if (!host.send({ type: "hall", op: off ? "unwatch" : inGame ? "choose" : quits ? "quit" : "leave" })) {
      if (shell instanceof WorldShell) shell.stays();
      return host.toast(t("hall.offline"));
    }
    if (inGame && from !== "end" && !shell) {
      veilUntil = now() + LEAVES_MS;
      own.classList.add("is-leaving");
    }
    fresh = null;
    // Whoever has just gone away from it does not have to be told that it is there.
    if (mine) quiet.add(`${mine.id}:`);
    // The menu shows what they come from.
    if (inGame && run) way = run.is.mode;
    if (alone && run) keepWhatTheyGot(run.is, alone.points);
    if (door) host.outOf?.(door, inPicture());
    // Nobody has to wonder whether it was for nothing.
    if (alone?.points && run) host.toast(countsRooms(run.is.game, run.is.mode) ? t("hall.leftRooms", { n: alone.points }) : t("hall.left", { points: alone.points }));
  }
  /** It counts, also without seeing its end. */
  function keepWhatTheyGot({ game: id, mode: how, beat }: HallRun, points: number): void {
    if (host.signIn) {
      if (keepGuestBest(id, points)) fresh = { game: id, mode: how, from: null };
    } else quitted = { game: id, mode: how, points: beat?.own ?? 0, place: (how === "alone" && cardOf(id)?.best?.place) || null };
  }
  /** The board is there again after a run that they left. */
  function sawBoard(id: HallGameId, of: HallBoards): void {
    if (quitted?.game !== id || (run && inIt() && run.is.phase === "go")) return;
    const { mode: how, points, place } = quitted;
    quitted = null;
    const at = of[how].findIndex((r) => r.me);
    if (at >= 0 && of[how][at]!.points > points) fresh = { game: id, mode: how, from: place };
  }
  const doorBack = (): string | undefined => run?.is.door ?? lobby?.door;
  /** What lies over the room now. */
  const inPicture = (): HTMLCanvasElement | null => (ui?.is.world ? ui.is.world.picture : over.picture);

  /** The lobby of a game with a world of its own is the title over that world. */
  function titled(): boolean {
    return inRoom && !!lobby && !!GAMES[lobby.game].world && shows() === "lobby";
  }
  function bring(id: HallGameId): void {
    if (ui?.of === id) return;
    ui?.is.dispose();
    ui = {
      of: id,
      is: GAMES[id].ui({ game, cue: (what) => host.cue?.(what), parent: host.parent, play: { act: (msg) => void host.send({ type: "hall", op: "act", ...msg }), leave, desk: () => host.desk?.() ?? null, info: aboutRun } }),
    };
  }
  /** One run after the other, behind the title. It is loaded once for each game. */
  function rest(id: HallGameId): void {
    bring(id);
    const shell = ui!.is;
    if (!(shell instanceof WorldShell)) return;
    if (played?.of !== id) {
      const mine = (played = { of: id, is: null as Show | null });
      void Show.load(id, host.self() ?? "", beside).then((is) => {
        mine.is = is;
        if (played === mine) arrange();
      }, () => {});
    }
    if (played.is) shell.rest(played.is);
  }
  /** Behind the title, or behind those who wait together. */
  function standBy(id: HallGameId): void {
    const w = waitsOn();
    if (!w) return rest(id);
    bring(id);
    if (ui!.is instanceof WorldShell) ui!.is.waits(w.is, w.at, beside);
  }
  /** They have left without a banner to come out of. The world of the game covers the room until the next one is whole. */
  let goesOut = false;
  function putAway(): void {
    leftAt = null;
    worldShown = false;
    if (ui?.is instanceof WorldShell) ui.is[goesOut ? "fadesOut" : "putAway"]();
    goesOut = false;
  }
  /** What the title leaves free of its world. */
  function beside(): Insets {
    if (now() - besideAt < 200) return free;
    besideAt = now();
    return (free = panel.free(host.parent.getBoundingClientRect()) ?? free);
  }
  /** They wait with others, on the floor of the game. */
  const waitsOn = (): Came<HallRun> | null => (floor && party() && floor.is.game === lobby!.game ? floor : null);
  let free: Insets = { top: 80, right: 20, bottom: 20, left: 20 };
  let besideAt = 0;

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

  const pastDays = el("div", "cwx-days");
  /** The same list as long as it says the same, so that nobody loses their place in it. */
  function daysOf(id: HallGameId): HTMLElement {
    const { key, is } = days.of(id, look);
    if (pastDays.dataset.key !== key || !key) {
      pastDays.dataset.key = key;
      redraw(pastDays, ...is());
    }
    return pastDays;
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
    const value = (r: { points: number; moves?: number }): string => (mode === "together" ? t("hall.wins", { n: r.points }) : worthText(r));
    const some = mode === "together" && live(c);
    redraw(
      win.body,
      el("div", "cwx-how", demo(c.id, "page", mode === "together"), badge(c)),
      some && el("p", "cwx-live", some),
      own && el("p", "cwx-own", mode === "together" ? value(own) : t(mode === "daily" ? "hall.yourToday" : "hall.yourBest", { points: value(own) }), placeText(own) && ` · ${placeText(own)}`),
      el("h3", "gw__heading", t(`hall.board.${mode}`)),
      b && !b[mode].length && el("p", "cw-muted cwx-none", t("hall.boardEmpty")),
      b && b[mode].length > 0 && el("ol", "cwx-board", ...b[mode].map((r, i) => boardRow(String(i + 1), r, el("b", "", value(r)), look))),
      mode === "together" && !!b?.games.length && el("h3", "gw__heading", t("hall.games")),
      mode === "together" && !!b?.games.length && gamesList(b, look),
      mode === "daily" && el("h3", "gw__heading", t("hall.days")),
      mode === "daily" && daysOf(c.id)
    );
    redraw(footButtons, button("how", "gw__btn", t("hall.how"), () => info.open(c.id, { mode })), mainButton(c));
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
      // They come to a floor with nobody else on it: then the next thing is to ask somebody.
      if (mode === "together" && !host.signIn) begins = "people";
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
    const i = invite && !quiet.has(quietKey(invite)) ? invite : null;
    const covers = !!run || !!lobby;
    // In a game of the hall nothing of Space is on screen. Somebody who asked just them is still heard, but not while they play.
    // On the title the row of that game says it, right above the button that leads there.
    const said = !!lobby && shows() === "lobby" && !party() && lobby.invites.some((o) => o.id === i?.id);
    asks.show(i?.by && covers && !said && !(run && inIt() && run.is.phase !== "over") && !host.covered?.() ? i : null);
    chip.hidden = !i || covers;
    if (!i || chip.hidden) return;
    const about = el("button", "cwc-chip__text",
      el("strong", "", t("hall.invite.from", { name: (i.by ?? i.players[0])?.name ?? "", game: name(i.game) })),
      el("span", "cw-muted", t("hall.invite.count", { n: i.players.length, max: i.max })));
    about.type = "button";
    about.dataset.id = "about";
    about.addEventListener("click", () => {
      if (host.signIn) return join(i.id);
      show(i.game);
      mode = "together";
      renderWindow();
    });
    const x = button("hide", "cwc-chip__x", null, () => decline(i.id));
    x.setAttribute("aria-label", t("hall.hide"));
    x.innerHTML = CLOSE_ICON;
    redraw(chip, el("span", "cwx-faces", ...i.players.slice(0, 3).map((p) => faceOf(p.address))), about, button("join", "cw-btn cw-btn--primary", t("hall.invite.join"), () => join(i.id)), x);
  }

  /** Over the head of everybody in the lobby who has invited others. About their own game there is the bar at the lower edge. */
  function calls(): GameCall[] {
    if (!lobby || shows() !== "lobby" || host.covered?.()) return [];
    const { max, min } = lobby;
    return lobby.invites.flatMap((i): GameCall[] => {
      const address = i.players[0]!.address;
      const at = i.joined ? null : game.playerCardAnchor(address);
      if (!at) return [];
      return [{ kind: "hall", address, isSelf: i.mine, party: i.players.map((p) => p.address), joined: i.joined, x: at.x, y: at.y, hall: { id: i.id, title: t("hall.mode.together"), count: t("hall.invite.count", { n: i.players.length, max }), ready: i.players.length >= min, full: i.players.length >= max } }];
    });
  }
  function called(action: string, id: number): void {
    if (action === "start") send({ op: "start" });
    else if (action === "join") join(id);
  }

  /* ---------------- a run ---------------- */

  function setRun(said: HallRun | null, at = now()): void {
    const before = run?.is;
    const next = said && watched(said);
    // Out of it, also when the others go on in the same place.
    if (own.classList.contains("is-leaving") && (before?.id !== next?.id || (next && !inIt(next)))) {
      own.classList.remove("is-leaving");
      veilUntil = Math.min(veilUntil, now());
    }
    run = next && { is: next, at };
    if (next && inIt(next) && isOpen && next.phase !== "over") close();
    if (next && inIt(next) && !/choose|over/.test(next.phase)) stopLooking();
    // What covers the floor is gone when it begins. In the lobby the server says again and again that there is no run yet.
    if ((before && before.phase !== "choose" && before.id !== next?.id) || (next && next.phase !== before?.phase && !/go|choose/.test(next.phase))) info.close();
    // Again starts on the same floor. Everything else is another room.
    if (before && before.id !== next?.id) game.forgetWalkGoal();
    if (before?.phase === "over" && inIt(before) && (next?.phase !== "over" || !inIt(next))) theEnd().leave(!!next, now());
    else if (!next) theEnd().leave(false, now());
    if (next) bring(next.game);
    // The board of a game can be another one after it.
    if (before && before.id !== next?.id && inIt(before) && before.phase !== "choose") {
      page = null;
      boards.delete(before.game);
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
    // From one room of the game to the next its world stays where it is, so nobody sees it being built again.
    if (titled()) standBy(lobby!.game);
    else if (at || !(ui?.is instanceof WorldShell)) ui?.is.update(at, now());
    leftAt = at || titled() ? null : (leftAt ?? now());
    game.setWalkHeld(!!at && inIt(at) && (at.phase === "gather" || !!ui?.is.held(at)));
    goElsewhere();
    if (!at) worldShown = false;
    if (inRoom) game.requestRenderFor(400);
  }

  /** In a game, or in a replay of one: nothing of Space is heard, and nothing comes in between. */
  function goElsewhere(): void {
    const yes = inRoom || !!replay?.is;
    if (yes !== elsewhere) host.elsewhere?.((elsewhere = yes));
  }

  /** Next to the card, all of the floor is in sight. */
  function frameStage(): void {
    if (titled()) return game.setStageView(null);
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
    // On a phone held sideways the card is at the left, and the floor has all the height.
    const beside = document.documentElement.classList.contains("nspace-mobile-landscape");
    if (panel.open && how === "out") {
      const below = Math.max(8, view.bottom - panel.side.getBoundingClientRect().top + 6);
      return game.setStageView({ area, insets: beside ? { top: 10, bottom: 10, left: CARD_WIDTH, right: 0 } : { top: cardHeight + 4, bottom: below, left: 0, right: 0 } });
    }
    if (panel.open) {
      // Room for invites over the heads of those at the back, and for the chat at the front.
      const { right, top, width, height } = panel.side.getBoundingClientRect();
      const insets = { top: Math.max(cardHeight + 30, view.height < 480 ? 56 : 92), left: 8, right: 8, bottom: view.height < 480 ? 44 : 60 };
      if (party() && how === "lobby") insets.bottom = Math.max(insets.bottom, panel.free(view)?.bottom ?? 0);
      else if (width > view.width * 0.7) Object.assign(insets, { top: Math.max(insets.top, 124), bottom: view.bottom - top + 10 });
      else if (height) insets.left = right - view.left + 8;
      return game.setStageView({ area, insets });
    }
    // Upright, how it goes stands below the floor and not on it.
    const about = info.isOpen && !info.covers ? info.root.getBoundingClientRect().top : 0;
    const below = about > view.top + view.height / 3 ? view.bottom - about + 10 : 16;
    game.setStageView({ area, insets: beside ? { top: 10, bottom: 10, left: CARD_WIDTH, right: 0 } : { top: cardHeight + 4, bottom: below, left: 0, right: 0 } });
  }

  function renderHud(): void {
    const how = shows();
    const at = how === "none" || !run ? null : run.is;
    const world = !!at && !!ui?.is.world;
    // Whoever waits for a game of their own sees the others play, and is told nothing about it.
    const apart = how === "lobby" && (!!party() || !!at?.results?.dropped);
    const social = how === "lobby" || (how === "out" && !world);
    const { classList } = host.parent;
    classList.toggle("hud--game", how !== "none");
    // Whoever begins to play is not left typing.
    if (!social && classList.contains("hud--lobby")) (document.activeElement as HTMLElement | null)?.blur?.();
    classList.toggle("hud--lobby", social);
    // All of the floor is still in sight, with the same things around it as before.
    classList.toggle("hud--out", social && how === "out");
    classList.toggle("hud--title", titled());
    // Who waits with others can talk to them.
    classList.toggle("hud--party", how === "lobby" && !!party());
    own.hidden = !at || how === "end" || at.phase === "choose" || over.open || world || apart;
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
    if (at.mode === "together") return renderAfter(at, end);
    goAgain = () => {
      play(at.game, "alone");
      end.push(now());
    };
    const again = button("again", "cw-btn cw-btn--primary", at.mode === "daily" ? t("hall.over.alone") : t("hall.again"), goAgain);
    end.below(el("div", "cwx-buttons", button("choose", "cw-btn", t("hall.menu"), leave), again));
  }
  /** With others: nobody has to leave the picture to play again. The others see that somebody wants to, and it begins with them. */
  function renderAfter(at: HallRun, end: EndScreen): void {
    const { again, gone, more } = at.after ?? ({ again: [], gone: [], more: [], startsInMs: null } satisfies HallAfter);
    end.after(at.after, now());
    const me = at.players.find((p) => p.me)?.address ?? host.self() ?? "";
    const wants = again.includes(me);
    const others = again.length - Number(wants) + more.length;
    // Somebody else wants to: that can be heard as well.
    if (others > calling.n && calling.of === at.id) host.cue?.("step");
    calling = { of: at.id, n: others };
    const left = startsIn(at);
    const waits = wants && left === null ? secondsOf(at.after?.waitsMs) : null;
    // Nobody is here any more who could want to: they go on to where others find them.
    const alone = !others && gone.length >= at.players.length - 1;
    const [other, ...rest] = at.results?.with ?? (at.results?.rows ?? []).filter((r) => r.address !== me);
    const only = alone && !rest.length ? other : undefined;
    const says = wants ? (left !== null ? t("hall.over.starts", { n: left }) : alone ? t("hall.over.looks") : t("hall.gather")) : others ? t("hall.over.againWith", { n: others }) : alone && !host.signIn ? (only ? t("hall.over.ask", { name: only.name }) : t("hall.invite.ask")) : t("hall.again");
    afterSaid = `${at.id}|${left ?? secondsOf(at.after?.waitsMs)}`;
    goAgain = () => {
      if (alone) begins = only ? { ask: only.address } : "people";
      send({ op: "again", on: true });
    };
    const b = button("again", `cw-btn cw-btn--primary${wants ? " is-waiting" : ""}`, says, () => (wants ? send({ op: "again", on: false }) : goAgain?.()));
    b.setAttribute("aria-pressed", String(wants));
    const small = wants ? waits : left;
    if (small !== null) b.append(el("small", "cwx-left", String(small)));
    end.below(
      more.length > 0 && el("p", "cwx-joined", el("span", "cwx-faces", ...more.slice(0, 3).map((p) => faceOf(p.address))), more.length > 1 ? t("hall.waiting", { n: more.length }) : t("hall.here.came", { name: more[0]!.name })),
      el("div", "cwx-buttons", button("choose", "cw-btn", t("hall.menu"), leave), b)
    );
  }
  /** How many others want to play again, as it was last. */
  let calling = { of: 0, n: 0 };
  /** What the button said of the time. */
  let afterSaid = "";
  const secondsOf = (ms: number | null | undefined): number | null => (ms === null || ms === undefined || !run ? null : Math.max(1, Math.ceil((ms - (now() - run.at)) / 1000)));
  const startsIn = (at: HallRun): number | null => secondsOf(at.after?.startsInMs);

  /** The ways to play, and who else is about to. The people themselves are on the floor beside it. */
  function renderLobby(isOut: boolean): void {
    // Not while they cannot see it: it comes up when they have landed.
    covered = !!host.covered?.();
    if (!lobby) return;
    const { game: id, invites, runs, min, max } = lobby;
    const c = cardOf(id);
    const guest = !!host.signIn;
    const b = boards.get(id);
    if (!b && asked !== id) {
      asked = id;
      send({ op: "boards", game: id });
    } else if (b) asked = null;
    const of = (s: HallStanding | undefined): HallWay["own"] => (s ? { points: s.points, moves: s.moves, place: s.place } : null);
    const best = guestBests()[id];
    const mode = wayNow();
    // It does not turn under their finger when the others have begun.
    if (mode === "together") way = mode;
    const first = mode === "together" ? openInvites()[0] : undefined;
    if (first) offered = { id: first.id, until: Infinity };
    else if (offered.until === Infinity) offered.until = now() + OFFERED_MS;
    const play = t("hall.play");
    const locked = t("guest.signIn");
    const ways: HallWay[] = [
      { mode: "alone", name: t("hall.mode.alone"), go: play, own: guest ? (best ? { points: best, place: null } : null) : of(c?.best) },
      {
        mode: "daily", name: t("hall.mode.daily"), go: guest ? locked : c?.dailyDone ? t("hall.dailyNext", { time: untilTomorrow() }) : play, done: !!c?.dailyDone, locked: guest, own: of(c?.today),
        fact: guest ? t("guest.withAccount") : c?.dailyDone ? undefined : t("hall.oneTry"),
      },
      {
        mode: "together", name: t("hall.mode.together"), go: guest ? locked : t("hall.invite.ask"), locked: guest, own: of(c?.wins),
        fact: t("hall.players", { min, max }),
      },
    ];
    panel.show({
      game: id, title: name(id), world: titled(), ways, mode, boards: b, invites, here: lobby.here, people: lobby.people, runs, min, max, out: isOut, live: !!run && run.is.phase !== "choose", canOpen: !guest && lobby.guests === true,
      worth: (m, r) => (m === "together" ? el("b", "", t("hall.wins", { n: r.points })) : worthOf(r)),
      page: party() ? null : page === "how" ? howPage(id, mode) : page === "days" ? daysOf(id) : page === "games" && b ? bestGames(b) : null,
      more: mode === "daily" ? t("hall.days") : mode === "together" && b?.games.length ? t("hall.games") : null,
      guest, startsIn: goesOnIn(), back: sawTitle,
      asks: invite?.by && !quiet.has(quietKey(invite)) ? { id: invite.id, name: invite.by.name } : null,
      fresh: fresh?.game === id && fresh.mode === mode ? { from: fresh.from } : null,
    }, lands, covered);
    const mine = party();
    if (!mine && !covered && !isOut) sawTitle = true;
    if (begins && mine && !covered) {
      // Somebody was there already: then nobody has to be looked for.
      if (begins === "share") void share();
      else if (typeof begins === "object") {
        const { ask } = begins;
        if (lobby.people.some((p) => p.address === ask && p.ask === "can")) send({ op: "ask", address: ask });
        else panel.see("people");
      } else if (mine.mine && mine.players.length < min) panel.see("people");
      begins = null;
    }
    honour(id);
    if (!covered) lands = false;
  }
  /** The next game of those they wait with begins by itself. */
  const goesOnIn = (): number | null => {
    const ms = party()?.startsInMs;
    return ms === undefined ? null : Math.max(1, Math.ceil((ms - (now() - lobbyAt)) / 1000));
  };
  let lobbyAt = 0;
  let startsSaid: number | null = null;
  /** Once, when the title is there. */
  function honour(id: HallGameId): void {
    const shell = ui?.is;
    if (!fresh || fresh.game !== id || honoured === fresh || covered || !titled() || !worldShown || !(shell instanceof WorldShell)) return;
    honoured = fresh;
    shell.celebrate(boards.get(id)?.[fresh.mode][0]?.me && !host.signIn ? 2 : 1);
  }
  let honoured: Fresh | null = null;
  /** The same page as long as it is about the same thing, so its picture goes on. */
  let howIs: { key: string; is: HTMLElement } | null = null;
  let gamesIs: { of: HallBoards; is: HTMLElement } | null = null;
  function bestGames(of: HallBoards): HTMLElement {
    if (gamesIs?.of !== of) gamesIs = { of, is: el("div", "cwx-days", gamesList(of, look)) };
    return gamesIs.is;
  }
  function howPage(id: HallGameId, mode: HallMode): HTMLElement {
    const together = mode === "together";
    const picture = demo(id, "page", together, 0, "title");
    const key = `${id}:${mode}:${t("hall.how")}`;
    if (howIs?.key !== key) howIs = { key, is: howTo(id, mode, picture) };
    return howIs.is;
  }

  /** Only what changes with the clock. */
  function tickLine(): void {
    if (!run || !ui) return;
    const since = now() - run.at;
    const clock = ui.is.clock(run.is);
    if (!clock) line.clear();
    time.hidden = !clock;
    // When everybody has chosen, it is seen to run out faster.
    if (clock) time.style.setProperty("--left", line.at(`${run.is.id}|${run.is.view.round}|${run.is.view.step}`, clock.leftMs - since, clock.totalMs, now()).toFixed(4));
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
    if (leftAt !== null && (at - leftAt > BETWEEN_MS || (!goesOut && !isHallRunRoom(game.getRoomId())))) putAway();
    frameStage();
    if (covered && !host.covered?.()) {
      covered = false;
      renderHud();
    }
    if (inRoom && startsSaid !== goesOnIn()) {
      startsSaid = goesOnIn();
      renderHud();
    }
    if (run && run.is.after && shows() === "end" && afterSaid !== `${run.is.id}|${startsIn(run.is) ?? secondsOf(run.is.after?.waitsMs)}`) renderResults(run.is);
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
    // Nobody sees it below a replay.
    if (titled() && ui && !replay?.is) {
      worldShown = ui.is.frame(at);
      if (ui.is instanceof WorldShell && ui.is.ink) panel.sky(ui.is.ink);
      if (fresh && lobby) honour(lobby.game);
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
      lobby = invite = floor = null;
      setRun(null);
      if (!isHallRunRoom(msg.roomId)) {
        way = page = begins = null;
        sawTitle = false;
      }
      if (isOpen) close();
      renderChip();
      return;
    }
    // On the floor of a game nothing of Space is seen, and so neither is what stands over their heads there.
    if (msg.type === "chat") return void (floor && !msg.suppressBubble && ui?.is instanceof WorldShell && ui.is.says(msg.fromAddress, msg.text, now()));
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
        sawBoard(m.game, m.boards);
        break;
      case "lobby":
        // Sent home by the server: the same way out as by the button.
        if (!m.lobby && inRoom && doorBack()) host.outOf?.(doorBack()!, inPicture());
        else if (!m.lobby && titled() && ui?.is instanceof WorldShell) {
          ui.is.leaves();
          goesOut = true;
        }
        if (m.lobby?.game !== lobby?.game && m.lobby) page = null;
        lobby = m.lobby;
        lobbyAt = now();
        arrange();
        renderChip();
        break;
      case "invite":
        invite = m.invite;
        renderChip();
        if (inRoom && lobby) renderHud();
        return;
      case "cheer": return cheers.came(m.cheer, m.address);
      case "run": return setRun(m.run, news.came(m.at, now()));
      case "wait":
        floor = m.run && { is: m.run, at: now() };
        // The game that begins says so itself, and until then they stand where they are.
        if (floor || titled()) arrange();
        break;
      case "history":
        days.came(m.game, m.days, m.more);
        break;
      case "replay": return see(m);
      case "note":
        begins = null;
        return tell(t(`hall.note.${m.note}`));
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
    // Signing in lies over the title.
    if (replay || (topWindow() && !isOpen)) return;
    const again = e.code === "Enter" || e.code === "Space";
    // Whoever waits with others walks about with the same keys.
    const waits = titled() && !!party();
    const step = titled() && !waits && !info.isOpen && !isOpen ? STEPS[e.code] : undefined;
    if (step && !(e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) {
      e.preventDefault();
      e.stopPropagation();
      way = HALL_MODES[(HALL_MODES.indexOf(wayNow()) + step + HALL_MODES.length) % HALL_MODES.length]!;
      return turn(null);
    }
    if ((e.code !== "KeyI" && !again) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
    const how = shows();
    const inTitle = titled() && !info.isOpen && !isOpen;
    if (waits && e.code === "Space") return;
    if (inTitle && !(e.target instanceof HTMLButtonElement && again)) {
      e.preventDefault();
      e.stopPropagation();
      if (again) start();
      else panel.press("how");
      return;
    }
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
    lobby = invite = floor = begins = null;
    sawTitle = false;
    news.forget();
    way = asked = null;
    fresh = quitted = null;
    page = null;
    stopLooking();
    days.forget();
    setRun(null);
    cards = null;
    boards.clear();
    quiet.clear();
    doorways.set([]);
    cheers.clear();
    inRoom = false;
    arrange();
    putAway();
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
    expects(id) {
      const is = GAMES[id as HallGameId];
      void is?.load?.().catch(() => {});
      if (is?.world) void Show.fetch(id as HallGameId);
    },
    landing() {
      if (!inRoom || !lobby) return undefined;
      if (!titled()) return null;
      return worldShown && ui?.is instanceof WorldShell ? (ui.is.me() ?? undefined) : undefined;
    },
    covers: () => goesOut,
    roomShown: (roomId) => void (goesOut && !isHallRunRoom(roomId) && putAway()),
    // Not while a room comes or goes: that needs its pictures.
    hidesRoom: () => worldShown && inRoom && (titled() || (!!run && (!inIt() || run.is.phase !== "gather" || told === run.is.id))) && !host.covered?.() && !game.isRoomChangePending() && !game.isRoomWarping(),
    dispose() {
      forget();
      ui?.is.dispose();
      for (const d of demos.values()) d.dispose();
      doorways.dispose();
      over.dispose();
      panel.dispose();
      info.dispose();
      asks.dispose();
      walk.dispose();
      window.removeEventListener("keydown", keyed, true);
      cheers.dispose();
      aside.remove();
      win.destroy();
      own.remove();
      host.parent.classList.remove("hud--game", "hud--lobby", "hud--out", "hud--title", "hud--party");
      top.remove();
    },
  };
}
