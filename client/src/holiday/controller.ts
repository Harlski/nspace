import type { GameOverlayView } from "../game/Game.js";
import { tileChunkKey } from "../game/interestChunks.js";
import { HolidayLayer } from "./layer.js";
import { type PlacedBlock, planHolidayDressing } from "./plan.js";
import type { HolidayState } from "./theme.js";

/** Shortest time between two rounds of placing decorations. */
const REPLAN_MS = 400;
/** Snow and twinkling are slow: about 30 frames a second is enough for them. */
const FRAME_MS = 30;

/** Keeps the decorations in step with the room. Reads the game, never changes it. */
export class HolidayController {
  private layer = new HolidayLayer();
  /** Decorations of the room we just left, until the ring has taken them. */
  private leaving: HolidayLayer | null = null;
  private warpSeq = 0;
  private roomId = "";
  private planSig = "";
  private nextPlanMs = 0;
  private nextFrameMs = 0;

  constructor(private readonly view: () => GameOverlayView) {
    this.view().scene.add(this.layer.group);
  }

  /** Still taking down the last room. */
  isLeaving(): boolean {
    return this.leaving !== null;
  }

  /** A new room: its own decorations; the old ones go with the old blocks. */
  private syncRoom(v: GameOverlayView): void {
    if (this.leaving && !v.warp) this.dropLeaving();
    const changed = v.warp !== null && v.warp.seq !== this.warpSeq;
    if (v.roomId === this.roomId && !changed) return;
    if (v.warp && this.roomId !== "") {
      this.dropLeaving();
      this.leaving = this.layer;
      this.layer = new HolidayLayer();
      this.layer.setState(this.leaving.active);
      v.scene.add(this.layer.group);
    } else {
      this.layer.clearPlaced();
      this.layer.restart();
    }
    this.warpSeq = v.warp?.seq ?? this.warpSeq;
    this.roomId = v.roomId;
    this.planSig = "";
    this.nextPlanMs = 0;
  }

  private dropLeaving(): void {
    this.leaving?.group.removeFromParent();
    this.leaving?.dispose();
    this.leaving = null;
  }

  setState(state: HolidayState | null): void {
    this.syncRoom(this.view());
    if (this.layer.setState(state)) this.planSig = "";
    this.view().requestFrame();
  }

  /** Once per game frame. */
  update(dtSec: number, nowMs: number): void {
    const v = this.view();
    this.syncRoom(v);
    const ready = v.settled || (v.warp !== null && v.built);
    if (this.layer.active && ready && v.blocksSig !== this.planSig && nowMs >= this.nextPlanMs) {
      if (v.warp && this.planSig === "") this.layer.skipGrow();
      this.planSig = v.blocksSig;
      // Blocks can change every few frames while someone builds or mines.
      this.nextPlanMs = nowMs + REPLAN_MS;
      this.replan(v);
      v.requestFrame();
    }
    const frame = {
      dtSec,
      camera: v.camera,
      center: v.lookAt,
      bufferHeight: v.bufferHeight,
      reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true,
    };
    const leaving = this.leaving?.update({
      ...frame,
      hidden: false,
      ring: v.warp && { warp: v.warp, leaving: true },
    });
    const arriving = this.layer.update({
      ...frame,
      // Until the first plan of a room, i.e. while it loads.
      hidden: this.planSig === "",
      ring: v.warp && { warp: v.warp, leaving: false },
    });
    const moving = leaving || arriving;
    if (moving && nowMs >= this.nextFrameMs) {
      this.nextFrameMs = nowMs + FRAME_MS;
      v.requestFrame();
    }
  }

  dispose(): void {
    this.dropLeaving();
    this.layer.group.removeFromParent();
    this.layer.dispose();
  }

  /** Decorates chunks that have meshes, chosen with a look at the chunks around them. */
  private replan(v: GameOverlayView): void {
    const around = new Set<string>();
    for (const ck of v.residentChunks) {
      const [cx, cz] = ck.split(",").map(Number) as [number, number];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) around.add(`${cx + dx},${cz + dz}`);
      }
    }
    const blocks: PlacedBlock[] = [];
    for (const ck of around) {
      for (const k of v.blockKeysInChunk(ck)) {
        const [x, z, y] = k.split(",").map(Number) as [number, number, number];
        blocks.push({ x, z, y: y || 0, meta: v.block(k)! });
      }
    }
    const shown = (x: number, z: number): boolean =>
      v.residentChunks.has(tileChunkKey(Math.round(x), Math.round(z)));
    const plan = planHolidayDressing(blocks);
    this.layer.setPlan({
      trees: plan.trees.filter((t) => shown(t.x, t.z)),
      edges: plan.edges.filter((e) => shown(e.x0, e.z0)),
    });
  }
}
