/** Short words that rise in the world, from where something was earned or lost: "+15". */
import * as THREE from "three";
import { easeOut, part, pop } from "./things.js";

const HIGH = 96;
type Words = { map: THREE.CanvasTexture; wide: number };
type Float = { sprite: THREE.Sprite; x: number; z: number; on: Said["on"]; at: number; ms: number; y: number; size: number; wide: number; rises: number };
/** `size`: how high the letters are, in tiles. `on`: it stays over somebody who moves, and `x` and `z` are how far beside. */
export type Said = { x: number; y?: number; z: number; on?: { x: number; z: number }; color?: string; size?: number; ms?: number; rises?: number };

export class Floats {
  private readonly made = new Map<string, Words>();
  private live: Float[] = [];

  constructor(private readonly parent: THREE.Object3D) {}

  say(text: string, { x, y = 0.9, z, on, color = "#ffffff", size = 0.46, ms = 1000, rises = 0.7 }: Said, now: number): void {
    const { map, wide } = this.words(text, color);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    sprite.center.set(0.5, 0);
    sprite.renderOrder = 10;
    this.parent.add(sprite);
    this.live.push({ sprite, x, z, on, at: now, ms, y, size, wide, rises });
  }

  private words(text: string, color: string): Words {
    const key = `${color}:${text}`;
    const had = this.made.get(key);
    if (had) return had;
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d");
    const font = `900 ${HIGH * 0.7}px system-ui, sans-serif`;
    canvas.height = HIGH;
    canvas.width = HIGH;
    if (g) {
      g.font = font;
      canvas.width = Math.ceil(g.measureText(text).width) + 28;
      g.font = font;
      Object.assign(g, { textBaseline: "middle", lineJoin: "round", lineWidth: 14, strokeStyle: "rgba(8, 10, 24, .85)", fillStyle: color });
      g.strokeText(text, 14, HIGH * 0.54);
      g.fillText(text, 14, HIGH * 0.54);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const made = { map, wide: canvas.width / HIGH };
    this.made.set(key, made);
    return made;
  }

  frame(now: number, still: boolean): void {
    this.live = this.live.filter((f) => {
      const p = (now - f.at) / f.ms;
      if (p >= 1 || p < 0) {
        f.sprite.removeFromParent();
        f.sprite.material.dispose();
        return false;
      }
      const size = (f.size / 0.7) * (still ? 1 : 0.6 + 0.4 * pop(part(now, f.at, f.at + 220)));
      f.sprite.scale.set(size * f.wide, size, 1);
      f.sprite.position.set(f.x + (f.on?.x ?? 0), f.y + (still ? 0 : f.rises * easeOut(p)), f.z + (f.on?.z ?? 0));
      f.sprite.material.opacity = 1 - part(p, 0.7, 1);
      return true;
    });
  }

  clear(): void {
    for (const f of this.live.splice(0)) {
      f.sprite.removeFromParent();
      f.sprite.material.dispose();
    }
  }
  dispose(): void {
    this.clear();
    for (const { map } of this.made.values()) map.dispose();
    this.made.clear();
  }
}
