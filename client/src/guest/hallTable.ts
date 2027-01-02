/** A game of the hall among the first games: the same rules as on the server, in this page alone (`post/solo.ts`). */
import { t } from "@nspace/i18n";
import type { HallWorldId } from "../../../server/src/hall/catalog.js";
import { el } from "../connected/coursesDom.js";
import { endingOf } from "../connected/hallOver.js";
import { Show } from "../connected/worlds/show.js";
import { WorldShell } from "../connected/worlds/shell.js";
import type { HallRun } from "../connected/hallTypes.js";
import { GAMES } from "../post/games.js";
import { Solo, newSeed } from "../post/solo.js";
import { postSeed } from "../../../server/src/hall/postLink.js";
import { seeded } from "../../../server/src/hall/random.js";
import { drawnFace } from "../game/identiconDataUrl.js";
import { guestBests } from "./bests.js";
import { Ear, rung } from "../connected/worlds/ear.js";
import { Found } from "./found.js";
import { dressed } from "./hats.js";
import { dressPosters } from "./posters.js";
import { robotFace } from "./robot.js";
import { SlideRobot } from "./slideRobot.js";
import type { Table, TableHost } from "./table.js";

/** Long enough for five rooms or so, and then they want to see who won. */
const RACE_S = 60;
/** In the doors of these rooms is a present, should there be a hat that they do not have. */
const GIFTS = [0, 2, 4, 6, 9, 12, 16];

export async function hallTable(id: HallWorldId, host: TableHost, behind: boolean): Promise<Table | null> {
  const { rules, world, moves } = GAMES[id];
  const [maker, show, , me] = await Promise.all([rules(), behind ? Show.load(id, host.me, host.free) : null, world(), dressed(host.me).catch(() => null)]);
  if ((behind && !show) || !host.parent.isConnected) return null;

  let clock = 0;
  let plays = false;
  // Where there are rules for two, Rusty is there too.
  const rival = id === "slide" ? new SlideRobot(seeded(postSeed(id, newSeed())).next) : undefined;
  if (rival) drawnFace(rival.address, robotFace().toDataURL());
  const solo = new Solo(id, maker, me?.own ?? host.me, 0, rival, rival && { time: RACE_S });
  solo.best = guestBests()[id] ?? 0;
  const shell = new WorldShell(id, world, {
    parent: host.parent,
    play: { act: (msg) => solo.act(msg, clock), leave: host.leave, desk: host.sound },
  });
  const hint = el("p", "first-game__hint");
  if (matchMedia("(pointer: coarse)").matches) hint.textContent = moves && t(`hall.how.${moves}.touch`);
  else hint.append(el("span", "cwx-keys", ...["W", "A", "S", "D"].map((k) => el("kbd", "", k))), el("span", "", moves && t(`hall.how.${moves}.keys`)));
  hint.hidden = true;
  shell.root.append(hint);
  if (show) shell.rest(show);
  const found = id === "slide" && me ? new Found() : null;
  const ear = new Ear(host.sound);
  let face = me?.url;
  let gift = 0;
  if (found) shell.root.append(found.count, found.pop);
  /** Where the next present is, and what was in the last one. */
  function gifts(run: HallRun): void {
    if (!found || !me) return;
    const room = (run.view as { sliders?: Array<{ a: string; room: number }> }).sliders?.find((s) => s.a === me.own)?.room ?? 0;
    if (run.phase === "go" && room > (GIFTS[gift] ?? Infinity) && !found.all) {
      while (room > (GIFTS[gift] ?? Infinity)) gift++;
      if (found.open()) {
        for (const [i, n] of [4, 6, 8].entries()) ear.bell(rung(n), { g: 0.14, in: i * 110 });
        dressPosters();
        void dressed(host.me).then(({ url }) => {
          for (const img of shell.root.querySelectorAll("img")) if (img.src === face) img.src = url;
          face = url;
        }, () => {});
      }
    }
    if (!found.all && GIFTS[gift] !== undefined) Object.assign(run.view, { gift: GIFTS[gift] });
  }

  /** Whoever moves knows how. */
  const moved = (e: Event): void => {
    if (solo.goes && !(e.target instanceof HTMLButtonElement)) hint.hidden = true;
  };
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, moved, true);

  return {
    id,
    root: shell.root,
    over: shell.over,
    start() {
      shell.over.leave();
      // Only the first time.
      hint.hidden = plays || !moves;
      plays = true;
      gift = 0;
      found?.clear();
      found?.show();
      solo.start(newSeed(), clock, false);
    },
    frame(now) {
      clock = now;
      const run = plays && solo.tick(now);
      if (run) {
        gifts(run);
        shell.update(run, now);
        if (run.phase === "over") {
          hint.hidden = true;
          found?.clear();
          if (found) found.count.hidden = true;
          // In a race there are other points than alone, so they are not compared.
          host.ended(rival ? 0 : (run.results?.rows[0]?.points ?? 0), endingOf(run));
        }
      }
      return shell.frame(now);
    },
    dispose() {
      for (const type of ["pointerdown", "keydown"]) window.removeEventListener(type, moved, true);
      found?.clear();
      ear.dispose();
      shell.dispose();
    },
  };
}
