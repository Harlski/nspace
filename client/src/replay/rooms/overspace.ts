import * as THREE from "three";
import type { Game } from "../../game/Game.js";
import { loadIdenticonTexture } from "../../game/identiconTexture.js";
import { boxMesh, disposeTree, SkyBackdrop } from "../../wilds/overspace/kit.js";
import { ISLAND, isOverspaceRoomId, onIsland, PORTAL } from "../../wilds/overspace/layout.js";
import { overspaceLook, type LookScene } from "../../wilds/overspace/looks/index.js";
import { IDLE_POSE, Portal } from "../../wilds/overspace/portal.js";
import { Rider } from "../../wilds/overspace/rider.js";
import type { Scene } from "../scenes.js";
import { Ticker, type Eye, type Line, type RoomPart } from "./part.js";

type Island = { zone: number; look: ReturnType<typeof overspaceLook>; root: THREE.Group; scene: LookScene; sky: SkyBackdrop; portal: Portal; keep: Set<THREE.Texture>; off: () => void };

/**
 * The island in the sky after a knockout, in the look of the zone they fell in, and players
 * leaving it through the portal. What the game tells you there about your knockout is not shown.
 */
export class OverspacePart implements RoomPart {
  private here = false;
  private readonly leaving = new Map<string, { at: number; ms: number }>();
  private readonly riders = new Map<string, Rider>();
  private island: Island | null = null;
  private now = 0;
  private subject = "";
  private readonly ticker = new Ticker();

  constructor(private readonly game: Game) {}

  clear({ world, recorded }: Scene): void {
    this.here = recorded && isOverspaceRoomId(world.roomId);
    this.leaving.clear();
  }

  take(m: Line, at: number): void {
    if (m.type === "wildsAscend") this.leaving.set(String(m.address), { at, ms: Number(m.ms) });
  }

  draw(t: number, eye: Eye): void {
    this.now = t;
    this.subject = eye.subject;
    if (this.island && (!this.here || this.island.zone !== eye.wildsZone)) this.tearDown();
    if (!this.here) return;
    this.island ??= this.build(eye);
    for (const [address, { at, ms }] of this.leaving) {
      const on = t >= at && t < at + ms;
      if (on && !this.riders.has(address)) this.riders.set(address, new Rider(this.game, address, false, at, ms, PORTAL, this.island.look, false, null));
      else if (!on) {
        this.riders.get(address)?.dispose();
        this.riders.delete(address);
      }
    }
    for (const [address, r] of this.riders) {
      if (this.leaving.has(address)) continue;
      r.dispose();
      this.riders.delete(address);
    }
  }

  private build({ subject, wildsZone }: Eye): Island {
    const look = overspaceLook(0, wildsZone);
    const keep = new Set<THREE.Texture>();
    const face = subject
      ? loadIdenticonTexture(subject).then(
          (t): THREE.Texture | null => {
            keep.add(t);
            return t;
          },
          () => null
        )
      : Promise.resolve(null);
    const root = new THREE.Group();
    const ground = boxMesh(
      ISLAND.map(({ x, z }) => {
        const [dx, dz] = [onIsland(x + 1, z) ? 0 : 0.03, onIsland(x, z + 1) ? 0 : 0.03];
        return { at: [x + dx / 2, -0.53, z + dz / 2], size: [1 + dx, 0.546, 1 + dz], color: look.floor(x, z) };
      })
    );
    const scene = look.build({ enemy: null, zoneIndex: wildsZone, face, calm: false });
    const portal = new Portal(look.portal);
    portal.group.position.set(PORTAL.x, 0, PORTAL.z);
    root.add(ground, scene.root, portal.group);
    const sky = new SkyBackdrop(look.sky);
    this.game.scene.add(root, sky.mesh);
    const off = this.game.addFrameHook(() => this.frame(), { afterCamera: true });
    return { zone: wildsZone, look, root, scene, sky, portal, keep, off };
  }

  private frame(): boolean {
    const { island, now } = this;
    if (!island) return false;
    const dt = this.ticker.since(now);
    for (const r of this.riders.values()) r.update(now, dt, island.portal);
    const rider = this.riders.values().next().value;
    island.portal.update(now, dt, rider?.pose ?? IDLE_POSE, false);
    const self = this.game.getAvatarWorldPosition(this.subject);
    island.scene.update({ nowMs: now, dtSec: dt, camera: this.game.overlayView().camera, self: self && { x: self.x, z: self.z }, climb: 0 });
    island.sky.update(now, 0);
    return true;
  }

  private tearDown(): void {
    for (const r of this.riders.values()) r.dispose();
    this.riders.clear();
    const { island } = this;
    if (!island) return;
    island.off();
    island.sky.dispose();
    disposeTree(island.root, island.keep);
    this.island = null;
  }
}
