import { mountDayNight } from "../../dayNight/index.js";
import { phaseAfter, type DayNightState } from "../../dayNight/sky.js";
import type { Game } from "../../game/Game.js";
import { mountHolidayDressing } from "../../holiday/index.js";
import { mountMiningFx } from "../../miningFx/index.js";
import type { Scene } from "../scenes.js";
import type { Line, RoomPart } from "./part.js";

/** Usables (rain, a disco ball) last at most this long. */
const DEPLOYED_MS = 10 * 60_000;
/** The sky is set again when it is off by this part of a day. */
const SKY_STEP = 0.002;

/** Lines that say how something is as a whole, what shows them, and how it is without one. */
const STATES: Record<string, { none: Line; show: (game: Game, m: never) => void }> = {
  ballState: { none: { type: "", balls: [] }, show: (g, m: { balls: never }) => g.applyWorldcupBalls(m.balls) },
  goalieState: { none: { type: "", goalies: [] }, show: (g, m: { goalies: never }) => g.applyWorldcupGoalies(m.goalies) },
  mosquitoTag: { none: { type: "" }, show: (g, m: Line) => g.setMosquitoTag(m.type ? (m as never) : null) },
  saleDisplays: { none: { type: "", saleDisplays: [] }, show: (g, m: { saleDisplays: never }) => g.setSaleDisplays(m.saleDisplays) },
  cosmeticGallery: { none: { type: "", cosmeticGallery: null }, show: (g, m: { cosmeticGallery: never }) => g.setCosmeticGallery(m.cosmeticGallery) },
};

/** The same line some time later: what counts down has gone on. */
function since(m: Line, ms: number): Line {
  if (ms <= 0) return m;
  const out: Line = { ...m };
  for (const [k, v] of Object.entries(m)) if (typeof v === "number" && /remainingMs$/i.test(k)) out[k] = Math.max(0, v - ms);
  return out;
}

/** What any room can have: the sky, balls, shop windows, bursts and party tricks. */
export class Basics implements RoomPart {
  private readonly mining: ReturnType<typeof mountMiningFx>;
  private readonly holiday: ReturnType<typeof mountHolidayDressing>;
  private readonly dayNight: ReturnType<typeof mountDayNight>;
  /** What is to be shown at the next `draw`. */
  private readonly states = new Map<string, { m: Line; at: number }>();
  private readonly shown = new Map<string, string>();
  private roomId = "";
  private sky: { state: DayNightState; from: number } | null = null;
  private skyShown: number | null = null;
  private lookShown: DayNightState["look"];

  constructor(private readonly game: Game) {
    this.mining = mountMiningFx(game);
    this.holiday = mountHolidayDressing(game);
    this.dayNight = mountDayNight(game);
  }

  clear({ world: { roomId, layout }, t0 }: Scene): void {
    // The game empties itself for another room.
    if (roomId !== this.roomId) this.shown.clear();
    this.roomId = roomId;
    for (const [type, { none }] of Object.entries(STATES)) this.states.set(type, { m: none, at: t0 });
    this.mining.clear();
    this.sky = layout.dayNight ? { state: layout.dayNight, from: t0 } : null;
    this.holiday.show(layout.holiday);
    this.dayNight.startWhole();
  }

  take(m: Line, at: number, fresh: boolean): void {
    if (STATES[m.type]) this.states.set(m.type, { m, at });
    else if (m.type === "dayNightState") this.sky = m.dayNight ? { state: m.dayNight as DayNightState, from: at } : null;
    else if (m.type === "holidayState") this.holiday.show(m.holiday as never);
    else if (m.type === "cosmeticDeployed") {
      const now = Date.now();
      if (now - at < DEPLOYED_MS && Number(m.expiresAt) > now) {
        this.game.showCosmeticDeployed(String(m.presetId), Number(m.x), Number(m.z), Number(m.expiresAt));
      }
    } else if (!fresh) return;
    else if (m.type === "mineBurst") this.mining.play(m as never, String(m.minerAddress));
    else if (m.type === "wave") this.game.showChatBubble(String(m.fromAddress), "👋");
    else if (m.type === "achievementCelebration") this.game.showAchievementCelebration(String(m.address));
  }

  draw(t: number): void {
    for (const [type, state] of this.states) {
      const m = since(state.m, t - state.at);
      const said = JSON.stringify(m);
      if (this.shown.get(type) !== said) STATES[type]!.show(this.game, m as never);
      this.shown.set(type, said);
    }
    this.states.clear();
    const phase = this.sky && phaseAfter(this.sky.state, t - this.sky.from);
    const look = this.sky?.state.look;
    const near = phase !== null && this.skyShown !== null && Math.abs(phase - this.skyShown) < SKY_STEP;
    if (look === this.lookShown && (near || phase === this.skyShown)) return;
    this.skyShown = phase;
    this.lookShown = look;
    // The time of day comes from the recording, not from how long this page has been open.
    void this.dayNight.show(phase === null ? undefined : { phase, cycleMs: null, look });
  }
}
