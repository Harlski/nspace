import type { Look, Mark, PlayerName, RoomPart, Track, Walk } from "./api.js";
import { lastAt, Whereabouts, type Pose } from "./timeline.js";

/** Chat bubbles stay up this long, as in the game. */
/** One player, one key: a match writes a wallet without the spaces it has elsewhere. */
export const keyOf = (address: string): string => (address.startsWith("guest:") ? address : address.replace(/\s+/g, ""));

export const CHAT_MS = 5600;

/** One player in the room, by time. */
export class Person {
  readonly name: string;
  readonly look: Look;
  readonly walks: readonly Walk[];
  readonly bot: boolean;
  /** Under Admin Invisibility: the other players did not see them. */
  readonly hidden: boolean;
  /** They agreed that videos show who they are. */
  readonly inVideos: boolean;
  private readonly where: Whereabouts;
  private readonly said: readonly Mark[];

  constructor(readonly address: string, name: PlayerName | null, private readonly track: Track) {
    // A recording knows the name they had then.
    this.name = track.look?.displayName || name?.displayName || "";
    this.look = { ...track.look, ...(track.hidden ? { adminInvisible: true } : {}) };
    this.walks = track.walks;
    this.bot = track.bot === true;
    this.hidden = track.hidden === true;
    this.inVideos = name?.inVideos === true;
    this.said = track.marks.filter((m) => m.k === "chat" && m.text);
    this.where = new Whereabouts(track.parts, track.walks, track.marks, track.poses);
  }

  /** The same player as somebody else, saying only the lines that `keep` lets through. */
  as(address: string, displayName: string, keep: (line: string) => boolean): Person {
    const { look, marks } = this.track;
    return new Person(address, { displayName, username: null, profilePath: null }, {
      ...this.track,
      look: { ...look, displayName },
      marks: marks.filter((m) => m.k !== "chat" || keep(m.text ?? "")),
    });
  }

  /** The room they are in at `t`, or null when they are somewhere else. */
  partAt(t: number): RoomPart | null {
    const part = this.where.partAt(t);
    return part && t >= part.t0 && t < part.t1 ? part : null;
  }

  /** Null when they are not in `roomId` at `t`, or nothing says where. */
  poseAt(t: number, roomId: string): Pose | null {
    return this.partAt(t)?.roomId === roomId ? this.where.poseAt(t) : null;
  }

  /** What they last said, at most `withinMs` ago. */
  saidAt(t: number, withinMs: number): Mark | null {
    const m = this.said[lastAt(this.said, t, (s) => s.t)];
    return m && t - m.t < withinMs ? m : null;
  }
}
