/**
 * `/replay.html`: watch one visit (`?session=…&day=…`) or see a room's heatmap over some days
 * (`?room=…&from=…&to=…`). For system admins; opened from `/admin/replay`.
 */
import {
  fetchHeat,
  fetchIdenticon,
  fetchLayout,
  fetchSession,
  ReplayError,
  type Heat,
  type Mark,
  type SessionReplay,
} from "./api.js";
import { EVENT_GROUPS, eventRows, type EventGroup, type EventRow } from "./describe.js";
import { boundsOf, busyBounds, cellAt, HEAT_METRICS, HeatScale, heatTotal, rampCss } from "./heatScale.js";
import { ReplayStage, type ShownMark } from "./stage.js";
import { clock, Timeline } from "./timeline.js";
import { TimelineBar } from "./timelineBar.js";

const SPEEDS = [1, 2, 4, 8, 16, 32, 64];
const DEFAULT_SPEED = 4;
/** How long a mark stays on the map, on the viewer's own clock. */
const MARK_MS = 1800;
const CHAT_MS = 4000;
/** Jumping to an event starts a little before it. */
const LEAD_IN_MS = 3000;
const TRAIL_WALKS = 24;
const MAX_LISTED = 1500;

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function status(text: string | null): void {
  $("status").hidden = text === null;
  if (text !== null) $("status").textContent = text;
}

function press(root: HTMLElement, value: string): void {
  for (const b of root.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.value === value));
}

function utcTime(t: number): string {
  return `${new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
}

const params = new URLSearchParams(location.search);

function setParam(key: string, value: string | null): void {
  if (value) params.set(key, value);
  else params.delete(key);
  history.replaceState(null, "", `?${params}`);
}

/** The heat drawn now: picks tiles for the tooltip and fills the legend. */
class HeatOverlay {
  private heat: Heat | null = null;
  private readonly select = $<HTMLSelectElement>("metric");

  constructor(private readonly stage: ReplayStage, private readonly opts: { optional: boolean; onDraw?: () => void }) {
    if (opts.optional) this.select.append(el("option", { value: "", textContent: "Off" }));
    for (const m of HEAT_METRICS) this.select.append(el("option", { value: m.id, textContent: m.label }));
    const wanted = params.get("heat") ?? "";
    if (HEAT_METRICS.some((m) => m.id === wanted)) this.select.value = wanted;
    this.select.addEventListener("change", () => {
      setParam("heat", this.select.value);
      this.draw();
    });
    const input = $("input");
    input.addEventListener("pointermove", (e) => this.tip(e));
    input.addEventListener("pointerleave", () => ($("tip").hidden = true));
  }

  show(heat: Heat | null): void {
    this.heat = heat;
    this.draw();
  }

  private cells(): number[] | null {
    return this.select.value ? (this.heat?.cells[this.select.value] ?? []) : null;
  }

  private draw(): void {
    const cells = this.cells();
    const metric = HEAT_METRICS.find((m) => m.id === this.select.value);
    this.stage.setHeat(cells);
    $("tip").hidden = true;
    const legend = $("legend");
    legend.hidden = !cells || !metric;
    if (!cells || !metric) return;
    if (cells.length === 0) {
      legend.replaceChildren(el("b", { textContent: metric.label }), "Nothing here");
      return;
    }
    const scale = new HeatScale(cells);
    const total = heatTotal(cells);
    const bar = el("div", { className: "rp-ramp" });
    bar.style.background = rampCss();
    legend.replaceChildren(
      el("b", { textContent: `${metric.label}: ${total.toLocaleString("en")} ${total === 1 ? metric.one : metric.many}` }),
      bar,
      el(
        "div",
        { className: "rp-ticks" },
        ...scale.ticks().map((n) => el("span", { textContent: n.toLocaleString("en") + (n === scale.top && scale.max > n ? "+" : "") }))
      )
    );
    const { walks = 0, guessedWalks = 0 } = this.heat ?? {};
    if (metric.id === "walk" && guessedWalks > 0) {
      const share = Math.round((guessedWalks / walks) * 100);
      legend.append(el("div", { textContent: `${share === 100 ? "All" : `${share}% of`} walks here are from before routes were logged, so only where they ended is counted.` }));
    }
  }

  private tip(e: PointerEvent): void {
    const tip = $("tip");
    const cells = this.cells();
    const metric = HEAT_METRICS.find((m) => m.id === this.select.value);
    const tile = cells?.length && metric && e.buttons === 0 ? this.stage.tileAt(e.clientX, e.clientY) : null;
    const hit = tile && cellAt(cells!, tile.x, tile.z);
    tip.hidden = !hit;
    if (!hit || !metric) return;
    const players = this.opts.optional ? "" : `, ${hit.players} daily player${hit.players === 1 ? "" : "s"}`;
    tip.textContent = `${hit.amount.toLocaleString("en")} ${hit.amount === 1 ? metric.one : metric.many}${players} (${tile!.x}, ${tile!.z})`;
    const box = $("stage").getBoundingClientRect();
    tip.style.left = `${Math.min(e.clientX - box.left + 14, box.width - tip.offsetWidth - 6)}px`;
    tip.style.top = `${Math.max(6, e.clientY - box.top - 34)}px`;
  }
}

function wireCamera(stage: ReplayStage): void {
  $("turnLeft").addEventListener("click", () => stage.turn(-1));
  $("turnRight").addEventListener("click", () => stage.turn(1));
}

/** Runs `step` every frame until the page goes away. */
function run(stage: ReplayStage, step: (realMs: number) => void): void {
  let last = performance.now();
  const frame = (now: number): void => {
    const ms = Math.min(100, Math.max(0, now - last));
    last = now;
    step(ms);
    stage.frame(ms / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function showHeatmap(roomId: string): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const from = $<HTMLInputElement>("from");
  const to = $<HTMLInputElement>("to");
  from.value = params.get("from") ?? today;
  to.value = params.get("to") ?? today;
  from.max = to.max = today;
  $("range").hidden = false;
  $("follow").hidden = true;
  $("back").textContent = "← All rooms";
  $<HTMLAnchorElement>("back").href = `/admin/replay?view=rooms&from=${from.value}&to=${to.value}`;

  const [layout, first] = await Promise.all([fetchLayout(roomId), fetchHeat(roomId, from.value, to.value)]);
  const name = params.get("name") || layout?.displayName || roomId;
  document.title = `${name} heatmap - Nimiq Space`;
  $("who").replaceChildren(el("b", { textContent: name }));

  const stage = new ReplayStage($("canvas"), $("input"));
  stage.follow = false;
  stage.showRoom(roomId, layout, boundsOf(first), { x: 0, z: 0 });
  stage.fit(busyBounds(first));
  wireCamera(stage);
  const overlay = new HeatOverlay(stage, { optional: false });
  overlay.show(first);
  status(null);
  window.addEventListener("keydown", (e) => {
    if (isTyping(e)) return;
    if (e.key === "q") stage.turn(-1);
    if (e.key === "e") stage.turn(1);
  });

  let turn = 0;
  const reload = async (): Promise<void> => {
    if (!from.value || !to.value) return;
    if (from.value > to.value) to.value = from.value;
    setParam("from", from.value);
    setParam("to", to.value);
    $<HTMLAnchorElement>("back").href = `/admin/replay?view=rooms&from=${from.value}&to=${to.value}`;
    const mine = ++turn;
    status("Loading…");
    try {
      const heat = await fetchHeat(roomId, from.value, to.value);
      if (mine !== turn) return;
      overlay.show(heat);
      status(null);
    } catch (e) {
      if (mine === turn) status(e instanceof ReplayError ? e.message : "Could not load the heatmap.");
    }
  };
  from.addEventListener("change", () => void reload());
  to.addEventListener("change", () => void reload());
  run(stage, () => {});
}

function isTyping(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.matches("input:not([type=checkbox]), select"));
}

async function showSession(id: string): Promise<void> {
  const replay = await fetchSession(id, params.get("day"));
  if (!replay) throw new ReplayError("This visit is not in the logs.");
  const timeline = new Timeline(replay);
  const roomName = (roomId: string): string => replay.roomNames[roomId] ?? roomId;
  drawWho(replay, timeline);

  const stage = new ReplayStage($("canvas"), $("input"));
  const overlay = new HeatOverlay(stage, { optional: true });
  wireCamera(stage);
  void fetchIdenticon(replay.session.address).then((url) => url && stage.setActorPicture(url));

  let t = Math.min(timeline.end, timeline.start + Math.max(0, Number(params.get("t")) || 0) * 1000);
  let playing = false;
  let speed = DEFAULT_SPEED;
  /** The room being loaded or shown; time stands still while it loads. */
  let wanted = "";
  let loading = false;

  const seek = (to: number): void => {
    t = Math.min(timeline.end, Math.max(timeline.start, to));
  };
  const setPlaying = (on: boolean): void => {
    if (on && t >= timeline.end) t = timeline.start;
    playing = on;
    $("play").textContent = on ? "❚❚" : "▶";
    $("play").setAttribute("aria-label", on ? "Pause" : "Play");
  };

  const bar = new TimelineBar($("timeline"), timeline, { roomName, onSeek: seek });
  const list = new EventList(timeline, roomName, (at) => seek(at - LEAD_IN_MS));

  // --- controls
  $("bottom").hidden = false;
  $("side").hidden = false;
  $("play").addEventListener("click", () => setPlaying(!playing));
  const speeds = $("speeds");
  const setSpeed = (n: number): void => {
    speed = n;
    press(speeds, String(n));
  };
  for (const n of SPEEDS) {
    speeds.append(el("button", { type: "button", value: String(n), textContent: `${n}×`, onclick: () => setSpeed(n) }));
  }
  setSpeed(DEFAULT_SPEED);
  /** The snag last jumped to. During its lead-in, "next" and "previous" count from the snag itself. */
  let jumped: { snag: Mark; from: number } | null = null;
  const goToSnag = (next: boolean): void => {
    const at = jumped && t >= jumped.from && t <= jumped.snag.t ? jumped.snag.t : t;
    const snag = next ? timeline.snagAfter(at) : timeline.snagBefore(at);
    if (!snag) return;
    seek(snag.t - LEAD_IN_MS);
    jumped = { snag, from: t };
  };
  $("nextSnag").addEventListener("click", () => goToSnag(true));
  $("prevSnag").addEventListener("click", () => goToSnag(false));
  $<HTMLButtonElement>("nextSnag").disabled = $<HTMLButtonElement>("prevSnag").disabled = timeline.snags.length === 0;
  $("copy").addEventListener("click", () => {
    setParam("t", String(Math.floor((t - timeline.start) / 1000)));
    void navigator.clipboard?.writeText(location.href).then(() => {
      $("copy").textContent = "Copied";
      setTimeout(() => ($("copy").textContent = "Copy link"), 1500);
    });
  });
  const follow = $("follow");
  stage.onFollowChange = (on) => follow.setAttribute("aria-pressed", String(on));
  follow.addEventListener("click", () => stage.setFollow(!stage.follow));
  window.addEventListener("keydown", (e) => {
    if (isTyping(e)) return;
    const jump = e.shiftKey ? 30_000 : 5000;
    const at = SPEEDS.indexOf(speed);
    if (e.key === " ") setPlaying(!playing);
    else if (e.key === "ArrowLeft") seek(t - jump);
    else if (e.key === "ArrowRight") seek(t + jump);
    else if (e.key === "n") goToSnag(true);
    else if (e.key === "p") goToSnag(false);
    else if (e.key === "f") stage.setFollow(!stage.follow);
    else if (e.key === "q") stage.turn(-1);
    else if (e.key === "e") stage.turn(1);
    else if (e.key === "+" || e.key === "=") setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, at + 1)]!);
    else if (e.key === "-") setSpeed(SPEEDS[Math.max(0, at - 1)]!);
    else return;
    e.preventDefault();
    if (e.target instanceof HTMLButtonElement) e.target.blur();
  });

  // --- picture
  const enterRoom = async (roomId: string): Promise<void> => {
    wanted = roomId;
    loading = true;
    status(`Loading ${roomName(roomId)}…`);
    let layout = null;
    let failed = "";
    try {
      layout = await fetchLayout(roomId);
    } catch (e) {
      failed = e instanceof ReplayError ? e.message : "Could not load this room.";
    }
    if (wanted !== roomId) return;
    const heat = replay.playback.heat[roomId] ?? null;
    const bounds = boundsOf(heat);
    const at = timeline.poseAt(t) ?? { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
    stage.showRoom(roomId, layout, bounds, at);
    overlay.show(heat);
    status(null);
    drawNow(roomName(roomId), [
      failed || (layout ? "Drawn as the room is now." : "This room has no saved layout, so only a floor is drawn."),
      timeline.poseAt(t) ? "" : "They did not walk here, so where they stood is not known.",
      timeline.walks.some((w) => w.roomId === roomId && w.source === "guess")
        ? "Dashed lines are from before routes were logged: only where each walk started and ended is known."
        : "",
    ]);
    loading = false;
  };

  const drawMarks = (): void => {
    const hold = MARK_MS * speed;
    const shown: ShownMark[] = [];
    for (const m of timeline.marksBetween(t - hold, t)) {
      if (m.x === undefined || m.z === undefined || m.k === "arrive" || m.k === "gate" || m.roomId !== stage.roomId) continue;
      shown.push({ kind: m.k, x: m.x, z: m.z, fresh: 1 - (t - m.t) / hold });
    }
    stage.setMarks(shown.slice(-40));
  };
  const drawBubble = (): void => {
    const bubble = $("bubble");
    const said = timeline.marksBetween(t - CHAT_MS * speed, t).filter((m) => m.k === "chat" && m.text && m.roomId === stage.roomId).pop();
    const at = said ? stage.actorOnScreen() : null;
    bubble.hidden = !at;
    if (!said || !at) return;
    if (bubble.textContent !== said.text) bubble.textContent = said.text!;
    bubble.style.left = `${at.x}px`;
    bubble.style.top = `${at.y}px`;
  };

  run(stage, (realMs) => {
    if (playing && !loading) {
      t = timeline.advance(t, realMs * speed, $<HTMLInputElement>("skip").checked);
      if (t >= timeline.end) setPlaying(false);
    }
    const part = timeline.partAt(t);
    if (part && part.roomId !== wanted) void enterRoom(part.roomId);
    if (!loading) {
      stage.setPose(timeline.poseAt(t));
      stage.setTrail(timeline.recentWalks(t, TRAIL_WALKS), t);
      drawMarks();
      drawBubble();
    }
    bar.draw(t);
    list.markNow(t);
    $("clock").innerHTML = `<b>${clock(t - timeline.start)}</b> / ${clock(timeline.end - timeline.start)}`;
  });
  setPlaying(!params.has("t"));
}

function drawWho({ player, session, live, truncated }: SessionReplay, timeline: Timeline): void {
  document.title = `${player.displayName} - Session replay - Nimiq Space`;
  const name = player.profilePath ? el("a", { href: player.profilePath, textContent: player.displayName }) : player.displayName;
  const facts = [utcTime(session.startedAt), session.device, session.nimiqPay ? "Nimiq Pay" : null].filter(Boolean).join(" · ");
  $("who").replaceChildren(el("b", {}, name), el("span", { textContent: facts }));
  if (live) $("who").append(el("span", { className: "rp-live", textContent: "online now" }));
  if (truncated) $("who").append(el("span", { textContent: `Very long visit: only the start is shown (${clock(timeline.end - timeline.start)} in all).` }));
}

function drawNow(room: string, notes: string[]): void {
  $("now").replaceChildren(el("b", { textContent: room }), notes.filter(Boolean).join(" "));
  $("now").hidden = false;
}

/** What happened, as a list to jump from. */
class EventList {
  private readonly rows: Map<EventGroup, EventRow[]>;
  private shown: EventRow[] = [];
  private nowAt = -2;

  constructor(private readonly timeline: Timeline, private readonly roomName: (id: string) => string, private readonly onPick: (t: number) => void) {
    this.rows = new Map(EVENT_GROUPS.map((g) => [g.id, eventRows(g.id, timeline.marks, timeline.rooms)]));
    for (const g of EVENT_GROUPS) {
      $("groups").append(
        el("button", { type: "button", value: g.id, onclick: () => this.open(g.id) }, g.label, el("small", { textContent: String(this.rows.get(g.id)!.length) }))
      );
    }
    this.open(EVENT_GROUPS.find((g) => this.rows.get(g.id)!.length > 0)?.id ?? "snags");
  }

  private open(group: EventGroup): void {
    press($("groups"), group);
    const all = this.rows.get(group)!;
    this.shown = all.slice(0, MAX_LISTED);
    this.nowAt = -2;
    const items: HTMLElement[] = this.shown.map((row) =>
      el(
        "li",
        {},
        el(
          "button",
          { type: "button", onclick: () => this.onPick(row.t) },
          el("span", { textContent: clock(row.t - this.timeline.start) }),
          el("span", {}, row.text, el("small", { textContent: this.roomName(row.roomId) }))
        )
      )
    );
    if (all.length === 0) items.push(el("li", { className: "rp-none", textContent: "None in this visit" }));
    if (all.length > MAX_LISTED) items.push(el("li", { className: "rp-none", textContent: `${all.length - MAX_LISTED} more, on the timeline only` }));
    $("events").replaceChildren(...items);
  }

  /** Highlights the last event before `t` and keeps it in sight. */
  markNow(t: number): void {
    let i = -1;
    // The list is short enough to walk from where it was.
    for (i = Math.max(-1, Math.min(this.nowAt, this.shown.length - 1)); i >= 0 && this.shown[i]!.t > t; i--);
    while (i + 1 < this.shown.length && this.shown[i + 1]!.t <= t) i++;
    if (i === this.nowAt) return;
    this.nowAt = i;
    const events = $("events");
    events.querySelector(".is-now")?.classList.remove("is-now");
    const li = events.children[i] as HTMLElement | undefined;
    if (!li) return;
    li.classList.add("is-now");
    const top = li.offsetTop - events.offsetTop;
    if (!events.matches(":hover") && (top < events.scrollTop || top + li.offsetHeight > events.scrollTop + events.clientHeight)) {
      events.scrollTop = top - events.clientHeight / 2;
    }
  }
}

async function main(): Promise<void> {
  const session = params.get("session");
  const room = params.get("room");
  // Back to the same filters when the list is where we came from.
  const ref = document.referrer && new URL(document.referrer);
  if (ref && ref.origin === location.origin && ref.pathname === "/admin/replay") $<HTMLAnchorElement>("back").href = ref.href;
  if (session) await showSession(session);
  else if (room) await showHeatmap(room);
  else throw new ReplayError("Pick a visit or a room in Admin → Session replay.");
}

main().catch((e: unknown) => {
  if (!(e instanceof ReplayError)) console.error("[replay]", e);
  status(e instanceof ReplayError ? e.message : "Something went wrong. Reload to try again.");
});
