import { fetchRecording, type Mark, type Recording, type SessionReplay, type Track } from "./api.js";

/** A time in one room, seen without a visit: an idea for a Moment, or a saved one. */
export type RoomTime = { roomId: string; roomName: string; t0: number; t1: number; player?: string; momentId?: string };

/** What was recorded of it, as a replay with nobody in particular or `player` as its Subject. */
export async function roomReplay(at: RoomTime): Promise<SessionReplay | null> {
  const { roomId, momentId } = at;
  let { t0, t1 } = at;
  const found: Recording[] = [];
  // It may run over into the next stretch.
  for (const t of [t0, (t0 + t1) / 2, t1]) {
    if (found.some((r) => t >= r.t0 && t < r.t1)) continue;
    const rec = await fetchRecording(roomId, t, momentId);
    if (rec) found.push(rec);
  }
  if (found.length === 0) return null;
  // Before a room opened and after it closed there is nothing to see.
  t0 = Math.max(t0, Math.min(...found.map((r) => r.t0)));
  t1 = Math.min(t1, Math.max(...found.map((r) => r.t1)));

  const inside = (a: number, b = a): boolean => b >= t0 && a <= t1;
  const walks: Track["walks"] = [];
  const marks: Mark[] = [];
  for (const { players, recording } of found) {
    recording.tracks.forEach((track, i) => {
      const { address, displayName } = players[i]!;
      const name = track.look?.displayName || displayName;
      if (address === at.player) {
        walks.push(...track.walks.filter((w) => inside(w.t0, w.t1)));
        marks.push(...track.marks.filter((m) => inside(m.t)));
      } else marks.push(...track.marks.filter((m) => m.k === "chat" && inside(m.t)).map((m) => ({ ...m, by: name })));
    });
  }
  const subject = found.flatMap((r) => r.players).find((p) => p.address === at.player);
  return {
    session: {
      sessionId: "", address: subject?.address ?? "", startedAt: t0, endedAt: t1, lastAt: t1, device: null, nimiqPay: false, activeMs: t1 - t0,
    },
    player: subject ?? { displayName: "", username: null, profilePath: null },
    live: false,
    rooms: [{ roomId, t0, t1 }],
    roomNames: { [roomId]: at.roomName },
    truncated: false,
    playback: {
      walks: walks.sort((a, b) => a.t0 - b.t0),
      marks: marks.sort((a, b) => a.t - b.t),
      heat: {},
      recorded: found.map((r) => ({ roomId, t0: r.t0, t1: r.t1 })),
    },
  };
}
