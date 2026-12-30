import {
  fetchAround,
  fetchLayout,
  fetchRecording,
  ReplayError,
  type Around,
  type Change,
  type RoomLayout,
  type SessionReplay,
} from "./api.js";
import { isGameWorldRoomId } from "../communityGames/types.js";
import { isHallRunRoom } from "../connected/hallTypes.js";
import { isWildsRoomId } from "../wilds/types.js";
import { isFieldLikeRoomId } from "../worldcup/config.js";
import { boundsOf } from "./heatScale.js";
import { Person } from "./people.js";
import type { Timeline } from "./timeline.js";
import { rebuiltWorld, type World } from "./world.js";

/** The next recorded stretch is fetched this long before it is needed, on the viewer's clock. */
const FETCH_AHEAD_MS = 20_000;
/** Recorded stretches kept, so jumping back a little is quick. */
const MAX_KEPT = 4;

/** A room for some time: how it looked, who was in it and what there was to see. */
export type Scene = {
  world: World;
  people: Map<string, Person>;
  /** From a Room Recording, or worked out from the Event Log and the room as it is now. */
  recorded: boolean;
  t0: number;
  t1: number;
  shown: readonly Change[];
  gaps: readonly [number, number][];
  notes: string[];
};

/** Recorded stretches by room and time. Shared by the visits watched one after the other. */
export class Recordings {
  private readonly asked = new Map<string, Promise<Scene | null>>();
  private readonly ready = new Map<string, Scene | null>();

  /** The stretch around `t`; null when there turned out to be none, undefined while it loads. */
  at(roomId: string, t: number, momentId?: string): Scene | null | undefined {
    const loaded = this.loaded(roomId, t);
    if (loaded) return loaded;
    const key = this.key(roomId, t, momentId);
    if (this.ready.has(key)) return null;
    this.load(roomId, t, momentId);
    return undefined;
  }

  loaded(roomId: string, t: number): Scene | null {
    for (const s of this.ready.values()) if (s && s.world.roomId === roomId && t >= s.t0 && t < s.t1) return s;
    return null;
  }

  /** One request per ten seconds of a room is plenty: a stretch is much longer. */
  private key(roomId: string, t: number, momentId = ""): string {
    return `${roomId}@${Math.floor(t / 10_000)}@${momentId}`;
  }

  /** `momentId`: from what is kept with that Moment. */
  load(roomId: string, t: number, momentId?: string): void {
    const key = this.key(roomId, t, momentId);
    if (this.asked.has(key)) return;
    const p = fetchRecording(roomId, t, momentId)
      .then((rec): Scene | null => {
        if (!rec) return null;
        const { layout, world, shown, gaps, tracks } = rec.recording;
        return {
          world: { roomId, layout, changes: world },
          people: new Map(rec.players.map((p, i) => [p.address, new Person(p.address, p, tracks[i]!)])),
          recorded: true,
          t0: rec.t0,
          t1: rec.t1,
          shown,
          gaps,
          notes: [],
        };
      })
      .catch(() => null);
    this.asked.set(key, p);
    void p.then((scene) => {
      this.ready.set(key, scene);
      const kept = [...this.ready].filter(([, s]) => s);
      for (const [old] of kept.slice(0, Math.max(0, kept.length - MAX_KEPT))) {
        this.ready.delete(old);
        this.asked.delete(old);
      }
    });
  }
}

/** Fetches what is needed to show each moment of a visit, recorded where there is a recording. */
export class Scenes {
  private readonly rebuilt = new Map<string, { asked: Promise<Scene>; scene: Scene | null }>();
  private around: Around | null = null;
  private aroundFailed = false;
  /** The other players are there, or could not be loaded. */
  readonly settled: Promise<void>;

  constructor(
    private readonly replay: SessionReplay,
    private readonly timeline: Timeline,
    /** Null for a room without a visit: then there is only what was recorded. */
    private readonly visit: { id: string; day: string | null } | null,
    private readonly recordings: Recordings,
    private readonly momentId?: string
  ) {
    this.settled = (visit ? fetchAround(visit.id, visit.day) : Promise.resolve(null))
      .catch(() => null)
      .then((around) => {
        this.around = around;
        this.aroundFailed = visit !== null && around === null;
        // Those without them stay on screen until the better ones are ready.
        for (const [roomId, { scene }] of this.rebuilt) this.build(roomId, scene);
      });
  }

  /** The scene of `t`, or null while it loads. Starts loading what is needed. */
  at(t: number, speed: number): Scene | null {
    const roomId = this.timeline.partAt(t)?.roomId;
    if (!roomId) return null;
    const recorded = this.covered(roomId, t) ? this.recordings.at(roomId, t, this.momentId) : this.recordings.loaded(roomId, t);
    if (recorded === undefined) return null;
    if (recorded) {
      const ahead = recorded.t1 + 1;
      if (ahead - t < FETCH_AHEAD_MS * speed && this.covered(roomId, ahead)) this.recordings.load(roomId, ahead, this.momentId);
      return recorded;
    }
    if (!this.rebuilt.has(roomId)) this.build(roomId, null);
    return this.rebuilt.get(roomId)!.scene;
  }

  private build(roomId: string, shown: Scene | null): void {
    const asked = this.rebuild(roomId);
    this.rebuilt.set(roomId, { asked, scene: shown });
    void asked.then((scene) => {
      if (this.rebuilt.get(roomId)?.asked === asked) this.rebuilt.set(roomId, { asked, scene });
    });
  }

  private covered(roomId: string, t: number): boolean {
    return this.timeline.recorded.some((r) => r.roomId === roomId && t >= r.t0 && t < r.t1);
  }

  private async rebuild(roomId: string): Promise<Scene> {
    const { around, replay, timeline } = this;
    let layout: RoomLayout | null = null;
    let failed = "";
    try {
      layout = await fetchLayout(roomId);
    } catch (e) {
      failed = e instanceof ReplayError ? e.message : "Could not load this room.";
    }
    const bounds = boundsOf(replay.playback.heat[roomId] ?? null);
    const world = rebuiltWorld(roomId, layout ?? { roomId, roomBounds: bounds }, around?.around.blocks[roomId] ?? []);
    const people = new Map<string, Person>();
    const me = replay.session.address;
    people.set(
      me,
      new Person(me, replay.player, { parts: replay.rooms as SessionReplay["rooms"], walks: [...timeline.walks], marks: [...timeline.marks] })
    );
    around?.players.forEach((p, i) => people.set(p.address, new Person(p.address, p, around.around.tracks[i]!)));
    const { standIns } = world;
    return {
      world,
      people,
      recorded: false,
      t0: timeline.start,
      t1: timeline.end,
      shown: [],
      gaps: [],
      notes: [
        failed || (layout ? "Built up from the log, on the room as it is now." : "This room has no saved layout, so only a floor is drawn."),
        standIns > 0 ? `${standIns} gold ${standIns === 1 ? "block is" : "blocks are"} no longer there; stand-ins show where.` : "",
        timeline.walks.some((w) => w.roomId === roomId && w.source === "guess")
          ? "Dashed lines are from before routes were logged: only where each walk started and ended is known."
          : "",
        isWildsRoomId(roomId) ? "Trees and enemies are only known where the room was recorded." : "",
        isGameWorldRoomId(roomId) ? "What happened in the game is only known where the room was recorded." : "",
        isHallRunRoom(roomId) ? "This run was not recorded, so nobody knows what the game showed." : "",
        isFieldLikeRoomId(roomId) ? "Where the ball was is only known where the room was recorded." : "",
        !this.visit ? "Nobody else is shown where the room was not recorded." : this.aroundFailed ? "The other players could not be loaded." : !around ? "Loading the other players…" : around.around.truncated ? "Too many players for one replay: some are missing." : "",
      ].filter(Boolean),
    };
  }
}
