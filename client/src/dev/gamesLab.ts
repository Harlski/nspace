/**
 * Games lab (dev only, not in the production build): play a community game against yourself, with
 * the rules engine of the server and the panel and frame of the client. No server, wallet or
 * account needed. `npm run addon:dev -- <id>` opens it as `/gamesLab.html?game=<id>`. A game with a
 * world of its own takes `&players=` from 1 to 4; with one player it fills the window, as in Space.
 * It takes `&bots=` as well, made-up players, so that there is somebody to see, and `&wait=`: a game that
 * begins on the clock begins after so many seconds. `&mode=` chooses the way to play for everybody. Without
 * it the page asks, and half of the made-up players choose each of them.
 */
import "../style.css";
import "@nspace/i18n/all";
import { getSharedTranslator, SUPPORTED_LOCALES, type SupportedLocale } from "@nspace/i18n";
import { CommunityGames, type GamesMsg } from "../../../server/src/communityGames/engine.js";
import type { BouncePlace } from "../../../server/src/communityGames/kinds/bounce.js";
import { GAME_KINDS } from "../../../server/src/communityGames/kinds/index.js";
import { isPlaceKind } from "../../../server/src/communityGames/kinds/types.js";
import type { Addon, AddonManifest } from "../../../server/src/communityGames/manifest.js";
import { GameWorld } from "../communityGames/gameWorld.js";
import { GamePanel } from "../communityGames/panel.js";
import { isGameWorldRoomId, type GameState, type PlaceState } from "../communityGames/types.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { LabBots } from "./labBots.js";

const files = import.meta.glob<AddonManifest>("../../../addons/*/addon.json", { eager: true, import: "default" });
const addons = new Map<string, Addon>();
const problems: string[] = [];
for (const m of Object.values(files)) {
  const game = GAME_KINDS[m.kind];
  const wrong = game ? game.problems(m.rules) : [`kind "${m.kind}" does not exist`];
  if (game && wrong.length === 0) addons.set(m.id, { ...m, game });
  else problems.push(`${m.id}: ${wrong.join("; ")}`);
}
document.getElementById("problems")!.textContent = problems.join("\n");

const q = new URLSearchParams(location.search);
let addonId = q.get("game") ?? "";
if (!addons.has(addonId)) addonId = [...addons.keys()][0]!;
let delay = Number(q.get("delay") ?? 0);
/** The halls of a game begin with each minute of this clock. */
const ahead = q.has("wait") ? 60_000 - Number(q.get("wait")) * 1000 - (Date.now() % 60_000) : 0;
const now = (): number => Date.now() + ahead;
const modesOf = (a: Addon): readonly string[] => (isPlaceKind(a.game) && a.game.place.modes) || [];
const MODES = [...new Set([...addons.values()].flatMap(modesOf))];
let mode = MODES.find((m) => m === q.get("mode")) ?? "";
let players = Math.min(4, Math.max(1, Number(q.get("players") ?? 2) || 1));
const PLAYERS = ["Ann", "Bo", "Cy", "Di"];
const NAMES = ["Eli", "Fay", "Gus", "Hana", "Ivo", "Jo", "Kim", "Lou", "Mo", "Nia", "Ola", "Pip"];
const BOTS = Array.from({ length: Math.min(40, Number(q.get("bots") ?? 0)) }, (_, i) => NAMES[i % 12]! + (i < 12 ? "" : Math.floor(i / 12) + 1));
/** Made-up addresses, only for the pictures. */
const address = (name: string): string => `NQ00 LAB0 ${name.toUpperCase()}`;
const log = document.getElementById("log")!;
const say = (line: string): void => {
  log.textContent = `${line}\n${log.textContent!.slice(0, 20_000)}`;
};

type View = { name: string; root: HTMLElement; title: HTMLElement; room: string; state: GameState | null; place: PlaceState | null; panel: GamePanel | null; world: GameWorld | null; seq: number; waiting: Map<number, (r: string | null) => void> };
const views = PLAYERS.map((name): View => {
  const root = document.createElement("div");
  root.className = "view";
  const h = document.createElement("h3");
  root.append(h);
  document.getElementById("views")!.append(root);
  return { name, root, title: h, room: "lab", state: null, place: null, panel: null, world: null, seq: 0, waiting: new Map() };
});
const nameOf = (a: string): string => [...PLAYERS, ...BOTS].find((n) => address(n) === a) ?? a.split(" ").at(-1)!;
const viewOf = (a: string): View => views.find((v) => address(v.name) === a)!;
const later = (fn: () => void): void => void (delay > 0 ? setTimeout(fn, delay) : queueMicrotask(fn));

/** Like the server does it: out of one room, into the other one, and the client shows it. */
function move(v: View, room: string): void {
  games.depart(address(v.name), room);
  v.room = room;
  games.arrive(address(v.name), room);
  games.resume(address(v.name));
  setTimeout(() => v.world?.roomShown(isGameWorldRoomId(room)), v.world?.msUntilClosed() ?? 0);
}

const games: CommunityGames = new CommunityGames(
  {
    now,
    random: Math.random,
    playerName: (_room, a) => nameOf(a),
    findPlayer: (_room, named) => named,
    busyElsewhere: () => false,
    send: (a, msg) => (viewOf(a) ? later(() => receive(viewOf(a), structuredClone(msg))) : bots.hear(a, msg)),
    broadcast: () => {},
    blocked: () => false,
    allowed: () => true,
    toWorld: (world, _from, a) => (viewOf(a) ? move(viewOf(a), world) : games.arrive(a, world)),
    fromWorld: (_world, _from, a) => viewOf(a) && move(viewOf(a), "lab"),
    stood: () => ({ x: 0, z: 0 }),
    bannerGame: () => null,
    bannersIn: () => [],
    bannerRooms: () => [],
    nameOf,
    liveRooms: () => [],
    closeWorld: () => {},
    record: () => {},
    log: () => {},
  },
  addons
);
const bots = new LabBots(() => games, now);
setInterval(() => games.tick(), 50);

function call(v: View, fn: string, args?: unknown, turn?: unknown): Promise<string | null> {
  const seq = ++v.seq;
  const msg = JSON.parse(JSON.stringify({ seq, fn, args, turn, gameId: v.place?.gameId ?? v.state?.gameId })) as Record<string, unknown>;
  return new Promise((done) => {
    v.waiting.set(seq, done);
    later(() => games.call(address(v.name), v.room, msg));
  }).then((reason) => {
    say(`${v.name} ${fn} ${args === undefined ? "" : JSON.stringify(args)} ${reason ? `refused: ${reason as string}` : "ok"}`);
    return reason as string | null;
  });
}

function receive(v: View, msg: GamesMsg): void {
  if (msg.type === "addonPlace") {
    v.place = msg;
    return v.world ? v.world.update(msg) : openWorld(v, msg);
  }
  if (msg.type === "addonNews") return v.world?.news(msg);
  if (msg.type === "addonResult") {
    v.waiting.get(msg.seq)?.(msg.ok ? null : (msg.reason ?? "not-now"));
    v.waiting.delete(msg.seq);
  } else if (msg.type === "addonGone") {
    if ((v.place ?? v.state)?.gameId !== msg.gameId) return;
    v.panel?.destroy();
    v.world?.leave(true);
    v.panel = v.place = v.state = null;
  } else if (msg.type === "addonState") {
    v.state = msg;
    if (v.name === "Ann") say(`state ${JSON.stringify({ phase: msg.phase, game: msg.game, you: msg.you, result: msg.result })}`);
    if (msg.phase === "inviting") return;
    const a = addons.get(msg.addonId)!;
    const titles = titlesOf(a);
    if (v.panel) v.panel.update(msg);
    else {
      v.panel = new GamePanel(
        v.root,
        { ...a, titles },
        {
          lang: () => getSharedTranslator().getLocale(),
          call: (fn, args, turn) => call(v, fn, args, turn),
          close: () => void call(v, v.state?.me ? "game.leave" : "game.unwatch"),
          picture: identiconDataUrl,
        },
        msg
      );
    }
  }
}

const titlesOf = (a: Addon) => Object.fromEntries(Object.entries(a.strings).map(([lang, s]) => [lang, s.title ?? a.id]));

/** As if one hung there. */
const banner = () => ({ x: innerWidth * 0.3, y: innerHeight * 0.55 });

function openWorld(v: View, s: PlaceState): void {
  const a = addons.get(s.addonId)!;
  const world = new GameWorld(
    v.root,
    { ...a, titles: titlesOf(a), ...(isPlaceKind(a.game) ? { most: Number((a.rules as { lobby: { most?: number } }).lobby.most), ...(a.game.place.tenths ? { tenths: true as const } : {}) } : {}) },
    {
      lang: () => getSharedTranslator().getLocale(),
      call: (fn, args, turn) => call(v, fn, args, turn),
      close: () => void call(v, "game.leave"),
      picture: identiconDataUrl,
      volume: () => 0.6,
      home: banner,
      shown: () => {},
      landed: () => {},
      done: () => {
        world.destroy();
        if (v.world === world) v.world = null;
      },
    },
    s,
    { from: banner, inMs: 0 }
  );
  v.world = world;
}

async function start(): Promise<void> {
  const [ann, bo, cy] = views as [View, View, View, View];
  const isWorld = isPlaceKind(addons.get(addonId)!.game);
  for (const v of views) {
    games.depart(address(v.name), "nowhere");
    v.panel?.destroy();
    v.world?.destroy();
    v.panel = v.world = v.place = v.state = null;
    v.room = "lab";
    const at = views.indexOf(v);
    v.root.hidden = isWorld ? at >= players : at > 2;
    v.title.textContent = !isWorld && at === 2 ? `${v.name} watches` : v.name;
  }
  document.body.classList.toggle("alone", isWorld && players === 1);
  bots.stop();
  if (isWorld) {
    const modes = modesOf(addons.get(addonId)!);
    const chosen = modes.includes(mode) ? mode : undefined;
    for (const v of views.slice(0, players)) {
      await call(v, "place.enter", { addonId });
      if (chosen) await call(v, "place.mode", { mode: chosen });
    }
    BOTS.forEach((name, i) => bots.start(address(name), addonId, chosen ?? modes[i % modes.length]));
    return;
  }
  await call(ann, "invite.open", { addonId });
  bo.state = cy.state = ann.state;
  await call(bo, "invite.accept");
  cy.state = ann.state;
  await call(cy, "game.watch");
}

// ---- controls ------------------------------------------------------------------------------------

const bar = document.getElementById("bar")!;
function select(label: string, options: readonly (readonly [string, string])[], value: string, change: (v: string) => void): void {
  const l = document.createElement("label");
  const s = document.createElement("select");
  for (const [v, text] of options) s.append(new Option(text, v, false, v === value));
  s.addEventListener("change", () => change(s.value));
  l.append(label, s);
  bar.append(l);
}
function button(text: string, press: () => void): void {
  const b = document.createElement("button");
  b.textContent = text;
  b.addEventListener("click", press);
  bar.append(b);
}
select("Game", [...addons.values()].map((a) => [a.id, a.strings.en!.title!] as const), addonId, (v) => {
  addonId = v;
  void start();
});
select("Language", SUPPORTED_LOCALES.map((l) => [l, l] as const), getSharedTranslator().getLocale(), (v) => {
  getSharedTranslator().setLocale(v as SupportedLocale);
  void start();
});
select("Players in a world", ["1", "2", "3", "4"].map((n) => [n, n] as const), String(players), (v) => {
  players = Number(v);
  void start();
});
select("Way to play", [["", "the page asks"], ...MODES.map((m) => [m, m] as const)], mode, (v) => {
  mode = v;
  void start();
});
select("Delay", [["0", "none"], ["200", "200 ms"], ["1000", "1 s"]], String(delay), (v) => (delay = Number(v)));
button("Restart", () => void start());
button("Bo loses the connection", () => games.disconnect(address("Bo")));
button("Bo is back", () => {
  games.arrive(address("Bo"), viewOf(address("Bo")).room);
  games.resume(address("Bo"));
});
button("Switch the game off", () => {
  for (const v of views) games.depart(address(v.name));
});

/** For tests: throws a player of Big Bounce with `v` right now, so that a script need not jump all the way up. */
function throwUp(i: number, v: number): void {
  const at = games["places"]["find"](address(PLAYERS[i]!));
  const place = at?.h.place as BouncePlace | undefined;
  const guest = at && place?.["people"].get(at.g.ref);
  if (!guest || guest.rests) return;
  Object.assign(guest, { v, from: 0 });
  place!["throwUp"](guest, now(), null);
}
if (addonId) void start();
Object.assign(window, { gamesLab: { views, games, throwUp, call: (i: number, fn: string, args?: unknown, turn?: unknown) => call(views[i]!, fn, args, turn) } });
