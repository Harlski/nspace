import * as THREE from "three";
import type { Game } from "../game/Game.js";

export type Token = { text: string; color?: string; off?: boolean };

const INK = "#0d1524";
const LABEL_PX = 64;

/** A small sign that always faces the player. Redrawn only when it says something else. */
export class Sign {
  readonly sprite: THREE.Sprite;
  private readonly canvas = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private said = "";
  private wide = 1;
  private grown = 1;
  constructor(private readonly height: number, y: number) {
    this.texture = this.newTexture();
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    this.sprite.position.y = y;
    // It grows upwards, away from what it stands on.
    this.sprite.center.set(0.5, 0.25);
    this.sprite.renderOrder = 12;
  }
  private newTexture(): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(this.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  }
  say(tokens: readonly Token[]): void {
    const key = JSON.stringify(tokens);
    if (key === this.said) return;
    this.said = key;
    this.sprite.visible = tokens.length > 0;
    const ctx = this.canvas.getContext("2d");
    if (!ctx || !tokens.length) return;
    const font = `700 ${LABEL_PX * 0.56}px system-ui, sans-serif`;
    ctx.font = font;
    const widths = tokens.map((t) => Math.max(t.color ? LABEL_PX * 0.62 : 0, ctx.measureText(t.text).width + (t.color ? 16 : 0)));
    const gap = 8;
    const width = Math.ceil(widths.reduce((a, b) => a + b, 0) + gap * (tokens.length - 1) + 28);
    // A texture keeps the size it was first sent to the graphics card with.
    if (this.canvas.width !== width) {
      this.canvas.width = width;
      this.canvas.height = LABEL_PX;
      this.texture.dispose();
      this.texture = this.newTexture();
      this.sprite.material.map = this.texture;
      this.sprite.material.needsUpdate = true;
    }
    ctx.clearRect(0, 0, width, LABEL_PX);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(13, 21, 36, .88)";
    ctx.beginPath();
    ctx.roundRect(1, 1, width - 2, LABEL_PX - 2, 20);
    ctx.fill();
    let x = 14;
    tokens.forEach((t, i) => {
      const w = widths[i]!;
      if (t.color) {
        ctx.fillStyle = ctx.strokeStyle = t.color;
        ctx.beginPath();
        ctx.roundRect(x + 2, 11, w - 4, LABEL_PX - 22, 10);
        ctx.lineWidth = 4;
        if (t.off) ctx.stroke();
        else ctx.fill();
      }
      ctx.fillStyle = t.color ? (t.off ? t.color : INK) : "#f4f8ff";
      ctx.fillText(t.text, x + w / 2, LABEL_PX / 2 + 2);
      x += w + gap;
    });
    this.texture.needsUpdate = true;
    this.wide = width / LABEL_PX;
    this.grow(this.grown);
  }
  grow(by: number): void {
    this.grown = by;
    this.sprite.scale.set(this.height * by * this.wide, this.height * by, 1);
  }
  dispose(): void {
    this.texture.dispose();
    this.sprite.material.dispose();
  }
}

/** Pixels per tile, whatever the zoom. */
export function tilePx(game: Game): number {
  const a = game.getWorldScreenPosition(0, 0, 0);
  const b = game.getWorldScreenPosition(1, 0, 1);
  const c = game.getWorldScreenPosition(1, 0, -1);
  return a && b && c ? Math.max(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(a.x - c.x, a.y - c.y)) / Math.SQRT2 : 60;
}
