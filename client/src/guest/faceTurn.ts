/**
 * Signing in over the game: the face of the guest turns over like a coin while the account is on its way, and when it
 * is there, the coin turns once more and has the other face. Two games draw this, the one that goes and the one that
 * comes. All that is on screen follows from the same clock, so the change from one to the other cannot be seen: it
 * happens while the golden back is in front.
 */
import * as THREE from "three";
import type { Game } from "../game/Game.js";

/** Once around. */
export const TURN_MS = 1000;
/** So long it takes until it turns that fast. */
const PICK_UP_MS = 350;
const LIFT = 0.42;
/** So much bigger is the face while it turns, so that the new one is seen. */
const GROWN = 0.75;
const LAND_MS = 1300;
const HOLD_MS = 420;
const FALL_MS = 300;
/** Once it is down again: one small bounce. */
const hop = (ms: number): number => (ms > 0 && ms < 260 ? 0.16 * Math.sin((ms / 260) * Math.PI) : 0);
const CHIPS = 14;
const GOLD = 0xf4b73f;

export class FaceTurn {
  /** When the new face is in front. */
  shownAt = Infinity;
  constructor(readonly start = performance.now()) {}

  /** How often it has turned. */
  turns(now: number): number {
    const t = Math.max(0, Math.min(now, this.shownAt) - this.start);
    return (t - PICK_UP_MS * (1 - Math.exp(-t / PICK_UP_MS))) / TURN_MS;
  }

  /** The next time the back comes to the front. */
  nextBack(now: number): number {
    const n = Math.ceil(this.turns(now) - 0.25) + 0.25;
    return this.when(n);
  }
  private when(turns: number): number {
    let t = turns * TURN_MS + PICK_UP_MS;
    for (let i = 0; i < 6; i++) t = turns * TURN_MS + PICK_UP_MS * (1 - Math.exp(-t / PICK_UP_MS));
    return this.start + t;
  }

  /** From here on the next front is the new face, and there it stays. */
  handOver(now: number): void {
    if (this.shownAt === Infinity) this.shownAt = this.when(Math.ceil(this.turns(now)));
  }

  /** `wide`: from 1, seen from the front, to -1, from behind. `lift` and `rise` go from 0 to 1, `land` too once the face is there. */
  at(now: number): { wide: number; lift: number; land: number; rise: number } {
    const since = now - this.start;
    const rise = 1 - Math.exp(-Math.max(0, since) / 180);
    const after = now - this.shownAt;
    if (after < 0) return { wide: Math.cos(this.turns(now) * Math.PI * 2), lift: rise, land: 0, rise };
    // It swings a little beyond, comes down, and is itself again.
    const s = after / 1000;
    return {
      wide: Math.cos(0.7 * Math.exp(-5 * s) * Math.sin(9 * s)),
      // It stays up for a moment to be looked at.
      lift: after < HOLD_MS ? 1 : Math.max(0, 1 - ((after - HOLD_MS) / FALL_MS) ** 2) + hop(after - HOLD_MS - FALL_MS),
      land: Math.min(1, after / LAND_MS),
      rise,
    };
  }
}

/** Draws it on the player of one game, until it is over or `dispose`. `arrives`: the game that has the new face. */
export function drawFaceTurn(game: Game, turn: FaceTurn, o: { who: string; arrives: boolean; onShown?: () => void }): { dispose: () => void } {
  const root = new THREE.Group();
  const backMap = goldenBack();
  const back = new THREE.Sprite(new THREE.SpriteMaterial({ map: backMap, transparent: true, depthWrite: false }));
  back.renderOrder = 2;
  const gold = new THREE.MeshBasicMaterial({ color: 0xffd06a });
  const chips = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 6), gold, CHIPS);
  chips.frustumCulled = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1, 6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  root.add(back, chips, ring);
  let gone = false;
  let shown = false;

  const face = (): { body: THREE.Sprite; name: THREE.Sprite | undefined } | null => {
    const body = game.getAvatarIdenticonSprite(o.who);
    return body ? { body, name: body.parent?.userData.nameSprite as THREE.Sprite | undefined } : null;
  };

  const stop = game.addFrameHook((_dt, now) => {
    const me = face();
    if (!me?.body.parent) return true;
    if (root.parent !== me.body.parent) me.body.parent.add(root);
    const p = turn.at(now);
    const d = game.avatarIdenticonDiameter() * (1 + GROWN * Math.min(1, p.lift));
    const front = p.wide >= 0;
    const up = d / 2 + p.lift * LIFT;
    const pop = p.land > 0 ? 1 + 0.22 * Math.exp(-p.land * 7) * Math.cos(p.land * 14) : 1;
    // The game that comes never shows its face before its time.
    const wide = Math.max(0.02, Math.abs(p.wide));
    me.body.visible = front;
    me.body.scale.set(d * wide * pop, d * pop, 1);
    me.body.position.y = up;
    back.visible = !front;
    back.scale.set(d * wide, d, 1);
    back.position.y = up;
    if (me.name) me.name.material.opacity = o.arrives ? Math.min(1, p.land * 3) : 1 - p.rise;

    for (let i = 0; i < CHIPS; i++) {
      const k = ((now - turn.start) / 1500 + i / CHIPS) % 1;
      const a = i * 2.4 + (now - turn.start) / 520;
      const out = 1 - (1 - p.land) ** 3;
      const r = d * (0.62 + 0.1 * Math.sin(i)) + out * 1.4;
      const size = p.rise * Math.min(1, k * 5) * Math.min(1, (1 - k) * 4) * (1 - p.land);
      M.makeRotationY(a).scale(V.setScalar(Math.max(1e-4, size))).setPosition(Math.cos(a) * r, 0.08 + k * (d + LIFT + 0.35), Math.sin(a) * r);
      chips.setMatrixAt(i, M);
    }
    chips.instanceMatrix.needsUpdate = true;
    ring.visible = p.land > 0;
    ring.position.y = 0.04;
    ring.scale.setScalar(game.avatarIdenticonDiameter() * (0.5 + 2.4 * (1 - (1 - p.land) ** 3)));
    ring.material.opacity = 0.9 * (1 - p.land) ** 2;

    if (p.land > 0 && !shown) {
      shown = true;
      o.onShown?.();
    }
    if (p.land >= 1) dispose();
    return true;
  });

  function dispose(): void {
    if (gone) return;
    gone = true;
    stop();
    root.removeFromParent();
    const me = face();
    if (me) {
      const d = game.avatarIdenticonDiameter();
      me.body.visible = true;
      me.body.scale.set(d, d, 1);
      me.body.position.y = d / 2;
      if (me.name) me.name.material.opacity = 1;
    }
    backMap.dispose();
    back.material.dispose();
    chips.geometry.dispose();
    chips.dispose();
    gold.dispose();
    ring.geometry.dispose();
    ring.material.dispose();
  }
  return { dispose };
}
const M = new THREE.Matrix4();
const V = new THREE.Vector3();

/** A golden hexagon as big as the one that faces are on. */
function goldenBack(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    const hex = (r: number): void => {
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(size / 2 + Math.cos((i * Math.PI) / 3) * r, size / 2 + Math.sin((i * Math.PI) / 3) * r);
      g.closePath();
    };
    const paint = g.createLinearGradient(0, size * 0.1, 0, size * 0.9);
    paint.addColorStop(0, "#ffcf5c");
    paint.addColorStop(1, "#ee9d1c");
    g.fillStyle = g.strokeStyle = paint;
    g.lineJoin = "round";
    g.lineWidth = size * 0.08;
    hex(size * 0.45);
    g.fill();
    g.stroke();
    g.strokeStyle = "rgba(255, 244, 214, 0.85)";
    g.lineWidth = size * 0.035;
    hex(size * 0.27);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
