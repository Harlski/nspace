/** Rows of a board, each with a way to see how it went where that is kept: on the title of a game and in its window. */
import { t } from "@nspace/i18n";
import { button, el, icon, type Child } from "./coursesDom.js";
import type { HallBoards, HallDay, HallGameId, HallRow } from "./hallTypes.js";
import { dayText } from "./hallDay.js";
import { worthOf } from "./hallWorth.js";

export type Look = (replay: number) => void;

export function boardRow(place: string, r: HallRow, worth: HTMLElement, look: Look, apart = false): HTMLElement {
  const { replay } = r;
  const li = el("li", `${r.me ? "is-me" : ""}${apart ? " is-apart" : ""}${replay === undefined ? "" : " is-kept"}`, el("i", "", place), el("span", "", r.name), worth);
  if (replay === undefined) return li;
  const see = button(`replay-${replay}`, "cwx-see", icon("run"), () => {});
  see.setAttribute("aria-label", t("hall.replay.look", { name: r.name }));
  li.append(see);
  // All of the row leads there. The button is for the keyboard, and says so.
  li.addEventListener("click", () => look(replay));
  return li;
}

/** The best games with others, by what whoever won them got. */
export function gamesList({ games }: Pick<HallBoards, "games">, look: Look): HTMLElement {
  return el("ol", "cwx-board", ...games.map((r, i) =>
    boardRow(String(i + 1), r, el("b", "", r.points.toLocaleString(), el("small", "", t("hall.games.of", { n: r.players }))), look)));
}

/** Days of the Daily Challenge that are over, as far back as somebody has asked. */
export class PastDays {
  private readonly known = new Map<HallGameId, { days: HallDay[]; more: boolean }>();
  private readonly asked = new Set<string>();

  /** `ask`: for the days before this one, or for the last ones. */
  constructor(private readonly ask: (game: HallGameId, before?: string) => void) {}

  came(game: HallGameId, days: HallDay[], more: boolean): void {
    const has = this.known.get(game)?.days ?? [];
    const older = days.filter((d) => !has.length || d.day < has.at(-1)!.day);
    // The same ones again: somebody looks at them after midnight, or on another day.
    this.known.set(game, has.length && older.length ? { days: [...has, ...older], more } : { days, more });
    for (const key of this.asked) if (key.startsWith(`${game} `)) this.asked.delete(key);
  }
  forget(): void {
    this.known.clear();
    this.asked.clear();
  }

  private want(game: HallGameId, before?: string): void {
    const key = `${game} ${before ?? ""}`;
    if (this.asked.has(key)) return;
    this.asked.add(key);
    this.ask(game, before);
  }

  /** What stands there now, and what it says, to know when it is something else. */
  of(game: HallGameId, look: Look): { key: string; is(): Child[] } {
    const known = this.known.get(game);
    if (!known) this.want(game);
    return {
      key: known ? `${game} ${known.days.length} ${known.days[0]?.day} ${known.more} ${t("hall.days")}` : "",
      is: () => {
        if (!known) return [];
        if (!known.days.length) return [el("p", "cwx-none", t("hall.days.none"))];
        const last = known.days.at(-1)!.day;
        return [
          ...known.days.map((d) => this.day(d, look)),
          known.more && button("earlier", "cwx-howto", t("hall.days.more"), () => this.want(game, last)),
        ];
      },
    };
  }

  private day({ day, rows, me, of }: HallDay, look: Look): HTMLElement {
    return el("section", "cwx-day",
      el("h3", "", dayText(day), el("small", "", t("hall.days.played", { n: of }))),
      el("ol", "cwx-board",
        ...rows.map((r, i) => boardRow(String(i + 1), r, worthOf(r), look)),
        me && boardRow(String(me.place), { name: t("hall.you"), points: me.points, moves: me.moves, me: true }, worthOf(me), look, true)));
  }
}
