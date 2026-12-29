/**
 * Games lab (dev only, not in the production build): play a community game against yourself, with
 * the rules engine of the server and the panel and frame of the client. No server, wallet or
 * account needed. `npm run addon:dev -- <id>` opens it as `/gamesLab.html?game=<id>`.
 */
import "../style.css";
import "@nspace/i18n/all";
import { getSharedTranslator, SUPPORTED_LOCALES, type SupportedLocale } from "@nspace/i18n";
import { CommunityGames, type GamesMsg } from "../../../server/src/communityGames/engine.js";
import { GAME_KINDS } from "../../../server/src/communityGames/kinds/index.js";
import type { Addon, AddonManifest } from "../../../server/src/communityGames/manifest.js";
import { GamePanel } from "../communityGames/panel.js";
import type { GameState } from "../communityGames/types.js";
import { identiconDataUrl } from "../game/identiconTexture.js";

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
const PLAYERS = ["Ann", "Bo", "Cy"];
/** Made-up addresses, only for the pictures. */
const address = (name: string): string => `NQ00 LAB0 ${name.toUpperCase()}`;
const log = document.getElementById("log")!;
const say = (line: string): void => {
  log.textContent = `${line}\n${log.textContent!.slice(0, 20_000)}`;
};

type View = { name: string; root: HTMLElement; state: GameState | null; panel: GamePanel | null; seq: number; waiting: Map<number, (r: string | null) => void> };
const views = PLAYERS.map((name): View => {
  const root = document.createElement("div");
  root.className = "view";
  const h = document.createElement("h3");
  h.textContent = name === "Cy" ? `${name} watches` : name;
  root.append(h);
  document.getElementById("views")!.append(root);
  return { name, root, state: null, panel: null, seq: 0, waiting: new Map() };
});
const viewOf = (a: string): View => views.find((v) => address(v.name) === a)!;
const later = (fn: () => void): void => void (delay > 0 ? setTimeout(fn, delay) : queueMicrotask(fn));

const games = new CommunityGames(
  {
    now: Date.now,
    random: Math.random,
    playerName: (_room, a) => viewOf(a).name,
    findPlayer: (_room, named) => named,
    busyElsewhere: () => false,
    send: (a, msg) => later(() => receive(viewOf(a), structuredClone(msg))),
    broadcast: () => {},
    blocked: () => false,
    allowed: () => true,
    log: () => {},
  },
  addons
);
setInterval(() => games.tick(), 50);

function call(v: View, fn: string, args?: unknown, turn?: unknown): Promise<string | null> {
  const seq = ++v.seq;
  const msg = JSON.parse(JSON.stringify({ seq, fn, args, turn, gameId: v.state?.gameId })) as Record<string, unknown>;
  return new Promise((done) => {
    v.waiting.set(seq, done);
    later(() => games.call(address(v.name), "lab", msg));
  }).then((reason) => {
    say(`${v.name} ${fn} ${args === undefined ? "" : JSON.stringify(args)} ${reason ? `refused: ${reason as string}` : "ok"}`);
    return reason as string | null;
  });
}

function receive(v: View, msg: GamesMsg): void {
  if (msg.type === "addonResult") {
    v.waiting.get(msg.seq)?.(msg.ok ? null : (msg.reason ?? "not-now"));
    v.waiting.delete(msg.seq);
  } else if (msg.type === "addonGone") {
    if (v.state?.gameId !== msg.gameId) return;
    v.panel?.destroy();
    v.panel = v.state = null;
  } else if (msg.type === "addonState") {
    v.state = msg;
    if (v.name === "Ann") say(`state ${JSON.stringify({ phase: msg.phase, game: msg.game, you: msg.you, result: msg.result })}`);
    if (msg.phase === "inviting") return;
    const a = addons.get(msg.addonId)!;
    const titles = Object.fromEntries(Object.entries(a.strings).map(([lang, s]) => [lang, s.title ?? a.id]));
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

async function start(): Promise<void> {
  const [ann, bo, cy] = views as [View, View, View];
  games.depart(address("Ann"));
  games.depart(address("Bo"));
  for (const v of views) {
    v.panel?.destroy();
    v.panel = v.state = null;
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
select("Delay", [["0", "none"], ["200", "200 ms"], ["1000", "1 s"]], String(delay), (v) => (delay = Number(v)));
button("Restart", () => void start());
button("Bo loses the connection", () => games.disconnect(address("Bo")));
button("Bo is back", () => {
  games.arrive(address("Bo"), "lab");
  games.resume(address("Bo"));
});
button("Switch the game off", () => {
  for (const v of views) games.depart(address(v.name));
});
if (addonId) void start();
Object.assign(window, { gamesLab: { views, games, call: (i: number, fn: string, args?: unknown, turn?: unknown) => call(views[i]!, fn, args, turn) } });
