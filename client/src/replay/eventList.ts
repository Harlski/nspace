import type { VisitRow } from "./api.js";
import { EVENT_GROUPS, eventRows, howLong, type EventGroup, type EventRow } from "./describe.js";
import { $, el, press, utcTime } from "./dom.js";
import { clock, type Timeline } from "./timeline.js";

const MAX_LISTED = 1500;
/** After a finger touched the list it stays where it is for this long. */
const TOUCHED_MS = 6000;
const canHover = matchMedia("(hover: hover)");

/** Somebody in the room now, for the list. */
export type Here = {
  address: string;
  name: string;
  note: string;
  followed: boolean;
  /** Their own visit can be watched. */
  watchable: boolean;
};

export type Tab = EventGroup | "here" | "visits";

export type EventListOptions = {
  roomName: (id: string) => string;
  onPick: (t: number) => void;
  onFollow: (address: string) => void;
  onWatch: (address: string) => void;
  /** Null where there is no player whose visits could be listed. */
  visits: { now: string; list: () => Promise<{ visits: VisitRow[]; roomNames: Record<string, string> }>; open: (v: VisitRow) => void } | null;
  /** Leave out what there is nothing of. */
  short: boolean;
  /** The tab to begin with, when there is something in it. */
  tab?: Tab;
};

/** What happened, as a list to jump from; who else is in the room; and the player's other visits. */
export class EventList {
  tab: Tab = "here";
  private readonly rows: Map<EventGroup, EventRow[]>;
  private shown: EventRow[] = [];
  private nowAt = -2;
  private hereSig = "";
  private readonly hereCount = el("small", {});
  private touchedAt = -Infinity;

  constructor(private readonly timeline: Timeline, private readonly o: EventListOptions) {
    this.rows = new Map(EVENT_GROUPS.map((g) => [g.id, eventRows(g.id, timeline.marks, timeline.rooms, timeline.stretches)]));
    const has = (id: EventGroup): boolean => this.rows.get(id)!.length > 0;
    const groups = EVENT_GROUPS.filter((g) => !o.short || has(g.id));
    const tab = (value: Tab, title: string, ...label: (Node | string)[]): HTMLElement =>
      el("button", { type: "button", value, title, onclick: () => this.pick(value) }, ...label);
    $("groups").replaceChildren(
      ...groups.map((g) => tab(g.id, "", g.label, el("small", { textContent: String(this.rows.get(g.id)!.length) }))),
      tab("here", "Who is in the room now", "Here now", this.hereCount),
      ...(o.visits ? [tab("visits", "Other visits of this player", "Visits")] : [])
    );
    const first = groups.find((g) => has(g.id))?.id;
    const wanted = o.tab === "here" || (o.tab === "visits" && o.visits) || groups.some((g) => g.id === o.tab) ? o.tab : undefined;
    this.open(wanted ?? (o.short && (!first || first === "rooms") ? "here" : (first ?? "snags")));
    $("events").ontouchmove = () => (this.touchedAt = performance.now());
  }

  /** On a phone the list is closed at first, and a second tap on its tab closes it again. */
  private pick(tab: Tab): void {
    const { classList } = $("side");
    const close = tab === this.tab && classList.contains("is-open");
    classList.toggle("is-open", !close);
    if (!close) this.open(tab);
  }

  private open(tab: Tab): void {
    press($("groups"), tab);
    this.tab = tab;
    this.shown = [];
    this.nowAt = -2;
    this.hereSig = "";
    if (tab === "visits") void this.openVisits();
    else if (tab !== "here") this.openGroup(tab);
  }

  private openGroup(group: EventGroup): void {
    const all = this.rows.get(group)!;
    this.shown = all.slice(0, MAX_LISTED);
    const items: HTMLElement[] = this.shown.map((row) =>
      el(
        "li",
        {},
        el(
          "button",
          { type: "button", onclick: () => this.o.onPick(row.t) },
          el("span", { textContent: clock(row.t - this.timeline.start) }),
          el("span", {}, row.text, el("small", { textContent: this.o.roomName(row.roomId) }))
        )
      )
    );
    if (all.length === 0) items.push(el("li", { className: "rp-none", textContent: "None in this visit" }));
    if (all.length > MAX_LISTED) items.push(el("li", { className: "rp-none", textContent: `${all.length - MAX_LISTED} more, on the timeline only` }));
    $("events").replaceChildren(...items);
  }

  private async openVisits(): Promise<void> {
    const none = (textContent: string): void => $("events").replaceChildren(el("li", { className: "rp-none", textContent }));
    none("Loading…");
    const { now, list, open } = this.o.visits!;
    const found = await list().catch(() => null);
    if (this.tab !== "visits") return;
    if (!found?.visits.length) return none(found ? "No other visits in the logs" : "Could not load the visits");
    const did = (v: VisitRow): string => {
      const parts = [[v.mined, "mined"], [v.built, "built"], [v.chats, v.chats === 1 ? "message" : "messages"], [v.snags, v.snags === 1 ? "snag" : "snags"]] as const;
      const rooms = v.rooms.map((id) => found.roomNames[id] ?? id);
      const where = rooms.slice(0, 2).join(", ") + (rooms.length > 2 ? ` +${rooms.length - 2}` : "");
      return [where, ...parts.filter(([n]) => n > 0).map(([n, what]) => `${n.toLocaleString("en")} ${what}`)].filter(Boolean).join(" · ");
    };
    $("events").replaceChildren(
      ...found.visits.map((v) =>
        el(
          "li",
          { className: v.sessionId === now ? "is-now" : "" },
          el(
            "button",
            { type: "button", onclick: () => open(v) },
            el("span", {}, `${utcTime(v.startedAt).replace(/ UTC$/, "")} · ${v.activeMs > 0 ? howLong(v.activeMs) : "did nothing"}${v.live ? " · online" : ""}`, el("small", { textContent: did(v) }))
          )
        )
      )
    );
    $("events").querySelector(".is-now")?.scrollIntoView({ block: "center" });
  }

  /** Who is in the room now. Cheap to call every frame. */
  setHere(list: readonly Here[]): void {
    this.hereCount.textContent = String(list.length);
    if (this.tab !== "here") return;
    const sig = JSON.stringify(list);
    if (sig === this.hereSig) return;
    this.hereSig = sig;
    $("events").replaceChildren(
      ...list.map((p) =>
        el(
          "li",
          { className: `rp-one${p.followed ? " is-now" : ""}` },
          el(
            "button",
            { type: "button", title: "Follow with the camera", onclick: () => this.o.onFollow(p.address) },
            el("span", { textContent: p.followed ? "◉" : "○" }),
            el("span", {}, p.name, el("small", { textContent: p.note }))
          ),
          ...(p.watchable
            ? [el("button", { type: "button", className: "rp-watch", textContent: "Watch", title: `Go on with the visit of ${p.name} from this moment`, onclick: () => this.o.onWatch(p.address) })]
            : [])
        )
      ),
      ...(list.length === 0 ? [el("li", { className: "rp-none", textContent: "Nobody that we know of" })] : [])
    );
  }

  /** Highlights the last event before `t` and keeps it in sight. */
  markNow(t: number): void {
    if (this.shown.length === 0) return;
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
    const held = canHover.matches ? events.matches(":hover") : performance.now() - this.touchedAt < TOUCHED_MS;
    if (!held && (top < events.scrollTop || top + li.offsetHeight > events.scrollTop + events.clientHeight)) {
      events.scrollTop = top - events.clientHeight / 2;
    }
  }
}
