/**
 * Experiences in rooms, for players and for who builds them: the invitation at the top of the
 * room, the window that explains one, what is on screen during a run, and the way into the editor.
 */
import { t } from "@nspace/i18n";
import type { ServerMessage } from "../net/ws.js";
import type { WorldController, WorldHost } from "./shared.js";
import { button, el, icon, redraw, type Child } from "./coursesDom.js";
import { notes } from "../ui/notes.js";
import { CLOSE_ICON, gameWindow, layerOpened } from "../ui/window.js";
import { CourseEditor } from "./coursesEditor.js";
import { CourseScene, type CourseLook } from "./coursesScene.js";
import {
  PART_KINDS, TEAM_COLORS, clock, isKey, keyMark, lastStep, meets, points, wallKeys,
  type Course, type CourseBest, type CourseListing, type CoursePart, type CourseRunState, type CoursesMessage, type Needs, type PartOf,
} from "./coursesTypes.js";
import "./courses.css";

export type { CoursesMessage } from "./coursesTypes.js";

type Msg<K extends CoursesMessage["kind"]> = Extract<CoursesMessage, { kind: K }>;
/** `on`: what is switched on. `walls`: tiles that are closed to this player. */
type Playing = { state: CourseRunState; course: Course; at: number; on: ReadonlySet<string>; walls: ReadonlySet<string> };

const NONE: ReadonlySet<string> = new Set();

/** "Switch A and Plate B", by the letters that stand on them. */
function needText(n: Needs, c: Course): string {
  const keys = n.by.flatMap((id) => {
    const p = c.parts.find((q) => q.id === id);
    return p && isKey(p) ? [`${t(`courses.part.${p.kind}`)} ${keyMark(c, id).letter}`] : [];
  });
  const both = (a: string, b: string): string => t(n.any ? "courses.need.or" : "courses.need.and", { a, b });
  const all = keys.length ? [keys.reduce(both)] : [];
  if (n.score) all.push(t("courses.need.score", { n: n.score }));
  return all.length ? all.reduce((a, b) => t("courses.need.and", { a, b })) : "";
}
/** Timers go on and off while somebody builds, so they see what they set. */
const timersOn = (c: Course | null, now: number): ReadonlySet<string> =>
  new Set(c?.parts.flatMap((p) => (p.kind === "timer" && now % ((p.on + p.off) * 1000) < p.on * 1000 ? [p.id] : [])));
/** What sort of game it is, in a word or two. */
const kindOf = (c: Course): "coop" | "teams" | "points" | "race" | "finish" =>
  c.mode !== "race" ? c.mode : c.win === "score" ? "points" : lastStep(c) || c.minPlayers > 1 ? "race" : "finish";
const openGates = (p: Playing): Set<string> =>
  new Set(p.course.parts.flatMap((q) => (q.kind === "gate" && meets(q.needs, p.on, p.state.score) ? [q.id] : [])));

export function createCourses(host: WorldHost): Required<Pick<WorldController, "open" | "close" | "reset" | "dispose" | "receive" | "frame">> {
  const { game } = host;
  let room: Msg<"room"> | null = null;
  let lobby: (Msg<"lobby"> & { at: number }) | null = null;
  let run: Playing | null = null;
  let infoOpen = false;
  let chipHidden = "";
  /** The editor comes back after trying it out. */
  let backToEditor = false;
  /** What the scene shows, so it is built again only when that changes. */
  let shown: Course | null = null;
  let lastSecond = "";
  let settle = 0;
  let goUntil = 0;
  /** Said for a moment in the place of what to do next. */
  let said = { text: "", until: 0 };
  /** While the results are there: Escape and the back button leave them. */
  let resultsClosed: (() => void) | null = null;
  let buildWas = false;
  let wasHere = false;
  let reconnecting = false;
  /** Room to go on building in once we are there. */
  let buildIn = "";
  /** Other rooms with something to play. */
  let others: CourseListing[] = [];

  const scene: CourseScene = new CourseScene(() => ({ start: t("courses.sign.start"), finish: t("courses.sign.finish"), gate: (id) => editor.gateName(id) }));
  const root = el("div", "cwc");
  const chip = el("div", "cwc-chip");
  const hud = el("div", "cwc-hud");
  const count = el("div", "cwc-count-in");
  const way = el("div", "cwc-way");
  way.setAttribute("aria-hidden", "true");
  hud.setAttribute("role", "status");
  chip.hidden = hud.hidden = count.hidden = way.hidden = true;
  const win = gameWindow({ parent: host.parent, id: "courses", className: "cwc-win cwc-info", onClose: () => close() });
  const info = win.body;
  const infoButtons = el("div", "cwc-buttons");
  win.foot.append(infoButtons);

  const editor: CourseEditor = new CourseEditor({
    parent: host.parent, game, scene, close: () => close(), share: () => void share(),
    send: (msg) => !!room && host.send({ ...msg, roomId: room.roomId }),
    isPublic: () => !!room && !!host.publicRoom?.(room.roomId),
    publicNeeds: () => (room && host.publicNeeds?.(room.roomId)) ?? null,
    roomSettings: host.roomSettings && (() => {
      const id = room!.roomId;
      close();
      host.roomSettings?.(id);
    }),
    play: () => {
      close();
      send("join");
    },
  });
  root.append(way, count);
  host.parent.append(root);
  const top = el("div", "cwc cwc-notes", chip, hud);
  notes(host.parent).append(top);

  const tell = (text: string): void => (editor.isOpen ? editor.say(text) : host.toast(text));
  const send = (op: string): void => {
    if (!host.send({ type: "courses", op })) tell(t("courses.offline"));
  };
  const here = (): boolean => !!room && room.roomId === game.getRoomId();

  /* ---------------- windows ---------------- */

  function open(): void {
    if (infoOpen || editor.isOpen) return;
    if (run) return host.toast(t("courses.inRun"));
    if (here() && room!.mine) edit();
    else openInfo();
  }

  function edit(): void {
    if (infoOpen) close();
    host.opened(close);
    editor.show();
    show();
    renderChip();
  }

  function openInfo(): void {
    if (infoOpen || editor.isOpen) return;
    infoOpen = true;
    host.opened(close);
    send("look");
    win.root.hidden = false;
    win.pages.first();
    renderInfo();
  }

  function close(): void {
    if (!infoOpen && !editor.isOpen) return;
    infoOpen = false;
    win.root.hidden = true;
    editor.hide();
    backToEditor = false;
    host.closed();
    show();
    renderChip();
  }

  async function share(): Promise<void> {
    if (!room) return;
    if (!host.publicRoom?.(room.roomId)) {
      // The code lets people in, so it is only for who runs the room.
      if (!room.canEdit) return host.toast(t("world.privateRoom"));
      const code = room.roomId.toUpperCase();
      await navigator.clipboard.writeText(code).catch(() => {});
      return tell(t("courses.publish.codeCopied", { code }));
    }
    const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(room.roomId)}`;
    const title = room.course?.name ?? "";
    try {
      if (matchMedia("(pointer: coarse)").matches && navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        tell(t("courses.copied"));
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) tell(url);
    }
  }

  /* ---------------- from the server ---------------- */

  function receive(msg: ServerMessage): void {
    if (msg.type === "welcome") {
      const same = room?.roomId === msg.roomId;
      if (!same) {
        // Windows about a room do not outlive it.
        if (infoOpen || editor.isOpen) close();
        editor.forget();
        backToEditor = false;
        chipHidden = "";
        room = null;
      }
      reconnecting = same;
      lobby = null;
      run = null;
      walls();
      show();
      renderAll();
      return;
    }
    if (msg.type !== "courses") return;
    const m = msg as CoursesMessage;
    switch (m.kind) {
      case "room":
        room = m;
        if (reconnecting) editor.reconnected();
        reconnecting = false;
        show();
        renderAll();
        if (buildIn && buildIn === m.roomId && m.canEdit && !run) edit();
        buildIn = "";
        return;
      case "lobby":
        lobby = { ...m, at: performance.now() };
        renderAll();
        return;
      case "draft":
        editor.receive(m);
        show();
        return;
      case "list":
        others = m.rooms;
        renderInfo();
        return;
      case "run": return onRun(m);
      case "note": return onNote(m);
    }
  }

  function onRun(m: Msg<"run">): void {
    const course = m.course ?? run?.course;
    if (m.run && course) {
      if (!run && (infoOpen || editor.isOpen)) {
        const wasEditing = editor.isOpen && m.run.test;
        close();
        backToEditor = wasEditing;
      }
      if (run && run.state.phase === "ready" && m.run.phase === "go") goUntil = performance.now() + 700;
      const was = run && run.state.id === m.run.id && run.state.phase === "go" ? openGates(run) : null;
      run = { state: m.run, course, at: performance.now(), on: new Set(m.run.on), walls: m.course || !run ? wallKeys(course) : run.walls };
      if (m.run.test && (m.run.done || m.run.phase === "over")) editor.passed();
      // Timers open and shut all the time, and everybody sees that.
      const timed = (id: string): boolean => course.parts.some((p) => p.kind === "gate" && p.id === id && p.needs.by.some((k) => course.parts.some((q) => q.id === k && q.kind === "timer")));
      if (was && m.run.phase === "go" && [...openGates(run)].some((id) => !was.has(id) && !timed(id))) say(t("courses.gateOpened"));
    } else {
      run = null;
      if (backToEditor && here() && room!.canEdit) {
        backToEditor = false;
        edit();
      }
    }
    walls();
    show();
    renderAll();
  }

  /** The way that is shown goes around walls while this player is in there. */
  const walls = (): void => game.setRunWalls(run && run.state.phase === "go" && !run.state.done ? run.walls : null);

  /** During a run in the run's own bar, because a message over it would hide the buttons. */
  function say(text: string): void {
    if (!run || run.state.phase === "over") return tell(text);
    said = { text, until: performance.now() + 3500 };
    renderHud();
  }

  function onNote(m: Msg<"note">): void {
    if (m.note === "saveFirst") editor.saveRefused();
    // The editor says so itself.
    if (editor.isOpen && (m.note === "published" || m.note === "unpublished")) return;
    if (m.note === "gate" || m.note === "finishNeeds") {
      const me = game.getSelfPosition();
      const near = run?.course.parts
        .filter((p): p is PartOf<"gate"> | PartOf<"finish"> => p.kind === (m.note === "gate" ? "gate" : "finish"))
        .sort((a, b) => (me ? Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z) : 0))[0];
      if (near && run) {
        const needs = needText(near.needs, run.course);
        return say(near.needs.open ? t("courses.note.gateShut", { needs }) : t(`courses.note.${m.note}`, { needs }));
      }
    }
    say(t(`courses.note.${m.note}`, { n: m.n ?? 0, needs: "" }));
  }

  /* ---------------- in the room ---------------- */

  function show(): void {
    const course = !here() ? null : run ? run.course : editor.isOpen ? editor.draft : room!.course;
    if (course === shown) return;
    shown = course;
    if (!course) scene.root.removeFromParent();
    else if (!scene.root.parent) game.overlayView().scene.add(scene.root);
    // The editor draws its own changes.
    scene.setCourse(course, editor.isOpen);
    settle = performance.now() + 600;
    game.requestRenderFor(700);
  }

  function look(now: number): CourseLook {
    const s = run?.state;
    const since = run ? now - run.at : 0;
    const at = s && run && s.phase !== "ready" ? s.elapsedMs + (s.phase === "go" ? since : 0) : s ? -1 : null;
    const best = room?.best[0];
    return {
      px: tilePx(), at, on: run?.on ?? (editor.isOpen ? timersOn(shown, now) : NONE), score: s?.score ?? 0, step: s?.step ?? 0,
      taken: s ? new Set(s.taken) : NONE,
      plates: s?.plates ?? {},
      counter: (what) =>
        what === "score" ? `★ ${s?.score ?? 0}`
        : what === "time" ? clock(run ? leftMs(now) : (shown?.seconds ?? 0) * 1000)
        : best ? `♛ ${bestValue(best)}` : "♛ –",
    };
  }

  /** Pixels per tile, whatever the zoom. */
  function tilePx(): number {
    const a = game.getWorldScreenPosition(0, 0, 0);
    const b = game.getWorldScreenPosition(1, 0, 1);
    const c = game.getWorldScreenPosition(1, 0, -1);
    return a && b && c ? Math.max(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(a.x - c.x, a.y - c.y)) / Math.SQRT2 : 60;
  }

  const leftMs = (now: number): number => (run ? Math.max(0, run.state.leftMs - (run.state.phase === "go" ? now - run.at : 0)) : 0);
  const bestValue = (b: Pick<CourseBest, "ms" | "score">): string => ((run?.course ?? room?.course)?.win === "score" ? `★ ${b.score}` : clock(b.ms, true));

  function frame(): void {
    const now = performance.now();
    // Opened from the build bar, build mode may still be ending. Entered later, it takes over.
    if (editor.isOpen && game.getBuildMode() && !buildWas) close();
    buildWas = game.getBuildMode();
    editor.frame(now);
    // A welcome is worked through while the next messages already come in.
    if (here() !== wasHere) {
      wasHere = here();
      show();
      renderAll();
    }
    if (!shown) return;
    scene.root.visible = !game.isRoomHeld() && !game.isRoomChangePending();
    if (run) {
      showWay();
      const moving = scene.update(look(now), now);
      if (moving || run.state.phase !== "over") game.requestRenderFor(120);
      tickHud(now);
    } else if (now < settle || editor.isOpen) {
      if (scene.update(look(now), now)) game.requestRenderFor(120);
    }
    if (lobby?.lobby) tickLobby(now);
  }

  /* ---------------- the invitation ---------------- */

  const lobbyLeft = (now: number): number => (lobby?.lobby ? Math.max(0, Math.ceil((lobby.lobby.startsInMs - (now - lobby.at)) / 1000)) : 0);

  function renderChip(): void {
    const c = here() ? room!.course : null;
    const l = lobby?.lobby;
    chip.hidden = !c || !!run || editor.isOpen || (!l && chipHidden === room!.roomId);
    if (chip.hidden || !c) return;
    const line = l
      ? l.joined ? (l.names.length < l.need ? t("courses.lobby.waiting", { n: l.need - l.names.length }) : t("courses.lobby.starts", { n: lobbyLeft(performance.now()) }))
        : t("courses.lobby.others", { name: l.names[0] ?? "", n: l.names.length })
      : t(`courses.kind.${kindOf(c)}`);
    const label = el("button", "cwc-chip__text", el("strong", "", c.name), el("span", "cw-muted", line));
    label.type = "button";
    label.dataset.id = "info";
    label.addEventListener("click", openInfo);
    const x = button("hide", "cwc-chip__x", null, () => {
      chipHidden = room!.roomId;
      renderChip();
    });
    x.setAttribute("aria-label", t("courses.hide"));
    x.innerHTML = CLOSE_ICON;
    redraw(chip, icon("finish"), label, ...lobbyButtons(true), !l && x);
  }

  function lobbyButtons(small = false): Child[] {
    const l = lobby?.lobby;
    if (!l) return [button("join", "cw-btn cw-btn--primary", t("courses.play"), () => send("join"))];
    if (!l.joined) {
      const b = button("join", "cw-btn cw-btn--primary", t("courses.join", { n: l.names.length, max: l.max }), () => send("join"));
      b.disabled = l.names.length >= l.max;
      return [b];
    }
    const start = button("begin", "cw-btn cw-btn--primary", t("courses.startNow"), () => send("begin"));
    start.disabled = l.names.length < l.need;
    return [start, button("leave", "cw-btn", t(small ? "courses.cancel" : "courses.leaveLobby"), () => send("leave"))];
  }

  function tickLobby(now: number): void {
    const s = `l${lobbyLeft(now)}`;
    if (s === lastSecond) return;
    lastSecond = s;
    renderChip();
    if (infoOpen) renderInfo();
  }

  /* ---------------- the window about it ---------------- */

  function renderInfo(): void {
    if (!infoOpen) return;
    const c = here() ? room!.course : null;
    win.head.title.textContent = c?.name ?? t("courses.title");
    const editButton = here() && room!.canEdit && button("edit", "cw-btn", t(c ? "courses.editIt" : "courses.build"), edit);
    const buttons = (...all: Child[]): void => {
      redraw(infoButtons, ...all);
      infoButtons.hidden = !infoButtons.childElementCount;
    };
    if (!c) {
      buttons(editButton);
      redraw(info, el("p", "", t("courses.what")), here() && el("p", "cw-muted", t("courses.none")),
        ...elsewhere(), !editButton && el("h3", "", t("courses.ownTitle")), !editButton && ownRooms());
      return;
    }
    const kinds = PART_KINDS.filter((k) => k !== "spawn" && c.parts.some((p) => p.kind === k));
    const facts = [
      t(`courses.mode.${c.mode}`),
      c.minPlayers === c.maxPlayers ? t("courses.players", { n: c.maxPlayers }) : t("courses.playersRange", { min: c.minPlayers, max: c.maxPlayers }),
      clock(c.seconds * 1000),
    ];
    const l = lobby?.lobby;
    buttons(...lobbyButtons(), host.publicRoom?.(room!.roomId) && button("share", "cw-btn", t("courses.share"), () => void share()), editButton);
    redraw(
      info,
      el("p", "cw-muted cwc-tight", t("courses.by", { name: room!.by }), room!.plays > 0 && ` · ${t("courses.plays", { n: room!.plays })}`),
      c.hint && el("p", "cwc-hint-text", c.hint),
      el("p", "cwc-facts", ...facts.map((f) => el("span", "", f))),
      el("p", "", goal(c)),
      l && el("p", "cwc-waiting", t("courses.lobby.names", { names: l.names.join(", ") }), " ",
        l.names.length < l.need ? t("courses.lobby.waiting", { n: l.need - l.names.length }) : t("courses.lobby.starts", { n: lobbyLeft(performance.now()) })),
      el("h3", "", t("courses.how")),
      el("ul", "cwc-legend", ...kinds.map((k) => el("li", "", icon(k), el("div", "", el("strong", "", t(`courses.part.${k}`)), el("span", "cw-muted", t(`courses.play.${k}`)))))),
      el("h3", "", t("courses.best")),
      room!.best.length
        ? el("ol", "cwc-best", ...room!.best.map((b) => el("li", b.me ? "is-me" : "", el("span", "", b.name), el("strong", "", bestValue(b)))))
        : el("p", "cw-muted", t("courses.noBest")),
      ...elsewhere(),
      !room!.canEdit && el("h3", "", t("courses.ownTitle")),
      !room!.canEdit && ownRooms()
    );
  }

  function elsewhere(): Child[] {
    const rooms = others.filter((r) => r.roomId !== game.getRoomId());
    if (!rooms.length) return [];
    return [
      el("h3", "", t("courses.toPlay")),
      el("div", "cwc-list", ...rooms.map((r) => {
        const b = button(`play-${r.roomId}`, "", icon("finish"), () => {
          close();
          host.join(r.roomId);
        });
        b.append(el("span", "", el("strong", "", r.name), el("span", "cw-muted", t(r.people ? "courses.playedInNow" : "courses.playedIn", { room: r.room, n: r.people }))));
        return b;
      })),
    ];
  }

  /** The way from here to building one: the player's own rooms. */
  function ownRooms(): HTMLElement {
    const rooms = (host.ownRooms?.() ?? []).filter((r) => r.id !== game.getRoomId());
    return el("div", "cwc-own",
      el("p", "", t(rooms.length ? "courses.pickRoom" : "courses.noRoom")),
      el("div", "cwc-actions", ...rooms.slice(0, 12).map((r) => button(`room-${r.id}`, "cw-btn", r.name, () => {
        close();
        buildIn = r.id;
        host.join(r.id);
      })), !rooms.length && host.openRooms && button("rooms", "cw-btn cw-btn--primary", t("courses.toRooms"), () => {
        close();
        host.openRooms?.();
      })));
  }

  function goal(c: Course): string {
    const what = c.win === "score" ? (c.target ? t("courses.goal.target", { n: c.target }) : t("courses.goal.score"))
      : c.mode === "coop" ? t(c.finishBy === "all" ? "courses.goal.coopAll" : "courses.goal.coopOne")
      : c.mode === "teams" ? t(c.finishBy === "all" ? "courses.goal.teamsAll" : "courses.goal.teamsOne")
      : t("courses.goal.race");
    return lastStep(c) ? `${what} ${t("courses.goal.checkpoints")}` : what;
  }

  /* ---------------- during a run ---------------- */

  function task(p: Playing): string {
    const { state: s, course: c } = p;
    if (s.phase === "ready") return s.test && (c.mode !== "race" || c.minPlayers > 1) ? t("courses.task.testAlone") : c.hint || goal(c);
    if (s.done) return t("courses.task.done");
    if (s.riding) return t("courses.task.ride");
    if (s.step < lastStep(c)) return t("courses.task.checkpoint", { n: s.step + 1 });
    if (c.win === "score") return c.target ? t("courses.task.points", { n: Math.max(0, c.target - s.score) }) : t("courses.task.score");
    const ends = c.parts.filter((q): q is PartOf<"finish"> => q.kind === "finish");
    const first = ends[0];
    if (first && !ends.some((e) => meets(e.needs, p.on, s.score))) return t("courses.task.needs", { needs: needText(first.needs, c) });
    return t("courses.task.finish");
  }

  function renderHud(): void {
    hud.hidden = !run;
    const over = run?.state.phase === "over";
    hud.classList.toggle("cwc-hud--over", over);
    if (over) {
      resultsClosed ??= layerOpened("course-results", () => {
        send("leave");
        return true;
      });
    } else {
      resultsClosed?.();
      resultsClosed = null;
    }
    if (!run) {
      said.text = "";
      count.hidden = way.hidden = true;
      return;
    }
    const { state: s, course: c } = run;
    if (over) return renderResults(run);
    const steps = lastStep(c);
    const total = points(c);
    const counts = c.win === "score" || total > 0;
    const time = el("strong", "cwc-hud__time", clock(leftMs(performance.now())));
    const facts = el("div", "cwc-hud__facts", time,
      counts && el("span", "", `★ ${s.score}${c.win === "score" ? ` / ${c.target || total}` : ""}`),
      steps > 0 && el("span", "", icon("checkpoint"), `${s.step} / ${steps}`));
    if (s.team) facts.append(teamDot(s.team));
    const reset = button("reset", "cw-btn", t(s.step ? "courses.toCheckpoint" : "courses.toStart"), () => send("reset"));
    reset.disabled = s.phase !== "go" || s.done || s.riding;
    const others = s.players.length > 1 && el("div", "cwc-hud__players", ...[...s.players]
      .sort((a, b) => Number(b.done) - Number(a.done) || (c.win === "score" ? b.score - a.score : b.step - a.step))
      .slice(0, 6)
      .map((p) => {
        const who = el("span", p.me ? "is-me" : "", p.name, " ", el("b", "", p.done ? "✓" : c.win === "score" || !steps ? (counts ? `★${p.score}` : "") : `${p.step}/${steps}`));
        if (p.team) who.style.setProperty("--cwc-color", TEAM_COLORS[p.team] ?? "");
        return who;
      }));
    redraw(hud,
      el("div", "cwc-hud__row", facts,
        el("div", "cwc-hud__buttons", reset,
          s.test && button("restart", "cw-btn", t("courses.again"), () => send("restart")),
          button("leave", "cw-btn cw-btn--danger", t(s.test ? "courses.endTest" : "courses.leave"), () => send("leave")))),
      el("p", `cwc-hud__task${said.text ? " is-said" : ""}`, said.text || task(run)),
      others);
  }

  const teamDot = (team: number): HTMLElement => {
    const dot = el("span", "cwc-team", t("courses.team", { n: team }));
    dot.style.setProperty("--cwc-color", TEAM_COLORS[team] ?? "");
    return dot;
  };

  function renderResults({ state: s, course: c }: Playing): void {
    const rows = s.results ?? [];
    const mine = rows.find((r) => r.me);
    const won = !!mine && mine.place === 1 && mine.ms !== null && (c.win === "finish" || mine.score > 0);
    const head = c.mode === "coop"
      ? t(won ? "courses.over.coopWon" : "courses.over.timeUp")
      : won ? t(rows.length > 1 ? "courses.over.won" : "courses.over.made") : t(mine?.ms === null ? "courses.over.timeUp" : "courses.over.place", { n: mine?.place ?? 0 });
    const alone = s.players.length === 1 && (s.test || c.minPlayers === 1);
    const again = button("again", "cw-btn cw-btn--primary", t("courses.again"), () => {
      if (alone) return send("restart");
      send("leave");
      send("join");
    });
    const leave = button("leave", s.test ? "cw-btn" : "cwc-chip__x", s.test && t("courses.backToEditing"), () => send("leave"));
    if (!s.test) {
      leave.setAttribute("aria-label", t("courses.close"));
      leave.innerHTML = CLOSE_ICON;
    }
    redraw(hud,
      el("div", "cwc-hud__row", el("strong", "cwc-hud__head", head), el("div", "cwc-hud__buttons", again, leave)),
      el("ol", "cwc-best", ...rows.slice(0, 8).map((r) => {
        const names = el("span", "", r.names.join(", "));
        if (r.team) names.prepend(teamDot(r.team), " ");
        return el("li", r.me ? "is-me" : "", names, el("strong", "", c.win === "score" ? `★ ${r.score}` : r.ms === null ? "–" : clock(r.ms, true)));
      })));
  }

  /** Where to go next, for the arrow at the edge of the screen. */
  function targets({ state: s, course: c, on }: Playing): CoursePart[] {
    if (s.phase !== "go" || s.done || s.riding) return [];
    if (s.step < lastStep(c)) return c.parts.filter((p) => p.kind === "checkpoint" && p.n === s.step + 1);
    if (c.win === "score") return c.parts.filter((p) => p.kind === "coin" && !s.taken.includes(p.id));
    return c.parts.filter((p) => p.kind === "finish" && meets(p.needs, on, s.score));
  }

  /** Points there as long as none of it is in sight: a phone shows only a small part of a room. */
  function showWay(): void {
    const me = game.getSelfPosition();
    const from = me && game.getTileViewportPosition(me.x, me.z, 0.3);
    const seen = run && from ? targets(run).flatMap((part) => {
      const at = game.getTileViewportPosition(part.x, part.z, 0.3);
      return at ? [{ part, at, far: Math.hypot(at.x - from.x, at.y - from.y) }] : [];
    }) : [];
    way.hidden = !seen.length;
    if (!from || !seen.length) return;
    const box = root.getBoundingClientRect();
    const [left, right, top, bottom] = [box.left + 8, box.right - 8, hud.getBoundingClientRect().bottom + 4, box.bottom - 70];
    const inside = ({ x, y }: { x: number; y: number }): boolean => x > left && x < right && y > top && y < bottom;
    way.hidden = !inside(from) || seen.some((s) => inside(s.at));
    if (way.hidden) return;
    const { part, at, far } = seen.sort((a, b) => a.far - b.far)[0]!;
    const [dx, dy] = [(at.x - from.x) / far, (at.y - from.y) / far];
    // As far that way as the arrow still fits.
    const room = (d: number, less: number, more: number): number => (d > 0 ? more / d : d < 0 ? less / -d : Infinity);
    const go = Math.max(0, Math.min(room(dx, from.x - left - 30, right - from.x - 30), room(dy, from.y - top - 30, bottom - from.y - 30)));
    const scale = root.clientWidth / box.width || 1;
    way.style.left = `${(from.x + dx * go - box.left) * scale}px`;
    way.style.top = `${(from.y + dy * go - box.top) * scale}px`;
    way.style.setProperty("--turn", `${Math.atan2(dy, dx)}rad`);
    if (way.dataset.kind !== part.kind) {
      way.dataset.kind = part.kind;
      redraw(way, icon(part.kind), el("i"));
    }
  }

  /** Only what changes with the clock. */
  function tickHud(now: number): void {
    if (!run) return;
    if (said.text && now > said.until) {
      said.text = "";
      renderHud();
    }
    const { state: s } = run;
    const inMs = s.phase === "ready" ? -(s.elapsedMs + now - run.at) : 0;
    const text = s.phase === "ready" ? String(Math.max(1, Math.ceil(inMs / 1000))) : now < goUntil ? t("courses.go") : "";
    if (count.textContent !== text) count.textContent = text;
    count.hidden = !text;
    const left = clock(leftMs(now));
    if (left === lastSecond) return;
    lastSecond = left;
    const time = hud.querySelector<HTMLElement>(".cwc-hud__time");
    if (time) {
      time.textContent = left;
      time.classList.toggle("is-low", leftMs(now) < 15_000);
    }
  }

  function renderAll(): void {
    renderChip();
    renderHud();
    renderInfo();
    settle = Math.max(settle, performance.now() + 300);
    if (shown) game.requestRenderFor(300);
  }

  return {
    open,
    close,
    receive,
    frame,
    reset() {
      close();
      editor.forget();
      backToEditor = false;
      room = lobby = run = null;
      buildIn = "";
      others = [];
      walls();
      show();
      renderAll();
    },
    dispose() {
      close();
      editor.forget();
      editor.dispose();
      win.pages.destroy();
      game.setRunWalls(null);
      scene.dispose();
      win.root.remove();
      root.remove();
      top.remove();
    },
  };
}
