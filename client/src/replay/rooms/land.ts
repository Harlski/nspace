import type { Group } from "three";
import type { Game } from "../../game/Game.js";
import { dropGlow, goldGlow } from "../../goldRoom/glow.js";
import { LandScene } from "../../land/scene.js";
import type { LandZoneWire } from "../../land/types.js";
import { countdown, type Line, type RoomPart } from "./part.js";

type Gold = { phase: string; parts: Parameters<typeof goldGlow>[0]; msLeft: number };

/** Whose land is whose, and the golden floor while a gold room is going on. */
export class LandPart implements RoomPart {
  private readonly zones = new Map<number, LandZoneWire>();
  private readonly drawn = new Set<number>();
  private changed = true;
  private scene: LandScene | null = null;
  private off: (() => void) | null = null;
  private gold: { now: Gold; at: number } | null = null;
  private glow: { key: string; group: Group } | null = null;

  constructor(private readonly game: Game) {}

  clear(): void {
    this.zones.clear();
    this.gold = null;
    this.changed = true;
  }

  take(m: Line, at: number): void {
    if (m.type === "landZones") {
      this.zones.clear();
      for (const z of m.zones as LandZoneWire[]) this.zones.set(z.id, z);
    } else if (m.type === "landZone") {
      for (const id of (m.replaces ?? []) as number[]) this.zones.delete(id);
      const zone = m.zone as LandZoneWire;
      this.zones.set(zone.id, zone);
    } else if (m.type === "goldRoom") {
      this.gold = m.now ? { now: m.now as Gold, at } : null;
      return;
    } else return;
    this.changed = true;
  }

  draw(): void {
    this.drawGold();
    if (!this.changed) return;
    this.changed = false;
    if (this.zones.size === 0) {
      this.unmount();
      return;
    }
    const scene = this.mount();
    for (const id of this.drawn) if (!this.zones.has(id)) scene.removeZone(id);
    this.drawn.clear();
    for (const z of this.zones.values()) {
      scene.setZone(z, false);
      this.drawn.add(z.id);
    }
  }

  board(t: number): string {
    if (!this.gold) return "";
    const { now, at } = this.gold;
    const left = now.msLeft - (t - at);
    return `Gold room · ${now.phase === "gold" ? (left > 0 ? countdown(left) : "ending") : "starting"}`;
  }

  private drawGold(): void {
    const parts = this.gold?.now.phase === "gold" ? this.gold.now.parts : null;
    const key = parts ? JSON.stringify(parts) : "";
    if (key === (this.glow?.key ?? "")) return;
    if (this.glow) dropGlow(this.glow.group);
    this.glow = parts && { key, group: goldGlow(parts) };
    if (this.glow) this.game.scene.add(this.glow.group);
    this.game.requestRenderFor(200);
  }

  private mount(): LandScene {
    if (this.scene) return this.scene;
    const scene = new LandScene(() => this.game.requestRenderFor(200));
    this.game.scene.add(scene.root);
    const { game } = this;
    this.off = game.addFrameHook((_dt, now) => scene.update(game.overlayView().camera as never, now, game.revealedArea()), { afterCamera: true });
    return (this.scene = scene);
  }

  private unmount(): void {
    if (!this.scene) return;
    this.off?.();
    this.scene.clear();
    this.scene.root.removeFromParent();
    this.scene = null;
    this.drawn.clear();
  }
}
