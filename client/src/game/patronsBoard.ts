/** The face of the Patrons board: every Patron's identicon and username, rolling up like film credits. */
import * as THREE from "three";
import { t } from "@nspace/i18n";
import { currentPatrons, type Patron } from "../membership/patronList.js";
import { identiconDataUrl } from "./identiconTexture.js";
import { paintMemberBadge } from "./memberBadge.js";
import { FIRE, FIRE_HEIGHT, FIRE_WIDTH, VoxelFire } from "./voxelFire.js";

/** Names are on a square of 240 units, inside the burning frame. */
const SIZE = 240;
const CUBE = SIZE / (FIRE.frame - 2);
const SCALE = 2;
/** The whole picture, with the flames. */
const WIDTH = FIRE_WIDTH * CUBE * SCALE;
const HEIGHT = FIRE_HEIGHT * CUBE * SCALE;
const FRAME_MS = 40;
const HEAD = 40;
const ROW = 54;
const ICON = 42;
const ICON_X = 42;
const NAME_X = 72;
const NAME_PX = 24;
const FADE = 34;
const UNITS_PER_SECOND = 24;
/** With fewer there is nothing to roll: they all fit. */
const ROLLS_FROM = 4;

const FONT = `"Mulish", "Muli", sans-serif`;

const icons = new Map<string, HTMLCanvasElement | null>();

/** Null while it is being drawn. */
function icon(wallet: string): HTMLCanvasElement | null {
  const known = icons.get(wallet);
  if (known !== undefined) return known;
  icons.set(wallet, null);
  void identiconDataUrl(wallet).then((url) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      c.getContext("2d")?.drawImage(img, 0, 0, 128, 128);
      icons.set(wallet, c);
    };
    img.src = url;
  });
  return null;
}

/** Where each row is, its middle counted from the top of the board. */
export function patronRows(count: number, seconds: number): { index: number; y: number }[] {
  const room = SIZE - HEAD;
  if (count < ROLLS_FROM) {
    const first = HEAD + (room - count * ROW) / 2 + ROW / 2;
    return Array.from({ length: count }, (_, index) => ({ index, y: first + index * ROW }));
  }
  const loop = count * ROW;
  const offset = (seconds * UNITS_PER_SECOND) % loop;
  const rows: { index: number; y: number }[] = [];
  for (let n = Math.floor((offset - ROW) / ROW); n * ROW - offset < room + ROW; n++) {
    rows.push({ index: ((n % count) + count) % count, y: HEAD + n * ROW - offset + ROW / 2 });
  }
  return rows;
}

/** Names come in from the bottom and go out under the heading softly. */
const visibility = (y: number): number =>
  Math.max(0, Math.min(1, (y - HEAD) / FADE, (SIZE - y) / FADE));

function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, px: number, width: number): void {
  ctx.font = `${weight} ${px}px ${FONT}`;
  const wide = ctx.measureText(text).width;
  if (wide > width) ctx.font = `${weight} ${(px * width) / wide}px ${FONT}`;
}

function paint(
  ctx: CanvasRenderingContext2D,
  patrons: readonly Patron[] | null,
  seconds: number,
  fire: HTMLCanvasElement
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.setTransform(SCALE, 0, 0, SCALE, (FIRE.side + 1) * CUBE * SCALE, (FIRE.top + 1) * CUBE * SCALE);
  ctx.fillStyle = "#0b0d1c";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.textBaseline = "middle";

  if (patrons && !patrons.length) {
    paintMemberBadge(ctx, "patron", SIZE / 2, 112, 34);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    const text = t("patrons.beFirst");
    fitText(ctx, text, 700, 20, SIZE - 32);
    ctx.fillText(text, SIZE / 2, 176);
  }
  ctx.textAlign = "left";
  for (const { index, y } of patrons ? patronRows(patrons.length, seconds) : []) {
    const patron = patrons![index]!;
    ctx.globalAlpha = patrons!.length < ROLLS_FROM ? 1 : visibility(y);
    if (!ctx.globalAlpha) continue;
    const face = icon(patron.wallet);
    if (face) ctx.drawImage(face, ICON_X - ICON / 2, y - ICON / 2, ICON, ICON);
    ctx.fillStyle = "#fff";
    fitText(ctx, patron.name, 700, NAME_PX, SIZE - NAME_X - 14);
    ctx.fillText(patron.name, NAME_X, y + 1);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#0b0d1c";
  ctx.fillRect(0, 0, SIZE, HEAD - 8);
  ctx.fillStyle = "#f6c445";
  ctx.textAlign = "center";
  const heading = t("patrons.title").toLocaleUpperCase();
  fitText(ctx, heading, 800, 17, SIZE - 32);
  ctx.fillText(heading, SIZE / 2, 23);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fire, 0, 0, WIDTH, HEIGHT);
}

/** One picture for every board in the room, since they all show the same at the same moment. */
export class PatronsBoardFace {
  private readonly ctx: CanvasRenderingContext2D | null;
  readonly texture: THREE.CanvasTexture;
  private readonly fire = new VoxelFire();
  private drawnAt = -Infinity;
  private readonly still = window.matchMedia?.("(prefers-reduced-motion: reduce)");

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.ctx = canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.userData["shared"] = true;
    this.draw(0);
  }

  /** True when there is a new picture to show. */
  draw(now: number): boolean {
    if (now - this.drawnAt < FRAME_MS || !this.ctx) return false;
    this.drawnAt = now;
    // By the clock, so everyone in the room sees the same names. Without motion: a row every 3 seconds.
    const seconds = Date.now() / 1000;
    const still = this.still?.matches;
    const roll = still ? (Math.floor(seconds / 3) * ROW) / UNITS_PER_SECOND : seconds;
    paint(this.ctx, currentPatrons(), roll, this.fire.at(still ? 0 : seconds));
    this.texture.needsUpdate = true;
    return true;
  }
}
