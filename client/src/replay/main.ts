/**
 * `/replay.html`: watch one visit (`?session=…&day=…`) or see a room's heatmap over some days
 * (`?room=…&from=…&to=…`). `?player=…` finds their latest visit, with `&at=…` the one of that
 * moment. `?moment=…` is a saved
 * Moment, `?watch=…&t0=…&t1=…` a time in a recorded room. For system admins; opened from
 * `/admin/replay`.
 */
import { fetchHeat, fetchLayout, fetchMoment, findVisit, ReplayError } from "./api.js";
import { $, el, isTyping, params, setParam, status } from "./dom.js";
import { HeatOverlay } from "./heatOverlay.js";
import { boundsOf, busyBounds } from "./heatScale.js";
import { IDEA_MARGIN_MS, run, showRoomTime, showSession, wireCamera } from "./sessionView.js";
import { ReplayStage } from "./stage.js";

async function showHeatmap(roomId: string): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const from = $<HTMLInputElement>("from");
  const to = $<HTMLInputElement>("to");
  from.value = params.get("from") ?? today;
  to.value = params.get("to") ?? today;
  from.max = to.max = today;
  $("range").hidden = false;
  for (const id of ["follow", "everyone", "theirs"]) $(id).hidden = true;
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
    if (e.key === "t") stage.toggleTop();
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
  run(stage, () => true);
}

/** The longest that is shown of a room at once. */
const MAX_ROOM_MS = 30 * 60_000;

async function showIdea(roomId: string): Promise<void> {
  const t0 = Number(params.get("t0"));
  const t1 = Math.min(Number(params.get("t1")), t0 + MAX_ROOM_MS);
  if (!(t0 > 0) || !(t1 > t0)) throw new ReplayError("This link has no time in it.");
  const who = params.get("who");
  const layout = await fetchLayout(roomId).catch(() => null);
  const room = { roomId, roomName: layout?.displayName || roomId, t0: t0 - IDEA_MARGIN_MS, t1: t1 + IDEA_MARGIN_MS };
  await showRoomTime({ ...room, ...(who ? { player: who } : {}) }, null);
}

async function showMoment(id: string): Promise<void> {
  const m = await fetchMoment(id);
  if (!m) throw new ReplayError("This Moment was deleted.");
  if (m.recorded) await showRoomTime({ roomId: m.roomId, roomName: m.roomName, t0: m.t0, t1: m.t1, momentId: m.id, ...(m.player ? { player: m.player } : {}) }, m);
  else if (m.sessionId) {
    // Nobody recorded the room, so the visit is all there is.
    for (const [k, v] of [["moment", null], ["session", m.sessionId], ["day", m.day ?? null], ["at", String(m.t0)]] as const) setParam(k, v);
    await showSession(m.sessionId);
  } else throw new ReplayError("This room was not recorded then.");
}

async function main(): Promise<void> {
  const session = params.get("session");
  const room = params.get("room");
  // Back to the same filters when the list is where we came from.
  const ref = document.referrer && new URL(document.referrer);
  if (ref && ref.origin === location.origin && ref.pathname === "/admin/replay") $<HTMLAnchorElement>("back").href = ref.href;
  const player = params.get("player");
  if (session) await showSession(session);
  else if (player) {
    const at = Number(params.get("at"));
    const found = await findVisit(player, at || Date.now());
    if (!found) throw new ReplayError(at ? "This player was not in the game around then." : "This player was not in the game since yesterday.");
    params.delete("player");
    params.set("session", found.sessionId);
    setParam("day", found.day);
    await showSession(found.sessionId);
  }
  else if (params.get("moment")) await showMoment(params.get("moment")!);
  else if (params.get("watch")) await showIdea(params.get("watch")!);
  else if (room) await showHeatmap(room);
  else throw new ReplayError("Pick a visit or a room in Admin → Session replay.");
}

main().catch((e: unknown) => {
  if (!(e instanceof ReplayError)) console.error("[replay]", e);
  status(e instanceof ReplayError ? e.message : "Something went wrong. Reload to try again.");
});
