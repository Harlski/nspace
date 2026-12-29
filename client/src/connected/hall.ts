/**
 * The Experience Hall, for players: the window to choose a game, the line for a game with others, and
 * everything around a run. What a game itself shows is in a file of its own (`HallGameUi`).
 * How it fits together: docs/experience-hall.md.
 */
import { t } from "@nspace/i18n";
import type { ServerMessage } from "../net/ws.js";
import { notes } from "../ui/notes.js";
import { CLOSE_ICON, gameWindow, layerOpened } from "../ui/window.js";
import { button, el, icon, redraw, type Child } from "./coursesDom.js";
import { HallChoose, type HallWay } from "./hallChoose.js";
import { Demo, type DemoOptions } from "./hallDemo.js";
import { HallDoorways } from "./hallDoorways.js";
import { GAMES } from "./hallGames.js";
import { HallOver, endingOf } from "./hallOver.js";
import {
  EXPERIENCE_HALL_ROOM_ID, GAME_COLORS, HALL_MODES, isHallRunRoom,
  type HallBoards, type HallCard, type HallGameId, type HallGameUi, type HallLine, type HallMessage, type HallMode, type HallRun, type HallStanding,
} from "./hallTypes.js";
import type { WorldController, WorldHost } from "./shared.js";
import "./hall.css";

export type { HallMessage } from "./hallTypes.js";

/** How long a question is there. The same as in `hall.css`. */
const ASK_MS = 1300;
/** Something from the server, and when it came. */
type Came<T> = { is: T; at: number };

export function createHall(host: WorldHost): Required<Pick<WorldController, "open" | "close" | "reset" | "dispose" | "receive" | "frame">> {
  const { game } = host;
  let isOpen = false;
  let cards: Came<{ games: HallCard[]; dayEndsInMs: number }> | null = null;
  /** The game that the window is about, or null for all of them. */
  let picked: HallGameId | null = null;
  let mode: HallMode = "alone";
  const boards = new Map<HallGameId, HallBoards>();
  let line: Came<HallLine> | null = null;
  /** Lines of others that this player does not want to hear about. */
  const quiet = new Set<HallGameId>();
  let run: Came<HallRun> | null = null;
  let ui: { of: HallGameId; is: HallGameUi } | null = null;
  /** The run is told that this screen shows its room. */
  let told = 0;
  let inRoom = false;
  let lastTile = "";
  let lastSecond = "";
  let goUntil = 0;
  /** Which question was shown last, so each comes up once. */
  let asked = "";
  let askUntil = 0;
  /** The bar never gets smaller during a run, so the floor next to it stands still. */
  let barHeight = 0;
  let viewSize = "";
  let measuredAt = 0;
  let resultsClosed: (() => void) | null = null;
  /** The run whose results are on screen. */
  let ended = 0;
  /** They have only just come through a banner. */
  let lands = false;
  /** The way in still covers the window. */
  let covered = false;
  /** Each picture once, so it goes on where it was when the window is drawn again. */
  const demos = new Map<string, Demo>();

  const doorways = new HallDoorways(game);
  const over = new HallOver(host.parent, () => host.self() ?? "", (what) => host.cue?.(what));
  const choose = new HallChoose(host.parent, leave);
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

  const root = el("div", "cwc cwx-notes");
  const count = el("div", "cwc-count-in");
  count.hidden = true;
  const ask = el("div", "cwx-ask");
  ask.hidden = true;
  // The bar says it as well, and longer.
  ask.setAttribute("aria-hidden", "true");
  root.append(count, ask);
  host.parent.append(root);
  const chip = el("div", "cwc-chip");
  const hud = el("div", "cwc-hud cwx-hud");
  hud.setAttribute("role", "status");
  chip.hidden = hud.hidden = true;
  const top = el("div", "cwc cwc-notes cwx-notes", chip, hud);
  notes(host.parent).append(top);

  const now = (): number => performance.now();
  const name = (id: HallGameId): string => t(`hall.game.${id}`);
  const points = (n: number): string => n.toLocaleString();
  const cardOf = (id: HallGameId | null): HallCard | undefined => cards?.is.games.find((c) => c.id === id);
  const waits = (id: HallGameId): boolean => !!line?.is.joined && line.is.game === id;
  const send = (msg: object): void => {
    if (!host.send({ type: "hall", ...msg })) host.toast(t("hall.offline"));
  };
  const play = (id: HallGameId, how: HallMode): void => send({ op: "play", game: id, mode: how });

  /** At once, and out through the banner when they came in by one. */
  function leave(): void {
    const door = inRoom ? run?.is.door : undefined;
    if (!host.send({ type: "hall", op: "leave" })) return host.toast(t("hall.offline"));
    if (door) host.outOf?.(door, over.picture);
  }

  function demo(id: HallGameId, as: DemoOptions["as"], together = false, first = 0): HTMLElement {
    const label = t(`hall.about.${id}`);
    const key = `${id}:${as}:${together}:${first}:${host.self()}:${label}`;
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
    if (run && !/over|choose/.test(run.is.phase)) return host.toast(t("hall.inRun"));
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
    const live = mode === "together" && lineText(c.waiting, c.max, c.min, startsIn(c));
    redraw(
      win.body,
      el("div", "cwx-how", demo(c.id, "page", mode === "together"), badge(c)),
      live && c.waiting > 0 && el("p", "cwx-live", live),
      own && el("p", "cwx-own", mode === "together" ? value(own.points) : t(mode === "daily" ? "hall.yourToday" : "hall.yourBest", { points: points(own.points) }), " · ", place(own)),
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
    if (mode === "together" && waits(c.id)) return button("leaveLine", "gw__btn", t("hall.line.leave"), () => send({ op: "leaveLine" }));
    const done = mode === "daily" && c.dailyDone;
    const label = mode === "together" ? t(c.waiting ? "hall.line.join" : "hall.line.start") : done ? t("hall.dailyNext", { time: untilTomorrow() }) : t("hall.play");
    const b = button("play", "gw__btn gw__btn--primary", label, () => {
      play(c.id, mode);
      // From here on the line shows itself at the top of the room.
      if (mode === "together") close();
    });
    b.disabled = done;
    return b;
  }

  const place = (s: NonNullable<HallStanding>): string => t("hall.place", { place: s.place, of: s.of });

  /** "3 h 20 min" until there is another challenge of the day. */
  function untilTomorrow(): string {
    const minutes = Math.max(1, Math.ceil(((cards?.is.dayEndsInMs ?? 0) - (now() - (cards?.at ?? 0))) / 60_000));
    return minutes >= 60 ? t("hall.hours", { h: Math.floor(minutes / 60), m: minutes % 60 }) : t("hall.minutes", { m: minutes });
  }

  /* ---------------- the line ---------------- */

  const secondsLeft = (inMs: number | null, at: number): number | null => (inMs === null ? null : Math.max(0, Math.ceil((inMs - (now() - at)) / 1000)));
  const startsIn = (c: HallCard): number | null => secondsLeft(c.startsInMs, cards?.at ?? 0);

  function lineText(n: number, max: number, min: number, starts: number | null): string {
    const more = Math.max(0, min - n);
    return `${t("hall.line.count", { n, max })} · ${starts === null || more ? t("hall.line.more", { n: Math.max(1, more) }) : t("hall.line.starts", { n: starts })}`;
  }

  function renderChip(): void {
    const l = line?.is;
    chip.hidden = !l || !!run || (!l.joined && quiet.has(l.game));
    if (!l || chip.hidden) return;
    const about = el("button", "cwc-chip__text",
      el("strong", "", l.joined ? t("hall.line.in", { game: name(l.game) }) : t("hall.line.other", { name: l.names[0] ?? "", game: name(l.game) })),
      el("span", "cw-muted", lineText(l.names.length, l.max, l.min, secondsLeft(l.startsInMs, line!.at))));
    about.type = "button";
    about.dataset.id = "about";
    about.addEventListener("click", () => {
      show(l.game);
      mode = "together";
      renderWindow();
    });
    chip.classList.toggle("cwx-chip--in", l.joined);
    // Time to see how it goes.
    if (l.joined) return redraw(chip, demo(l.game, "line", true), about, button("leaveLine", "cw-btn", t("hall.line.leave"), () => send({ op: "leaveLine" })));
    const x = button("hide", "cwc-chip__x", null, () => {
      quiet.add(l.game);
      renderChip();
    });
    x.setAttribute("aria-label", t("hall.hide"));
    x.innerHTML = CLOSE_ICON;
    redraw(chip, about, button("join", "cw-btn cw-btn--primary", t("hall.line.join"), () => play(l.game, "together")), x);
  }

  /* ---------------- a run ---------------- */

  function setRun(next: HallRun | null): void {
    const before = run?.is;
    run = next && { is: next, at: now() };
    if (next && isOpen && next.phase !== "over") close();
    if (next?.phase === "choose" && before?.id !== next.id) lands = before?.phase !== "over";
    if (next && ui?.of !== next.game) {
      ui?.is.dispose();
      ui = { of: next.game, is: new GAMES[next.game].ui(game, (what) => host.cue?.(what)) };
    }
    if (next && before?.phase === "ready" && next.phase === "go") goUntil = now() + 450;
    // Again starts on the same floor. Everything else is another room.
    if (next?.phase !== "over" && before?.phase === "over") over.leave(!!next, now());
    else if (!next) over.leave(false, now());
    if (next?.phase === "ready" && inRoom) host.countIn?.(countKey(next), next.leftMs);
    else if (before && !next) host.countIn?.(countKey(before), null);
    arrange();
    renderHud();
    renderChip();
  }

  const countKey = (r: HallRun): string => `hall:${r.id}`;

  /** What a run changes in the room, once that room is on screen. */
  function arrange(): void {
    const at = inRoom && run ? run.is : null;
    ui?.is.update(at, now());
    game.setWalkHeld(!!at && (/gather|choose/.test(at.phase) || !!ui?.is.held(at)));
    if (at) game.requestRenderFor(400);
  }

  /** Between the bar at the top and the chat, all of the floor is in sight. */
  function frameStage(): void {
    // Where things are on the page is slow to ask, and seldom changes.
    if (now() - measuredAt < 200) return;
    measuredAt = now();
    const area = inRoom && run && ui ? ui.is.stage(run.is) : null;
    if (!area) return game.setStageView(null);
    const view = host.parent.getBoundingClientRect();
    const size = `${view.width}x${view.height}`;
    if (size !== viewSize) barHeight = 0;
    viewSize = size;
    const column = (top.parentElement ?? host.parent).getBoundingClientRect();
    const bar = hud.getBoundingClientRect();
    const atEnd = run!.is.phase === "over";
    if (!atEnd) barHeight = Math.max(barHeight, bar.height);
    // On a phone held sideways the bar is at the left, over the chat, and the floor has all the height.
    const beside = document.documentElement.classList.contains("nspace-mobile-landscape");
    const foot = host.parent.querySelector(".hud-bar")?.getBoundingClientRect().height ?? 0;
    game.setStageView({
      area,
      insets: beside
        ? { top: column.top - view.top, bottom: foot, left: (atEnd ? 0 : bar.right - view.left) + 6, right: 0 }
        : { top: (bar.height ? bar.top : column.top) - view.top + barHeight + 6, bottom: Math.max(0, view.bottom - column.bottom), left: 0, right: 0 },
    });
  }

  function renderHud(): void {
    const at = inRoom && run ? run.is : null;
    const atEnd = at?.phase === "over";
    const choosing = at?.phase === "choose";
    hud.hidden = !at || atEnd || choosing || over.open;
    if (!choosing) choose.hide();
    if (atEnd) {
      resultsClosed ??= layerOpened("hall-results", () => {
        leave();
        return true;
      });
    } else {
      resultsClosed?.();
      resultsClosed = null;
    }
    measuredAt = 0;
    showAsk(at);
    if (!at || !ui || choosing) {
      if (at) renderWays(at);
      count.hidden = true;
      barHeight = 0;
      return;
    }
    if (atEnd) return renderResults(at);
    const task = at.phase === "gather" && at.mode === "together" ? { text: t("hall.gather") } : ui.is.task(at);
    const me = at.players.find((p) => p.me);
    const text = el("p", `cwx-task${"tone" in task && task.tone ? ` is-${task.tone}` : ""}`, "mark" in task && task.mark, el("span", "", task.text));
    const left = at.players.filter((p) => !p.out).length;
    const facts = at.phase === "go"
      ? [ui.is.progress(at), me && t("hall.points", { points: me.points }), at.mode === "together" && t("hall.left", { n: left })]
      : [name(at.game), t(`hall.mode.${at.mode}`)];
    const bar = el("i", "cwx-time");
    bar.append(el("b"));
    redraw(hud,
      el("div", "cwx-row", text, button("leave", "cw-btn cw-btn--danger", t("hall.leave"), leave)),
      bar,
      el("p", "cwx-facts", ...facts.map((f) => f && el("span", "", f))));
    tickBar();
  }

  function showAsk(at: HallRun | null): void {
    const task = at && ui?.is.ask?.(at);
    if (!task) {
      askUntil = 0;
      ask.hidden = true;
      return;
    }
    const key = `${at.id}:${ui!.is.progress(at)}`;
    if (key === asked) return;
    asked = key;
    askUntil = now() + ASK_MS;
    // A new element moves from the beginning.
    redraw(ask, el("div", "", task.mark, el("span", "", task.text)));
    ask.hidden = false;
  }

  function renderResults(at: HallRun): void {
    if (ended !== at.id || !over.open) {
      ended = at.id;
      over.show(endingOf(at), now());
    }
    const waiting = waits(at.game);
    const others = line && line.is.game === at.game ? line.is.names.length : 0;
    const again: Child = waiting
      ? button("leaveLine", "cw-btn", t("hall.line.leave"), () => send({ op: "leaveLine" }))
      : button("again", "cw-btn cw-btn--primary", at.mode === "daily" ? t("hall.over.alone") : others ? t("hall.over.againWith", { n: others }) : t("hall.again"), () => {
          play(at.game, at.mode === "together" ? "together" : "alone");
          if (at.mode !== "together") over.push(now());
        });
    over.below(
      waiting && el("p", "cwx-live", lineText(line!.is.names.length, line!.is.max, line!.is.min, secondsLeft(line!.is.startsInMs, line!.at))),
      el("div", "cwx-buttons", button("leave", "cw-btn", t("hall.back"), leave), !!at.door && button("choose", "cw-btn", t("games.choose"), () => send({ op: "choose" })), again));
  }

  /** Through a banner they come onto the floor first, and say there how they want to play. */
  function renderWays(at: HallRun): void {
    const c = cardOf(at.game);
    // Not while they cannot see it: it comes up when they have landed.
    covered = !!host.covered?.();
    if (!c || (covered && !choose.open)) return;
    const waiting = waits(at.game);
    const own = (s: HallStanding, text: string): Child => s && el("span", "cwx-own", text);
    // Those who wait can be in any room.
    const l = line?.is.game === at.game ? line : null;
    const live = l ? lineText(l.is.names.length, l.is.max, l.is.min, secondsLeft(l.is.startsInMs, l.at)) : c.waiting ? lineText(c.waiting, c.max, c.min, startsIn(c)) : "";
    const ways: HallWay[] = [
      {
        mode: "alone", name: t("hall.mode.alone"), picture: demo(at.game, "way", false, 0),
        facts: [own(c.best, t("hall.yourBest", { points: points(c.best?.points ?? 0) }))], press: () => play(at.game, "alone"),
      },
      {
        mode: "daily", name: t("hall.mode.daily"), picture: demo(at.game, "way", false, 1), badge: el("span", "cwx-badge", t("hall.oneTry")), done: c.dailyDone,
        facts: [own(c.today, t("hall.yourToday", { points: points(c.today?.points ?? 0) })), c.dailyDone && el("span", "", t("hall.dailyNext", { time: untilTomorrow() }))],
        press: () => play(at.game, "daily"),
      },
      {
        mode: "together", name: t("hall.mode.together"), picture: demo(at.game, "way", true, 3), badge: el("span", "cwx-badge", icon("people"), `${c.min}–${c.max}`),
        facts: [live ? el("span", "cwx-live", live) : own(c.wins, t("hall.wins", { n: c.wins?.points ?? 0 }))],
        ...(waiting ? { waits: t("hall.line.leave") } : {}),
        press: () => (waiting ? send({ op: "leaveLine" }) : play(at.game, "together")),
      },
    ];
    choose.show(name(at.game), t("hall.back"), ways, lands);
  }

  /** Only what changes with the clock. */
  function tickBar(): void {
    if (!run || !ui) return;
    const since = now() - run.at;
    const time = ui.is.clock(run.is);
    const bar = hud.querySelector<HTMLElement>(".cwx-time");
    if (bar) {
      const left = time ? Math.max(0, time.leftMs - since) / Math.max(1, time.totalMs) : 0;
      (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${left.toFixed(4)})`;
      bar.classList.toggle("is-low", !!time && time.leftMs - since < 1000);
    }
    const ready = Math.max(1, Math.ceil((run.is.leftMs - since) / 1000));
    const text = run.is.phase === "ready" ? (ready > 3 ? "" : String(ready)) : now() < goUntil ? t("hall.go") : "";
    if (count.textContent !== text) count.textContent = text;
    count.hidden = !text;
    if (askUntil && now() > askUntil) {
      askUntil = 0;
      ask.hidden = true;
    }
  }

  function frame(): void {
    const at = now();
    // A welcome is worked through while the next messages already come in.
    const there = !!run && isHallRunRoom(game.getRoomId());
    if (there !== inRoom) {
      inRoom = there;
      arrange();
      renderHud();
      if (there && run!.is.phase === "ready") host.countIn?.(countKey(run!.is), run!.is.leftMs - (at - run!.at));
    }
    frameStage();
    if (covered && !host.covered?.()) {
      covered = false;
      renderHud();
    }
    if (inRoom && run) {
      if (run.is.phase === "gather" && told !== run.is.id && !game.isRoomHeld() && !game.isRoomChangePending()) {
        told = run.is.id;
        host.send({ type: "hall", op: "ready" });
      }
      ui?.is.frame(at);
      const goneAt = run.is.phase === "go" && !over.open ? ui?.is.goneAt?.(run.is) : null;
      if (goneAt && at >= goneAt) {
        over.begin(at);
        renderHud();
      }
      if (!/over|choose/.test(run.is.phase)) {
        tickBar();
        game.requestRenderFor(120);
      }
    }
    doorways.show(game.getRoomId() === EXPERIENCE_HALL_ROOM_ID);
    enterDoorway();
    const shown = cardOf(run?.is.phase === "choose" ? run.is.game : isOpen ? picked : null);
    const second = `${secondsLeft(line?.is.startsInMs ?? null, line?.at ?? 0)}|${shown ? startsIn(shown) : ""}`;
    if (second === lastSecond) return;
    lastSecond = second;
    renderChip();
    if (run && /over|choose/.test(run.is.phase)) renderHud();
    if (isOpen && picked && mode === "together") renderWindow();
  }

  /** Walking into a doorway opens the window of its game. */
  function enterDoorway(): void {
    const me = game.getRoomId() === EXPERIENCE_HALL_ROOM_ID ? game.getSelfPosition() : null;
    const tile = me && { x: Math.round(me.x), z: Math.round(me.z) };
    const key = tile ? `${tile.x},${tile.z}` : "";
    if (key === lastTile) return;
    lastTile = key;
    const id = doorways.at(tile);
    if (id && !run) show(id);
  }

  /* ---------------- from the server ---------------- */

  function receive(msg: ServerMessage): void {
    if (msg.type === "welcome") {
      // What still holds is said again right after it.
      setRun(null);
      line = null;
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
      case "line":
        if (!m.line) quiet.clear();
        line = m.line && { is: m.line, at: now() };
        renderChip();
        if (run?.is.phase === "over") renderHud();
        break;
      case "run":
        // Sent home by the server: the same way out.
        if (!m.run && inRoom && run?.is.door) host.outOf?.(run.is.door, over.picture);
        return setRun(m.run);
      case "note": return host.toast(t(`hall.note.${m.note}`));
    }
    doorways.say((id) => {
      const c = cardOf(id);
      return { name: name(id), live: c ? live(c) : "" };
    });
    game.requestRenderFor(200);
    renderWindow();
    if (run?.is.phase === "choose") renderHud();
  }

  function forget(): void {
    close();
    setRun(null);
    line = null;
    cards = null;
    boards.clear();
    quiet.clear();
    doorways.set([]);
    inRoom = false;
    renderChip();
    game.setStageView(null);
  }

  return {
    open,
    close,
    receive,
    frame,
    reset: forget,
    dispose() {
      forget();
      ui?.is.dispose();
      for (const d of demos.values()) d.dispose();
      doorways.dispose();
      over.dispose();
      choose.dispose();
      win.destroy();
      root.remove();
      top.remove();
    },
  };
}
