/**
 * Short combat animations on a player's identicon sprite (it has no limbs, so the whole
 * picture moves): a lean lunge for a normal swing, a swell-and-release for a Hex Pulse swing
 * from range, a red flash with a shake when hit, and tipping over when knocked out. The sprite is
 * restored to its rest pose when each animation ends.
 */
import * as THREE from "three";

export type AvatarAnim = "lunge" | "pulse" | "hurt" | "fall";

/** How long each animation runs, and when its blow lands (ms after start). `fall` lies still until the room changes. */
export const AVATAR_ANIM_MS: Record<AvatarAnim, number> = { lunge: 320, pulse: 400, hurt: 280, fall: 6000 };
export const LUNGE_IMPACT_MS = 115;
/** Pulse: the identicon swells for this long, then the hexagon leaves it. */
export const PULSE_CHARGE_MS = 230;

type Run = { kind: AvatarAnim; start: number; dir: THREE.Vector3; tilt: number };

export type AvatarFxHost = {
  sprite(address: string): THREE.Sprite | null;
  diameter(): number;
  camera(): THREE.Camera;
};

/** Grey until the identicon texture has loaded (matches Game.makeAvatar), white after. */
function restColor(mat: THREE.SpriteMaterial): void {
  mat.color.setHex(mat.map ? 0xffffff : 0x8899aa);
}

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class AvatarFx {
  /** Hurt plays on top of an attack, so each kind runs in its own slot. */
  private readonly runs = new Map<string, { attack: Run | null; hurt: Run | null }>();
  private readonly tmp = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();

  constructor(private readonly host: AvatarFxHost) {}

  /**
   * Start `kind` on `address`. `toward` is the world point the attack goes at; its on-screen
   * side decides which way the identicon leans.
   */
  play(address: string, kind: AvatarAnim, nowMs: number, from?: THREE.Vector3, toward?: THREE.Vector3): void {
    const dir = new THREE.Vector3();
    let tilt = 0;
    if (from && toward) {
      dir.set(toward.x - from.x, 0, toward.z - from.z);
      if (dir.lengthSq() > 1e-6) dir.normalize();
      const cam = this.host.camera();
      const a = this.tmp.copy(from).project(cam).x;
      const b = new THREE.Vector3().copy(toward).project(cam).x;
      // Lean toward the target's side of the screen (sprite rotation is counter-clockwise).
      tilt = b >= a ? -1 : 1;
    }
    const slot = this.runs.get(address) ?? { attack: null, hurt: null };
    const run: Run = { kind, start: nowMs, dir, tilt };
    if (kind === "hurt") slot.hurt = run;
    else slot.attack = run;
    this.runs.set(address, slot);
  }

  get busy(): boolean {
    return this.runs.size > 0;
  }

  update(nowMs: number): void {
    const d = this.host.diameter();
    for (const [address, slot] of this.runs) {
      const s = this.host.sprite(address);
      if (slot.attack && nowMs - slot.attack.start >= AVATAR_ANIM_MS[slot.attack.kind]) slot.attack = null;
      if (slot.hurt && nowMs - slot.hurt.start >= AVATAR_ANIM_MS.hurt) slot.hurt = null;
      if (!s) {
        if (!slot.attack && !slot.hurt) this.runs.delete(address);
        continue;
      }
      let fwd = 0;
      let rot = 0;
      let sx = 1;
      let sy = 1;
      let side = 0;
      let red = 0;
      let bright = 0;
      let grey = 0;
      const a = slot.attack;
      if (a) {
        const k = (nowMs - a.start) / AVATAR_ANIM_MS[a.kind];
        if (a.kind === "lunge") {
          // Wind back, dash in leaning forward, squash on contact, spring home.
          if (k < 0.15) {
            const t = ease(k / 0.15);
            fwd = -0.08 * t;
            rot = -6 * t;
          } else if (k < 0.38) {
            const t = ease((k - 0.15) / 0.23);
            fwd = lerp(-0.08, 0.42, t);
            rot = lerp(-6, 14, t);
          } else if (k < 0.58) {
            const t = (k - 0.38) / 0.2;
            fwd = lerp(0.42, 0.36, t);
            rot = lerp(14, 6, t);
            const p = Math.sin(t * Math.PI);
            sx = 1 - 0.14 * p;
            sy = 1 + 0.1 * p;
          } else {
            const t = ease((k - 0.58) / 0.42);
            fwd = lerp(0.36, 0, t);
            rot = lerp(6, 0, t);
          }
        } else if (a.kind === "pulse") {
          // Swell and brighten, release (small recoil away from the target), settle.
          const c = PULSE_CHARGE_MS / AVATAR_ANIM_MS.pulse;
          if (k < c) {
            const t = ease(k / c);
            sx = sy = 1 + 0.16 * t;
            bright = t;
          } else if (k < c + 0.18) {
            const t = (k - c) / 0.18;
            sx = sy = lerp(1.16, 0.94, t);
            fwd = -0.1 * Math.sin(t * Math.PI);
            rot = -6 * Math.sin(t * Math.PI);
            bright = 1 - t;
          } else {
            const t = ease((k - c - 0.18) / (1 - c - 0.18));
            sx = sy = lerp(0.94, 1, t);
          }
        }
        rot *= a.tilt;
        if (a.kind === "fall") {
          // Over backwards, one small bounce, and the colour goes.
          const ms = nowMs - a.start;
          const t = Math.min(1, ms / 420);
          rot = 86 * t * t - (ms > 420 && ms < 640 ? 9 * Math.sin(((ms - 420) / 220) * Math.PI) : 0);
          sx = sy = 1 - 0.12 * t;
          grey = ease(Math.min(1, ms / 700));
        }
      }
      const h = slot.hurt;
      if (h) {
        const k = (nowMs - h.start) / AVATAR_ANIM_MS.hurt;
        side = 0.08 * Math.sin(k * Math.PI * 3) * (1 - k);
        red = 1 - k;
      }
      // Offsets are in world units; turn them into the avatar group's local frame.
      const off = this.tmp.set(0, 0, 0);
      if (a && fwd !== 0) off.addScaledVector(a.dir, fwd * d);
      if (side !== 0) off.add(new THREE.Vector3(1, 0, 0).applyQuaternion(this.host.camera().quaternion).setY(0).normalize().multiplyScalar(side * d));
      if (s.parent) off.applyQuaternion(s.parent.getWorldQuaternion(this.q).invert());
      s.position.set(off.x, (d * sy) / 2, off.z);
      s.scale.set(d * sx, d * sy, 1);
      const mat = s.material as THREE.SpriteMaterial;
      mat.rotation = THREE.MathUtils.degToRad(rot);
      if (red > 0) mat.color.setRGB(1, 1 - 0.65 * red, 1 - 0.65 * red);
      else if (bright > 0) mat.color.setRGB(1, 1, 1 - 0.35 * bright);
      else if (grey > 0) mat.color.setScalar(1 - 0.55 * grey);
      else restColor(mat);
      if (!slot.attack && !slot.hurt) this.runs.delete(address);
    }
  }

  /** Put every animated sprite back in its rest pose (leaving the Wilds). */
  clear(): void {
    const d = this.host.diameter();
    for (const address of this.runs.keys()) {
      const s = this.host.sprite(address);
      if (!s) continue;
      s.position.set(0, d / 2, 0);
      s.scale.set(d, d, 1);
      const mat = s.material as THREE.SpriteMaterial;
      mat.rotation = 0;
      restColor(mat);
    }
    this.runs.clear();
  }
}
