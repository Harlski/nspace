/**
 * The gateway of the Arcade: it stands over the four tiles that lead to the Hub, with a sign that says so. How it looks
 * is in `swirl.ts`. The server only knows the tiles below it, and the wall at either side.
 */
import * as THREE from "three";
import type { Game } from "../game/Game.js";
import { Sign, tilePx } from "../connected/sign.js";
import { isArcadeRoom } from "./session.js";
import { Swirl } from "./swirl.js";

const SIGN_HEIGHT = 0.95;
const SIGN_PX = 30;
const NEAR_TILES = 2.3;

export class Gateway {
  private readonly root = new THREE.Group();
  private readonly look = new Swirl();
  private readonly sign = new Sign(SIGN_HEIGHT, 0);
  private readonly ray = new THREE.Raycaster();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly stop: () => void;
  private shown = false;
  private grown = 0;
  private near = 0;

  /** `says`: where it leads. The front page has that in its title. `here`: somebody stands in it and presses it. */
  constructor(private readonly game: Game, private readonly o: { says?: () => string; here?: () => void }) {
    this.root.rotation.y = Math.PI / 4;
    this.sign.sprite.position.y = this.look.signAt;
    this.root.add(this.look.root, this.sign.sprite);
    this.stop = game.addFrameHook((dt, now) => this.frame(dt, now));
  }

  private frame(dt: number, now: number): boolean {
    const doors = isArcadeRoom(this.game.getRoomId()) && !this.game.isRoomHeld() && !this.game.isRoomChangePending() ? this.game.getDoorTiles() : [];
    if (!doors.length) {
      if (this.shown) {
        this.shown = false;
        this.root.removeFromParent();
        this.game.setDoors(null);
      }
      return false;
    }
    const view = this.game.overlayView();
    if (!this.shown) {
      this.shown = true;
      const x = doors.reduce((sum, d) => sum + d.x, 0) / doors.length;
      const z = doors.reduce((sum, d) => sum + d.z, 0) / doors.length;
      this.root.position.set(x, 0, z);
      view.scene.add(this.root);
      this.game.setDoors(this);
    }
    if (this.o.says) this.sign.say([{ text: this.o.says() }]);
    this.sign.sprite.visible = !!this.o.says;
    const me = this.game.getSelfPosition();
    const near = me ? Math.max(0, 1 - Math.hypot(me.x - this.root.position.x, me.z - this.root.position.z) / 7) : 0;
    this.near += (near - this.near) * (1 - Math.exp(-dt * 4));
    this.look.frame(this.calm ? 0 : (now / 1000) % 3600, this.calm ? 0 : this.near);
    if (!this.calm) view.requestAmbientFrame();
    const grown = Math.max(1, Math.min(1.6, SIGN_PX / (SIGN_HEIGHT * tilePx(this.game))));
    if (Math.abs(grown - this.grown) > 0.02) this.sign.grow((this.grown = grown));
    return false;
  }

  /** A press on it or on the sign means the nearest tile below it. */
  tileAt(clientX: number, clientY: number): { x: number; z: number } | null {
    if (!this.shown) return null;
    const { camera } = this.game.overlayView();
    const box = this.game.canvasRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    const hit = this.ray.intersectObjects([this.look.press, this.sign.sprite], false)[0];
    if (!hit) return null;
    const far = (d: { x: number; z: number }): number => Math.hypot(d.x - hit.point.x, d.z - hit.point.z);
    const [first] = [...this.game.getDoorTiles()].sort((a, b) => far(a) - far(b));
    return first ? { x: first.x, z: first.z } : null;
  }

  /** Whoever is about to walk in: a banner beside the way is not what they stand at. */
  isNear(): boolean {
    const me = this.shown ? this.game.getSelfPosition() : null;
    return !!me && this.game.getDoorTiles().some((d) => Math.hypot(d.x - me.x, d.z - me.z) <= NEAR_TILES);
  }

  isDoor(x: number, z: number): boolean {
    return this.shown && this.game.getDoorTiles().some((d) => d.x === x && d.z === z);
  }

  here(): void {
    this.o.here?.();
  }

  dispose(): void {
    this.stop();
    if (this.shown) this.game.setDoors(null);
    this.root.removeFromParent();
    this.look.dispose();
    this.sign.dispose();
  }
}
