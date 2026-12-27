import type { Game } from "../../game/Game.js";
import { keyOf } from "../people.js";
import { countdown, type Eye, type Line, type RoomPart } from "./part.js";

type Portal = Parameters<Game["addWorldcupPortal"]>[0];
type Match = { aAddress: string; bAddress: string; aCountry: string | null; bCountry: string | null; scoreA: number; scoreB: number; phase: string; remainingMs: number; kickoffRemainingMs?: number };

const flag = (country: string | null): string =>
  country && /^[A-Z]{2}$/i.test(country) ? `${String.fromCodePoint(...[...country.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)))} ` : "";

/** Football against another player: the score, the crowd, and the portals to watch from other rooms. */
export class MatchPart implements RoomPart {
  private readonly portals = new Map<string, Portal>();
  private portalsShown = "[]";
  private match: { state: Match; at: number; over: boolean } | null = null;
  private crowd = "";
  private winner: string | null = null;

  constructor(private readonly game: Game) {}

  clear(): void {
    this.portals.clear();
    this.portalsShown = "";
    this.match = null;
    this.crowd = "";
    this.winner = null;
  }

  take(m: Line, at: number, fresh: boolean): void {
    switch (m.type) {
      case "matchPortalSpawn":
        this.portals.set(String(m.matchId), m as never);
        break;
      case "matchPortalRemove":
        this.portals.delete(String(m.matchId));
        break;
      case "worldcupLeaderboard":
        if (m.prevWinnerCountry !== undefined) this.winner = m.prevWinnerCountry as string | null;
        break;
      case "matchState":
        this.match = { state: m as never, at, over: m.phase === "ended" };
        break;
      case "matchGoal":
        if (this.match) this.match.state = { ...this.match.state, scoreA: Number(m.scoreA), scoreB: Number(m.scoreB) };
        break;
      case "matchEnded":
        this.match = { state: m as never, at, over: true };
        break;
    }
    if (fresh && (m.type === "matchGoal" || m.type === "matchEnded" || m.type === "goalScored")) this.game.worldcupCrowdCheer(1);
  }

  draw(_t: number, { subject }: Eye): void {
    const portals = JSON.stringify([...this.portals.values()]);
    if (portals !== this.portalsShown) {
      this.portalsShown = portals;
      this.game.setWorldcupPortals([...this.portals.values()]);
    }
    const s = this.match?.state;
    // The arrow over the goal they play at, for those who play.
    this.game.setWorldcupAttackGoal(!s || !subject ? null : keyOf(s.aAddress) === keyOf(subject) ? "a" : keyOf(s.bAddress) === keyOf(subject) ? "b" : null);
    const crowd = JSON.stringify([s?.aAddress, s?.bAddress, s?.aCountry, s?.bCountry, this.winner]);
    if (crowd === this.crowd) return;
    this.crowd = crowd;
    // Everybody else in the room sits in the stands.
    this.game.setWorldcupMatchParticipants(s?.aAddress ?? null, s?.bAddress ?? null);
    this.game.setWorldcupCrowdSideFlags(s?.aCountry ?? null, s?.bCountry ?? null);
    this.game.setWorldcupCrowdFlag(this.winner);
  }

  board(t: number, eye: Eye): string {
    if (!this.match) return "";
    const { state: s, at, over } = this.match;
    const score = `${flag(s.aCountry)}${eye.nameOf(s.aAddress)} ${s.scoreA} : ${s.scoreB} ${eye.nameOf(s.bAddress)} ${flag(s.bCountry)}`.trim();
    if (over) return `${score} · over`;
    const kickoff = (s.kickoffRemainingMs ?? 0) - (t - at);
    if (kickoff > 0) return `${score} · kick-off in ${countdown(kickoff)}`;
    return `${score} · ${s.phase === "golden" ? "golden goal, " : ""}${countdown(s.remainingMs - (t - at))}`;
  }
}
