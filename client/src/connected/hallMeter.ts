/**
 * What stands at the upper edge of every game of the hall: the points, the lives that are left, how far they are,
 * and with others who is ahead. Below it, for a moment, what to do. A game only says what it counts.
 */
import { t } from "@nspace/i18n";
import { button, el } from "./coursesDom.js";
import { CROWN, beaten, type Beaten } from "./hallClimb.js";
import { faceOf } from "./hallFaces.js";
import { pressAnyhow } from "./press.js";
import type { HallPlayer, HallRun } from "./hallTypes.js";

export type Meters = {
  /** Without it, the points of this player. Null: this game does not show any. */
  points?: number | null;
  /** What stands behind the points when they are something else, such as "rooms". */
  unit?: string;
  lives?: { left: number; of: number };
  /** Something they have so and so much of, such as pushes that are left. `low`: nearly none. */
  store?: { icon: StoreIcon; n: number; low?: boolean; label: string };
  /** Where they are, such as "Wave 2". */
  stage?: string;
  /** The points grow with every step: no "+1" each time. */
  grows?: boolean;
  /** What is done of this stage. Up to eight parts are single ones, more are a line. */
  goal?: { done: number; of: number };
  /** With others: who is ahead in this game, the first one first, and what stands behind the name instead of the points. */
  people?: ReadonlyArray<{ a: string; text: string }>;
  /** What to do right now, in a few words. It takes the place of what the game is about. */
  hint?: string | null;
  tone?: "good" | "bad";
  /** With others: the color of each player in the world, in the order of the run. It is behind their points. */
  colors?: readonly number[];
};
/** `about`: what the game is about, while it begins. */
export type Shown = Meters & { about?: string | null };

const PARTS = 8;
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500 4.300 13a5 5 0 0 1 7.100-7.100l.6.6.6-.6A5 5 0 0 1 19.700 13z"/></svg>';

const ICONS = {
  crystal: '<path d="M12 2.500 18 10l-6 11.500L6 10z" fill="#9fdcff"/><path d="M6 10h12M12 2.500V21.500"/>',
  gem: '<path d="M6.500 4h11L22 9.500 12 21 2 9.500z" fill="#ff7c9a"/><path d="M2 9.500h20M8.500 9.500 12 21l3.500-11.500L12 4z"/>',
  paint: '<path d="M12 2.500c4 5 6.500 8.300 6.500 11.700a6.500 6.500 0 0 1-13 0C5.500 10.800 8 7.500 12 2.500z" fill="#f472b6"/>',
  eye: '<path d="M2 12c3-5 6.300-7 10-7s7 2 10 7c-3 5-6.300 7-10 7s-7-2-10-7z" fill="#fff"/><circle cx="12" cy="12" r="3.500" fill="#14203a"/>',
  clock: '<circle cx="12" cy="13" r="8.500" fill="rgba(255,255,255,.16)"/><path d="M12 8.500V13l3 2M9.500 2.500h5"/>',
} as const;
export type StoreIcon = keyof typeof ICONS;

/** The way to `HallInfo`. */
export function infoButton(press: () => void): HTMLButtonElement {
  const b = button("info", "cww-exit cww-info", el("b", "", "i"), () => {});
  pressAnyhow(b, press);
  b.setAttribute("aria-label", t("hall.how"));
  b.title = t("hall.how");
  return b;
}

export class HallMeter {
  readonly root = el("div", "cwm");
  private readonly stage = el("span", "cwm-stage");
  private readonly points = el("b", "cwm-points");
  private readonly unit = el("span", "cwm-unit");
  private readonly plus = el("span", "cwm-plus");
  /** Past everybody on the board. */
  private readonly crown = el("span", "cwm-crown");
  /** What they have just got past, for a moment. */
  private readonly beat = el("p", "cwm-beat");
  private readonly lives = el("span", "cwm-lives");
  private readonly store = el("span", "cwm-store");
  private readonly goal = el("span", "cwm-goal");
  private readonly people = el("ol", "cwm-people");
  private readonly says = el("p", "cwm-says");
  private readonly bar = el("div", "cwm-bar", this.lives, el("span", "cwm-count", this.crown, this.points, this.unit, this.plus), this.store, this.stage, this.goal);
  private was = { run: 0, points: 0, lives: 0, store: 0, said: "", drawn: "", beaten: 0 as Beaten };

  /** `passed`: they have just got past their own best (1), or everybody on the board (2). `tells`: what to say then, when it was something else that they beat. */
  constructor(private readonly passed: (level: 1 | 2) => void = () => {}, private readonly tells?: () => string) {
    this.root.hidden = true;
    this.crown.innerHTML = CROWN;
    this.crown.hidden = true;
    this.beat.setAttribute("role", "status");
    this.says.setAttribute("role", "status");
    this.root.append(this.bar, this.beat, this.people, this.says);
  }

  /** `run` null: nothing is counted now. `watched`: it is about nobody on this screen. */
  show(run: HallRun | null, m: Shown, watched: boolean): void {
    this.root.hidden = !run;
    if (!run) {
      this.was.drawn = "";
      return;
    }
    const me = run.players.find((p) => p.me);
    const points = m.points === undefined ? (me?.points ?? null) : m.points;
    const says = m.hint ?? m.about ?? "";
    const own = m.people && new Map(m.people.map((p, i) => [p.a, { i, text: p.text }]));
    const others = run.mode !== "together" ? [] : own ? run.players.filter((p) => own.has(p.address)).sort((a, b) => own.get(a.address)!.i - own.get(b.address)!.i) : ranked(run.players);
    const drawn = JSON.stringify([run.id, points, m.unit, m.lives, m.store, m.stage, m.goal, says, m.tone, watched, !!m.colors, others.map((p) => [p.address, p.points, p.out, p.me, own?.get(p.address)?.text])]);
    if (drawn === this.was.drawn) return;
    const again = run.id !== this.was.run;
    this.was.drawn = drawn;

    this.points.hidden = points === null;
    this.points.textContent = (points ?? 0).toLocaleString();
    this.points.setAttribute("aria-label", m.unit ? `${points ?? 0} ${m.unit}` : t("hall.points", { points: points ?? 0 }));
    this.unit.hidden = !m.unit;
    this.unit.textContent = m.unit ?? "";
    const more = (points ?? 0) - this.was.points;
    if (!again && more > 0) {
      if (!m.grows || more > 2) {
        this.plus.textContent = `+${more.toLocaleString()}`;
        restart(this.plus, "is-on");
        restart(this.points, "is-up");
      }
    } else if (again) this.plus.classList.remove("is-on");

    const level = points === null || run.mode === "together" ? 0 : beaten(run.beat, points);
    this.crown.hidden = level < 2;
    this.points.classList.toggle("is-best", level > 0);
    if (again) this.beat.classList.remove("is-on");
    // Whoever comes back to a run is not told again.
    if (level > (again ? 2 : this.was.beaten)) {
      this.beat.textContent = this.tells?.() ?? t(level === 2 ? (run.mode === "daily" ? "hall.over.firstToday" : "hall.over.first") : "hall.over.record");
      restart(this.beat, "is-on");
      if (!watched) this.passed(level as 1 | 2);
    }
    this.was.beaten = level;

    this.lives.hidden = !m.lives;
    if (m.lives) {
      const { left, of } = m.lives;
      if (this.lives.childElementCount !== of) this.lives.innerHTML = HEART.repeat(of);
      [...this.lives.children].forEach((h, i) => h.classList.toggle("is-gone", i >= left));
      this.lives.setAttribute("aria-label", t("hall.lives", { n: left }));
      this.lives.setAttribute("role", "img");
      this.lives.classList.toggle("is-last", left === 1);
      if (!again && left < this.was.lives) restart(this.lives, "is-hit");
      this.was.lives = left;
    }

    this.store.hidden = !m.store;
    if (m.store) {
      const { icon, n, low, label } = m.store;
      if (this.store.dataset.icon !== icon) {
        this.store.dataset.icon = icon;
        this.store.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg><b></b>`;
      }
      this.store.lastElementChild!.textContent = String(n);
      this.store.setAttribute("aria-label", label);
      this.store.setAttribute("role", "img");
      this.store.title = label;
      this.store.classList.toggle("is-low", !!low);
      if (!again && n !== this.was.store && icon !== "clock") restart(this.store, n < this.was.store ? "is-less" : "is-more");
      this.was.store = n;
    }

    this.stage.hidden = !m.stage;
    this.stage.textContent = m.stage ?? "";
    this.goal.hidden = !m.goal;
    if (m.goal) {
      const { done, of } = m.goal;
      const few = of <= PARTS;
      this.goal.classList.toggle("is-line", !few);
      const n = few ? of : 1;
      if (this.goal.childElementCount !== n) this.goal.replaceChildren(...Array.from({ length: n }, () => el("i")));
      if (few) [...this.goal.children].forEach((e, i) => e.classList.toggle("is-done", i < done));
      else this.goal.style.setProperty("--done", String(Math.min(1, done / of)));
    }

    this.people.hidden = others.length < 2;
    const rest = others.filter((p, i) => i > 1 && !(p.me && !watched)).length;
    if (others.length > 3) this.people.dataset.more = String(rest);
    else delete this.people.dataset.more;
    const same = this.people.childElementCount === others.length && others.every((p, i) => (this.people.children[i] as HTMLElement).dataset.of === p.address);
    if (!same) this.people.replaceChildren(...others.map((p) => {
      const li = el("li", "", faceOf(p.address), el("span", "", p.name), el("b"));
      li.dataset.of = p.address;
      return li;
    }));
    others.forEach((p, i) => {
      const li = this.people.children[i] as HTMLElement;
      li.classList.toggle("is-me", !!p.me && !watched);
      li.classList.toggle("is-out", p.out);
      li.lastElementChild!.textContent = own?.get(p.address)?.text ?? p.points.toLocaleString();
      const color = m.colors?.[run.players.indexOf(p)];
      li.classList.toggle("has-color", color !== undefined);
      if (color !== undefined) li.style.setProperty("--of", `#${color.toString(16).padStart(6, "0")}`);
      // The "+n" would lie on the list.
      if (!p.me || watched) li.classList.remove("is-up");
      else if (!again && more > 0) restart(li, "is-up");
    });

    // The last words stay in it while it fades.
    if (says) {
      this.says.classList.toggle("is-good", m.tone === "good");
      this.says.classList.toggle("is-bad", m.tone === "bad");
    }
    if (says !== this.was.said) {
      if (says) this.says.textContent = says;
      if (says) restart(this.says, "is-on");
      else this.says.classList.remove("is-on");
    }
    if (says) this.apart();
    Object.assign(this.was, { run: run.id, points: points ?? 0, said: says });
  }

  /** What to do never lies on what is counted: when both do not fit next to each other, it goes below. */
  private apart(): void {
    this.says.style.top = "";
    const says = this.says.getBoundingClientRect();
    let { top } = says;
    for (const of of [this.bar, this.people]) {
      const { width, right, bottom } = of.getBoundingClientRect();
      if (width && says.left < right + 8 && top < bottom + 4) top = Math.round(bottom + 8);
    }
    if (top !== says.top) this.says.style.top = `${top}px`;
  }
}

/** The best first. Those with the same points stay in the order they came. */
export const ranked = (players: readonly HallPlayer[]): HallPlayer[] => [...players].sort((a, b) => b.points - a.points);

/** From its beginning, also while it still runs. */
function restart(e: HTMLElement, name: string): void {
  e.classList.remove(name);
  void e.offsetWidth;
  e.classList.add(name);
}
