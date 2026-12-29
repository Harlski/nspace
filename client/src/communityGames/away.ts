/**
 * People of this room who are in an open place. The room still sees them: they jump where they stood, as
 * high as they really do up there, each time they really do it.
 */
import * as THREE from "three";
import type { Game } from "../game/Game.js";
import { loadIdenticonTexture } from "../game/identiconTexture.js";
import type { AwayGuest, AwayHop } from "./types.js";

/** How high the best jumps look from a room, in tiles. */
const HIGHEST = 4.2;
const LOWEST = 0.35;
/** A little cloth lies where they stood. */
const MAT = 0.92;
const SIZE = 0.85;

type Jumper = { who: AwayGuest; root: THREE.Group; body: THREE.Sprite; mat: THREE.Mesh; start: number; ms: number; height: number; turns: number; squash: number };

export const hopHeight = (height: number): number => LOWEST + (HIGHEST - LOWEST) * Math.sqrt(Math.min(1, Math.max(0, height)));

export class AwayPeople {
  private readonly people = new Map<string, Jumper>();
  private readonly scene: THREE.Scene;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private stop: (() => void) | null = null;

  constructor(private readonly game: Game) {
    this.scene = game.overlayView().scene as THREE.Scene;
  }

  sync(list: readonly AwayGuest[]): void {
    for (const [address, j] of this.people) if (!list.some((p) => p.address === address && p.x === j.who.x && p.z === j.who.z)) this.drop(address, j);
    for (const who of list) if (!this.people.has(who.address)) this.add(who);
    if (this.people.size > 0) this.stop ??= this.game.addFrameHook((dt, now) => this.update(dt, now));
    else {
      this.stop?.();
      this.stop = null;
    }
    this.game.requestRenderFor(400);
  }

  private add(who: AwayGuest): void {
    const root = new THREE.Group();
    root.position.set(who.x, who.y ?? 0, who.z);
    const material = new THREE.SpriteMaterial({ color: 0x8899aa, transparent: true, opacity: 0.86, depthWrite: false });
    const body = new THREE.Sprite(material);
    const size = this.game.avatarIdenticonDiameter() * SIZE;
    body.scale.set(size, size, 1);
    body.renderOrder = 2;
    void loadIdenticonTexture(who.address, material).then(
      (texture) => {
        material.map = texture;
        material.color.setHex(0xffffff);
        material.needsUpdate = true;
        this.game.requestRenderFor(100);
      },
      () => {}
    );
    const mat = new THREE.Mesh(new THREE.CircleGeometry(MAT / 2, 6), new THREE.MeshBasicMaterial({ color: 0xf5b70a, transparent: true, opacity: 0.85, depthWrite: false }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.y = 0.03;
    root.add(mat, body);
    this.scene.add(root);
    this.people.set(who.address, { who, root, body, mat, start: 0, ms: 0, height: 0, turns: 0, squash: 0 });
  }

  private drop(address: string, j: Jumper): void {
    this.people.delete(address);
    this.scene.remove(j.root);
    j.body.material.dispose();
    j.mat.geometry.dispose();
    (j.mat.material as THREE.Material).dispose();
  }

  /** They have just been thrown up. */
  hop(h: AwayHop): void {
    const j = this.people.get(h.address);
    if (!j) return;
    Object.assign(j, { start: performance.now(), ms: h.ms, height: hopHeight(h.height), turns: h.turns, squash: 1 });
    this.game.requestRenderFor(h.ms + 300);
  }

  private update(dt: number, now: number): boolean {
    for (const j of this.people.values()) {
      const k = j.ms > 0 ? (now - j.start) / j.ms : 1;
      const up = k < 1 ? 4 * k * (1 - k) : 0;
      const size = this.game.avatarIdenticonDiameter() * SIZE;
      j.squash = Math.max(0, j.squash - dt * 5);
      const q = this.calm ? 0 : j.squash * 0.25;
      j.body.position.y = size * (0.5 - q / 2) + up * (this.calm ? Math.min(j.height, 0.8) : j.height);
      j.body.scale.set(size * (1 + q), size * (1 - q), 1);
      // As many turns as they made in the jump before: those of this one are not known yet.
      const turns = Math.min(4, j.turns);
      j.body.material.rotation = this.calm || k >= 1 ? 0 : -Math.min(1, k / 0.85) * turns * Math.PI * 2;
      j.mat.scale.setScalar(1 + j.squash * 0.18);
    }
    return this.people.size > 0;
  }

  /** The one with the card. It stays with them, whoever else comes and goes. */
  first(): AwayGuest | null {
    for (const j of this.people.values()) return j.who;
    return null;
  }

  /** Below them, clear of the jumps. Null when they are out of view. */
  cardAnchor(address: string): { x: number; y: number } | null {
    const j = this.people.get(address);
    return j ? this.game.worldCardAnchor(j.who.x, j.who.y ?? 0, j.who.z) : null;
  }

  dispose(): void {
    this.sync([]);
  }
}
