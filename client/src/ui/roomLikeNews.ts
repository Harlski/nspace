/**
 * New likes on your own rooms: what the Forum's For you and the Rooms window say about them, and
 * telling the server what was on the screen. The server sends `likesSeen` unless `ROOM_LIKE_NEWS_ENABLED=0`;
 * without it there are no rooms here and nothing is shown or sent.
 */
import { getSharedTranslator, t } from "@nspace/i18n";

/** Likes the owner knows about. `at`: when they last looked, on this device's clock; null if never. */
type Known = { count: number; at: number | null };
export type OwnRoomLikes = { id: string; likes: number; seen: Known };
export type RoomLook = { roomId: string; count: number };

/** Days in the player's own time zone, whatever the length of a day there. */
function dayNumber(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
}

/** "2 new likes since yesterday". */
export function newLikesLine(count: number, since: number | null, now = Date.now()): string {
  if (since === null) return t("rooms.newLikes", { count });
  const days = dayNumber(now) - dayNumber(since);
  if (days <= 0) return t("rooms.newLikes.sinceLook", { count });
  if (days === 1) return t("rooms.newLikes.sinceYesterday", { count });
  const sameYear = new Date(since).getFullYear() === new Date(now).getFullYear();
  const date = new Date(since).toLocaleDateString(getSharedTranslator().getLocale(), {
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return t("rooms.newLikes.sinceDate", { count, date });
}

export type RoomLikeNews = {
  /** Your own rooms, from each room list. */
  update: (list: OwnRoomLikes[]) => void;
  /** Rooms with a line. `unread` until it has been on the screen. */
  news: () => { id: string; line: string; unread: boolean }[];
  /** What to say at a room. Stays until the window closes, also once it has been seen. */
  line: (roomId: string) => string | null;
  /** These rooms are on the screen. */
  look: (roomIds: string[]) => void;
  /** Counts as a look as soon as `el` is really on the screen, not scrolled out of view. */
  watch: (el: HTMLElement, roomId: string) => void;
  unwatch: () => void;
  windowClosed: () => void;
};

export function createRoomLikeNews(o: {
  send: (looks: RoomLook[]) => void;
  /** `news` may have changed. */
  onChange: () => void;
}): RoomLikeNews {
  let rooms = new Map<string, OwnRoomLikes>();
  /** Counts the server has been told and may not know yet: a list on its way brings no dot back. */
  const told = new Map<string, number>();
  /** Rooms looked at since the window opened, with what their line started from, if there was one. */
  const looked = new Map<string, Known | null>();
  let observer: IntersectionObserver | null = null;
  const watched = new Map<Element, string>();

  const known = (r: OwnRoomLikes): number => Math.max(r.seen.count, told.get(r.id) ?? 0);

  function line(roomId: string): string | null {
    const r = rooms.get(roomId);
    if (!r) return null;
    const from = looked.get(roomId) ?? { count: known(r), at: r.seen.at };
    return r.likes > from.count ? newLikesLine(r.likes - from.count, from.at) : null;
  }

  function look(roomIds: string[]): void {
    const looks: RoomLook[] = [];
    for (const id of roomIds) {
      const r = rooms.get(id);
      if (!r) continue;
      const first = !looked.has(id);
      if (r.likes > known(r) && !looked.get(id)) looked.set(id, { count: known(r), at: r.seen.at });
      else if (first) looked.set(id, null);
      // Without news it still counts as a look: "since" is the last one.
      if (r.likes === r.seen.count && !(first && r.likes > 0)) continue;
      looks.push({ roomId: id, count: r.likes });
      told.set(id, r.likes);
    }
    if (!looks.length) return;
    o.send(looks);
    o.onChange();
  }

  return {
    update(list) {
      rooms = new Map(list.map((r) => [r.id, r]));
      for (const [id, count] of told) {
        const r = rooms.get(id);
        const left = Math.min(count, r?.likes ?? 0);
        if (!r || r.seen.count >= left) told.delete(id);
        else told.set(id, left);
      }
      o.onChange();
    },
    news: () =>
      [...rooms.values()].flatMap((r) => {
        const text = line(r.id);
        return text ? [{ id: r.id, line: text, unread: r.likes > known(r) }] : [];
      }),
    line,
    look,
    watch(el, roomId) {
      if (!rooms.has(roomId)) return;
      observer ??= new IntersectionObserver(
        (entries) =>
          look(entries.filter((e) => e.intersectionRatio >= 0.8).map((e) => watched.get(e.target) ?? "")),
        { threshold: 0.8 }
      );
      watched.set(el, roomId);
      observer.observe(el);
    },
    unwatch() {
      observer?.disconnect();
      watched.clear();
    },
    windowClosed() {
      looked.clear();
    },
  };
}
