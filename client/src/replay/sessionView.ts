import { isGameWorldRoomId } from "../communityGames/types.js";
import { openAiPanel } from "./aiPanel.js";
import { aiIsReady, fetchIdenticon, fetchVisitsOf, ReplayError, type Mark, type Moment, type SessionReplay, type View } from "./api.js";
import { openClipPanel } from "./clip/clipPanel.js";
import { $, el, hint, isTyping, params, press, setParam, setVisitInUrl, status, toggle, utcTime } from "./dom.js";
import { EventList, type Here } from "./eventList.js";
import { HeatOverlay } from "./heatOverlay.js";
import { boundsOf } from "./heatScale.js";
import { openMarkPanel } from "./markPanel.js";
import { CHAT_MS, keyOf } from "./people.js";
import { closePanel } from "./panel.js";
import { roomReplay, type RoomTime } from "./roomReplay.js";
import { GameReplay } from "./gameReplay.js";
import type { Eye } from "./rooms/part.js";
import type { Scene } from "./scenes.js";
import { ShownThings } from "./shownThings.js";
import { keepAwake, wireSmallScreen } from "./smallScreen.js";
import { ReplayStage, type ShownMark, type ShownPerson } from "./stage.js";
import { clock, Timeline } from "./timeline.js";
import { TimelineBar } from "./timelineBar.js";
import { readyAt, Visits, type Watched } from "./visit.js";

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64];
const DEFAULT_SPEED = 4;
/** How long a mark stays on the map, on the viewer's own clock. */
const MARK_MS = 1800;
/** The buttons for a little back and on, and the arrow keys. */
const STEP_MS = 5000;
/** Jumping to an event starts a little before it. */
const LEAD_IN_MS = 3000;
const TRAIL_WALKS = 24;
/** What a new Moment covers before it is changed: this much on both sides of now. */
const MARK_MS_AROUND = 10_000;
/** Going to another visit says so when it takes longer than this. */
const HINT_AFTER_MS = 250;
/** … and after this long the other visit is shown while the rest of it still loads. */
const MAX_WAIT_MS = 8000;
/** A room that is there this soon needs no word about loading. */
const LOADING_AFTER_MS = 200;
/** Shown before and after an idea, to choose better ends. */
export const IDEA_MARGIN_MS = 15_000;

export function wireCamera(stage: ReplayStage): void {
  $("turnLeft").addEventListener("click", () => stage.turn(-1));
  $("turnRight").addEventListener("click", () => stage.turn(1));
  const top = $("top");
  top.addEventListener("click", () => stage.toggleTop());
  stage.onViewChange = () => top.setAttribute("aria-pressed", String(stage.isTop));
}

/** Runs `step` every frame until the page goes away. False when somebody else draws now. */
export function run(stage: ReplayStage, step: (realMs: number) => boolean): void {
  let last = performance.now();
  const frame = (now: number): void => {
    const ms = Math.min(100, Math.max(0, now - last));
    last = now;
    if (step(ms)) stage.frame(ms / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** A visit being watched: what the parts of the page share. */
export type Watching = {
  readonly timeline: Timeline;
  stage: ReplayStage;
  time: () => number;
  seek: (t: number) => void;
  setPlaying: (on: boolean) => void;
  setSpeed: (n: number) => void;
  /** Draws `t` on the stage. False while something for it still has to load. */
  show: (t: number, realMsPerSecond: number) => Scene | null;
  /** What `show` put over the picture of the room, into a Clip. */
  drawOver: ShownThings["drawOver"];
  /** While set, the page leaves time and picture alone. */
  hold: boolean;
  /** While a Clip is made: who is in it, and its camera. */
  clip: { scene: (s: Scene) => Scene; alias: (address: string) => string; beforeFrame: (t: number) => void } | null;
};

/** One visit, from its log. */
export async function showSession(id: string): Promise<void> {
  const visits = new Visits();
  watch(visits, await visits.visit({ id, day: params.get("day") }));
}

/** A time in a recorded room: a saved Moment, or an idea for one. */
export async function showRoomTime(at: RoomTime, moment: Moment | null): Promise<void> {
  const replay = await roomReplay(at);
  if (!replay) throw new ReplayError("This room was not recorded then.");
  const visits = new Visits();
  watch(visits, visits.room(replay, at, moment));
}

/** Watches `first`, and from there any other visit without leaving the page. */
function watch(visits: Visits, first: Watched): void {
  const stage = new ReplayStage($("canvas"), $("input"));
  const overlay = new HeatOverlay(stage, { optional: true });
  const things = new ShownThings(stage.game, $("canvas"));
  const world = new GameReplay($("game"), fetchIdenticon, () => (matchMedia("(max-width: 760px) and (min-height: 481px)").matches ? 78 : 46));
  wireCamera(stage);

  /** What is watched now, whose it is, and its timeline and list. */
  let w = first;
  let subject = "";
  let bar: TimelineBar;
  let list: EventList | null = null;
  let t = 0;
  let playing = false;
  let speed = 1;
  let everyone = true;
  let theirView = false;
  /** Who the camera is on. */
  let target = "";
  let scene: Scene | null = null;
  let heatRoom = "";
  let said = "";
  /** The snag last jumped to. During its lead-in, "next" and "previous" count from the snag itself. */
  let jumped: { snag: Mark; from: number } | null = null;

  // The game counts blocks coming back and usables running out by the clock, so it gets the clock of the visit.
  Date.now = () => Math.round(t);

  const roomName = (roomId: string): string => w.replay.roomNames[roomId] ?? roomId;
  const seek = (to: number): void => {
    t = Math.min(w.timeline.end, Math.max(w.timeline.start, to));
  };
  const setPlaying = (on: boolean): void => {
    if (on && t >= w.timeline.end) t = w.timeline.start;
    playing = on;
    $("play").textContent = on ? "❚❚" : "▶";
    $("play").setAttribute("aria-label", on ? "Pause" : "Play");
    keepAwake(on);
  };
  const speeds = $("speeds");
  const speedList = $<HTMLSelectElement>("speed");
  const setSpeed = (n: number): void => {
    speed = n;
    press(speeds, String(n));
    speedList.value = String(n);
  };
  const theirs = $("theirs");
  const setTheirView = (on: boolean): void => {
    theirView = on;
    theirs.setAttribute("aria-pressed", String(on));
    if (!on) stage.setFollow(true);
  };
  const skip = $<HTMLInputElement>("skip");

  /** Puts `next` on the page in place of what was there. The room, the camera and the time stay. */
  const take = (next: Watched): void => {
    closePanel();
    const { replay, timeline, room, moment } = (w = next);
    subject = target = replay.session.address;
    scene = null;
    heatRoom = said = "";
    jumped = null;
    if (room) drawRoomTime(room, moment);
    else drawWho(replay, timeline);
    if (moment || room) {
      $("backTo").textContent = "Moments";
      $<HTMLAnchorElement>("back").href = "/admin/replay?view=moments";
    }
    void next.picture.then((url) => w === next && stage.setActorPicture(url));

    $("timeline").replaceChildren();
    bar = new TimelineBar($("timeline"), timeline, { roomName, onSeek: seek });
    list = new EventList(timeline, {
      roomName,
      onPick: (at) => seek(at - LEAD_IN_MS),
      onFollow: followPlayer,
      onWatch: (address) => void goTo(address),
      visits: subject ? { now: replay.session.sessionId, list: visitsOfSubject, open: (v) => void openVisit(v) } : null,
      short: room !== null,
      tab: list?.tab,
    });
    void drawNeighbours();

    // Of a time in a room every second counts, so nothing there is skipped.
    if (room) skip.checked = false;
    for (const e of [$("metric").parentElement!, skip.parentElement!, $("prevSnag"), $("nextSnag")]) e.hidden = room !== null;
    $<HTMLButtonElement>("nextSnag").disabled = $<HTMLButtonElement>("prevSnag").disabled = timeline.snags.length === 0;
    $("everyone").hidden = $("follow").hidden = !subject;
    theirs.hidden = !next.traced?.hasView;
    if (theirView && theirs.hidden) setTheirView(false);
    $("mark").hidden = moment !== null;
    // A video is made of the picture of the room, and a game in a world of its own is not in it.
    $("clip").hidden = !moment || isGameWorldRoomId(timeline.rooms[0]?.roomId ?? "");
    $("askAi").hidden = !aiReady || !next.id;
  };

  // --- from one visit to another
  let turn = 0;
  /** Where each visit was left, for Back. */
  const leftAt = new Map<string, number>();
  /** Shows `load` once all of it is there. Until then what was on goes on. */
  const change = async (load: Promise<Watched>, opts: { who: string; at?: number; push: boolean }): Promise<void> => {
    if (watching.hold) return;
    const mine = ++turn;
    const slow = setTimeout(() => mine === turn && hint(`Going to ${opts.who}…`, true), HINT_AFTER_MS);
    try {
      const next = await load;
      const at = (): number => Math.min(next.timeline.end, Math.max(next.timeline.start, opts.at ?? t));
      await Promise.all([readyAt(next, at(), speed, MAX_WAIT_MS), next.picture]);
      if (mine !== turn || watching.hold) return;
      const to = at();
      if (w.id) leftAt.set(w.id.id, t);
      if (opts.push) setVisitInUrl(next.id!.id, next.id!.day, true);
      take(next);
      t = to;
      if (stage.follow) stage.glide();
      stage.setFollow(true);
      hint(null);
    } catch (e) {
      if (mine === turn) hint(e instanceof ReplayError ? e.message : "Could not load this visit.");
    } finally {
      clearTimeout(slow);
    }
  };
  /** On with the visit of somebody in the room, from this very moment. */
  const goTo = async (address: string): Promise<void> => {
    const who = scene?.people.get(address);
    if (!who || who.bot || address === subject) return;
    await change(visits.of(address, t), { who: who.name || "them", push: true });
  };
  const openVisit = async (v: { sessionId: string; day: string; startedAt: number }): Promise<void> => {
    if (v.sessionId === w.replay.session.sessionId) return;
    await change(visits.visit({ id: v.sessionId, day: v.day }), { who: "that visit", at: v.startedAt, push: true });
  };
  window.addEventListener("popstate", () => {
    const url = new URLSearchParams(location.search);
    const id = url.get("session");
    // What is not a visit starts over.
    if (!id) return location.reload();
    const day = url.get("day");
    params.set("session", id);
    if (day) params.set("day", day);
    void visits.visit({ id, day }).then(
      ({ timeline }) => void change(visits.visit({ id, day }), { who: "the visit before", ...(t >= timeline.start && t <= timeline.end ? {} : { at: leftAt.get(id) }), push: false }),
      () => hint("Could not load this visit.")
    );
  });

  const lists = new Map<string, ReturnType<typeof fetchVisitsOf>>();
  const visitsOfSubject = (): ReturnType<typeof fetchVisitsOf> => {
    let p = lists.get(subject);
    if (!p) {
      const address = subject;
      p = fetchVisitsOf(address, w.timeline.start);
      p.catch(() => lists.delete(address));
      lists.set(address, p);
    }
    return p;
  };
  /** The arrows beside the name: their visit before this one, and the one after it. */
  const drawNeighbours = async (): Promise<void> => {
    const [older, newer] = [$<HTMLButtonElement>("older"), $<HTMLButtonElement>("newer")];
    older.hidden = newer.hidden = !w.id;
    older.disabled = newer.disabled = true;
    if (!w.id) return;
    const from = w;
    const found = await visitsOfSubject().catch(() => null);
    if (w !== from || !found) return;
    const { startedAt } = w.replay.session;
    const before = found.visits.find((v) => v.startedAt < startedAt);
    const after = found.visits.filter((v) => v.startedAt > startedAt).pop();
    for (const [button, v] of [[older, before], [newer, after]] as const) {
      button.disabled = !v;
      button.onclick = () => v && void openVisit(v);
    }
  };

  const followPlayer = (address: string): void => {
    // A second click on the same player goes on with their visit.
    if (address === target && stage.follow && address !== subject) return void goTo(address);
    target = address;
    stage.setFollow(true);
    const who = scene?.people.get(address);
    // Likely the next one to watch.
    if (who && !who.bot && address !== subject) void visits.of(address, t).catch(() => {});
  };

  // --- controls
  $("bottom").hidden = false;
  $("side").hidden = false;
  wireSmallScreen();
  $("play").addEventListener("click", () => setPlaying(!playing));
  for (const n of SPEEDS) {
    speeds.append(el("button", { type: "button", value: String(n), textContent: `${n}×`, onclick: () => setSpeed(n) }));
    speedList.append(el("option", { value: String(n), textContent: `${n}×` }));
  }
  speedList.addEventListener("change", () => setSpeed(Number(speedList.value)));
  $("back5").addEventListener("click", () => seek(t - STEP_MS));
  $("on5").addEventListener("click", () => seek(t + STEP_MS));
  setSpeed(first.room ? 1 : DEFAULT_SPEED);
  const goToSnag = (next: boolean): void => {
    const at = jumped && t >= jumped.from && t <= jumped.snag.t ? jumped.snag.t : t;
    const snag = next ? w.timeline.snagAfter(at) : w.timeline.snagBefore(at);
    if (!snag) return;
    seek(snag.t - LEAD_IN_MS);
    jumped = { snag, from: t };
  };
  $("nextSnag").addEventListener("click", () => goToSnag(true));
  $("prevSnag").addEventListener("click", () => goToSnag(false));
  $("copy").addEventListener("click", () => {
    setParam("at", null);
    setParam("t", String(Math.floor((t - w.timeline.start) / 1000)));
    void navigator.clipboard?.writeText(location.href).then(() => {
      $("copy").textContent = "Copied";
      setTimeout(() => ($("copy").textContent = "Copy link"), 1500);
    });
  });
  const follow = $("follow");
  stage.onFollowChange = (on) => follow.setAttribute("aria-pressed", String(on));
  follow.addEventListener("click", () => {
    if (!stage.follow) target = subject;
    stage.setFollow(!stage.follow);
  });
  stage.onPick = followPlayer;
  const jump = $("jump");
  jump.addEventListener("click", () => void goTo(target));
  toggle("everyone", everyone, (on) => (everyone = on));
  theirs.addEventListener("click", () => setTheirView(!theirView));
  window.addEventListener("keydown", (e) => {
    if (isTyping(e) || watching.hold) return;
    const far = e.shiftKey ? 30_000 : STEP_MS;
    const at = SPEEDS.indexOf(speed);
    if (e.key === " ") setPlaying(!playing);
    else if (e.key === "ArrowLeft") seek(t - far);
    else if (e.key === "ArrowRight") seek(t + far);
    else if (e.key === "n") goToSnag(true);
    else if (e.key === "p") goToSnag(false);
    else if (e.key === "f") follow.click();
    else if (e.key === "w") void goTo(target);
    else if (e.key === "[") $("older").click();
    else if (e.key === "]") $("newer").click();
    else if (e.key === "q") stage.turn(-1);
    else if (e.key === "e") stage.turn(1);
    else if (e.key === "t") stage.toggleTop();
    else if (e.key === "o") $("everyone").click();
    else if (e.key === "v" && !theirs.hidden) theirs.click();
    else if (e.key === "m" && !$("mark").hidden) $("mark").click();
    else if (e.key === "+" || e.key === "=") setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, at + 1)]!);
    else if (e.key === "-") setSpeed(SPEEDS[Math.max(0, at - 1)]!);
    else return;
    e.preventDefault();
    if (e.target instanceof HTMLButtonElement) e.target.blur();
  });

  // --- picture
  const drawMarks = (at: number): void => {
    const hold = MARK_MS * speed;
    const shown: ShownMark[] = [];
    for (const m of w.timeline.marksBetween(at - hold, at)) {
      if (m.x === undefined || m.z === undefined || m.k === "arrive" || m.k === "gate" || m.roomId !== stage.roomId) continue;
      shown.push({ kind: m.k, x: m.x, z: m.z, fresh: 1 - (at - m.t) / hold });
    }
    stage.setMarks(shown.slice(-40));
  };

  /** Whose eyes the room is seen with, under the name they have in this picture. */
  const eyeOf = (at: number, me: string, them: string, people: Scene["people"]): Eye => ({
    subject: me,
    follows: them,
    nameOf: (address) => [...people.values()].find((p) => keyOf(p.address) === keyOf(address))?.name ?? "",
    wildsZone: w.timeline.wildsZoneAt(at),
    hallEnds: (game, before) => w.timeline.hallEndsBefore(game, before),
  });

  const show = (at: number, perSecond: number): Scene | null => {
    const { timeline, traced } = w;
    const found = w.scenes.at(at, perSecond);
    if (!found) return null;
    const { clip } = watching;
    const next = clip?.scene(found) ?? found;
    const [me, them] = clip ? [clip.alias(subject), clip.alias(target)] : [subject, target];
    const roomId = next.world.roomId;
    const mine = timeline.poseAt(at);
    const bounds = next.world.layout.roomBounds ?? boundsOf(null);
    stage.showWorld(next.world, at, mine ?? { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 });
    const people: ShownPerson[] = [];
    for (const p of next.people.values()) {
      if (!everyone && p.address !== me && p.address !== them) continue;
      const pose = p.poseAt(at, roomId) ?? (p.address === me ? mine : null);
      if (!pose) continue;
      const line = p.saidAt(at, CHAT_MS * perSecond);
      people.push({ address: p.address, name: p.name, look: p.look, pose, said: line && { text: line.text!, ageMs: (at - line.t) / perSecond } });
    }
    const following = people.some((p) => p.address === them) ? them : me;
    stage.setPeople(people, me, following);
    things.show(next, at, eyeOf(at, me, them, next.people));
    stage.setField(things.field());
    // Nothing is over a game of the hall that its players did not see.
    stage.setTrail(things.inHall ? [] : timeline.recentWalks(at, TRAIL_WALKS), at);
    if (things.inHall) {
      stage.setMarks([]);
      stage.withoutRing();
    } else drawMarks(at);
    const screen = traced?.screenAt(at) ?? null;
    if (theirView && screen) {
      stage.setFollow(false);
      stage.lookThrough(screen);
    }
    stage.setPointer(traced?.pointerAt(at) ?? null, traced?.trailAt(at) ?? [], theirView ? null : screen);
    if (clip) world.hide();
    else world.show(next, at, playing ? perSecond : 0, [them, me]);
    $("stage").classList.toggle("is-game", world.visible);
    $("stage").classList.toggle("is-hall", things.inHall);
    $("stage").classList.toggle("is-covered", things.covered);
    // Of a jump into a game all that came before has to be worked through.
    if (!things.ready) return null;
    scene = next;
    return next;
  };

  const drawTexts = (now: Scene): void => {
    const { timeline, traced, room, replay } = w;
    const roomId = now.world.roomId;
    if (heatRoom !== roomId) {
      heatRoom = roomId;
      overlay.show(replay.playback.heat[roomId] ?? null);
    }
    const away = timeline.away.some((a) => t >= a.t0 && t < a.t1);
    const lost = now.gaps.some(([a, b]) => t >= a && t < b);
    const notes = [
      now.recorded ? "Recorded: this is what players saw." : "",
      ...now.notes,
      world.note(),
      room || world.visible || things.covered || timeline.poseAt(t) ? "" : "They did not walk here, so where they stood is not known.",
      lost ? "Nothing was written down for a moment here." : "",
      traced?.qualityAt(t) ?? "",
    ].filter(Boolean);
    const sig = [roomId, away, now.recorded, ...notes].join("|");
    if (sig !== said) {
      said = sig;
      $("now").replaceChildren(el("b", { textContent: roomName(roomId), className: now.recorded ? "is-recorded" : "" }), notes.join(" "));
      if (away) $("now").append(el("span", { className: "rp-away", textContent: "Away: the game was in a background tab" }));
      $("now").hidden = false;
    }
    const board = world.board(t) || things.board(t, eyeOf(t, subject, target, now.people));
    $("board").hidden = !board;
    $("board").textContent = board;
    const here: Here[] = [];
    for (const p of now.people.values()) {
      const part = p.partAt(t);
      if (part?.roomId !== roomId) continue;
      const note = [p.address === subject ? "The player of this replay" : "", p.bot ? "Not a person" : "", p.hidden ? "Hidden from the others" : "", p.poseAt(t, roomId) ? "" : "Where is not known"];
      here.push({
        address: p.address,
        name: p.name,
        note: note.filter(Boolean).join(", "),
        followed: stage.follow && p.address === target,
        watchable: !p.bot && p.address !== subject,
      });
    }
    list!.setHere(here);
    const other = here.find((p) => p.address === target && p.watchable);
    jump.hidden = !other;
    if (other) jump.textContent = `Watch ${other.name || "them"}`;
  };

  const watching: Watching = {
    get timeline() {
      return w.timeline;
    },
    stage,
    time: () => t,
    seek,
    setPlaying,
    setSpeed,
    show,
    drawOver: (g, width, height) => things.drawOver(g, width, height),
    hold: false,
    clip: null,
  };

  // --- Moments, Clips and the AI
  const aboutNow = (): { roomId: string; sessionId?: string; day?: string; player?: string; view: View } => ({
    roomId: w.timeline.partAt(t)?.roomId ?? "",
    ...(w.id ? { sessionId: w.id.id, ...(w.id.day ? { day: w.id.day } : {}) } : {}),
    ...(target ? { player: target } : {}),
    view: stage.getView(),
  });
  $("mark").addEventListener("click", () => {
    const { room, moment, timeline } = w;
    openMarkPanel({
      range: room && !moment ? { t0: room.t0 + IDEA_MARGIN_MS, t1: room.t1 - IDEA_MARGIN_MS } : { t0: Math.max(timeline.start, t - MARK_MS_AROUND), t1: Math.min(timeline.end, t + MARK_MS_AROUND) },
      start: timeline.start,
      title: room ? (params.get("title") ?? "") : "",
      now: () => Math.round(t),
      seek,
      about: aboutNow,
    });
  });
  $("clip").addEventListener("click", () => openClipPanel(watching, w.moment?.title ?? ""));
  let aiReady = false;
  void aiIsReady().then((ready) => {
    aiReady = ready;
    $("askAi").hidden = !ready || !w.id;
  });
  $("askAi").addEventListener("click", () => {
    const { id, timeline } = w;
    if (id) void openAiPanel(id.id, id.day, (ms) => seek(timeline.start + ms - LEAD_IN_MS));
  });

  take(first);
  seek((params.has("at") ? Number(params.get("at")) : w.timeline.start + Math.max(0, Number(params.get("t")) || 0) * 1000) || w.timeline.start);
  let framed = first.moment?.view;
  let waited = 0;

  run(stage, (realMs) => {
    if (watching.hold) {
      bar.draw(t);
      return false;
    }
    if (playing && scene) {
      t = w.timeline.advance(t, realMs * speed, skip.checked);
      if (t >= w.timeline.end) setPlaying(false);
    }
    // Time stands still while a room loads.
    const now = show(t, speed);
    if (now) {
      waited = 0;
      status(null);
      drawTexts(now);
      if (framed) {
        stage.setView(framed);
        framed = undefined;
      }
      watching.clip?.beforeFrame(t);
    } else {
      scene = null;
      // The last picture stays for a wait too short to read about.
      waited += realMs;
      if (waited > LOADING_AFTER_MS) status(`Loading ${roomName(w.timeline.partAt(t)?.roomId ?? "")}…`);
    }
    bar.draw(t);
    list!.markNow(t);
    $("clock").innerHTML = `<b>${clock(t - w.timeline.start)}</b> / ${clock(w.timeline.end - w.timeline.start)}`;
    return true;
  });
  setPlaying(!params.has("t") && !params.has("at"));
}

function drawWho({ player, session, live, truncated }: SessionReplay, timeline: Timeline): void {
  document.title = `${player.displayName} - Session replay - Nimiq Space`;
  const name = player.profilePath ? el("a", { href: player.profilePath, textContent: player.displayName }) : player.displayName;
  const facts = [utcTime(session.startedAt), session.device, session.nimiqPay ? "Nimiq Pay" : null].filter(Boolean).join(" · ");
  $("who").replaceChildren(el("b", {}, name), el("span", { textContent: facts }));
  if (live) $("who").append(el("span", { className: "rp-live", textContent: "online now" }));
  if (truncated) $("who").append(el("span", { textContent: `Very long visit: only the start is shown (${clock(timeline.end - timeline.start)} in all).` }));
}

function drawRoomTime({ roomName, t0 }: RoomTime, moment: Moment | null): void {
  document.title = `${moment?.title ?? roomName} - Session replay - Nimiq Space`;
  $("who").replaceChildren(
    el("b", { textContent: moment?.title ?? (params.get("title") || roomName) }),
    el("span", { textContent: `${roomName} · ${utcTime(t0)}` }),
    ...(moment?.note ? [el("span", { textContent: moment.note })] : []),
    ...(moment?.unnamedAt ? [el("span", { textContent: "Older than 90 days: only those who agreed still have a name." })] : [])
  );
}
