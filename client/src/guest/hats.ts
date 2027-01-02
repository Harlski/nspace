/**
 * Hats to collect in the first games. They come as presents (`gifts.ts`), the last one is on their head at once, and
 * they still have them tomorrow: this browser keeps them, and nobody else knows.
 *
 * All are drawn for a head of one size: its middle is at 0, its flat top at -87, and it is 100 wide to each side.
 */
import { drawnFace } from "../game/identiconDataUrl.js";
import { identiconDataUrl, redrawIdenticonTexture } from "../game/identiconTexture.js";

type Pen = CanvasRenderingContext2D;
const INK = "#232a47";

function shape(g: Pen, color: string, path: () => void, line = 7): void {
  g.beginPath();
  path();
  g.fillStyle = color;
  g.fill();
  if (!line) return;
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.stroke();
}
const lines = (g: Pen, ...points: ReadonlyArray<readonly [number, number]>) => (): void => {
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
};
const oval = (g: Pen, x: number, y: number, rx: number, ry = rx, turn = 0) => (): void => g.ellipse(x, y, rx, ry, turn, 0, 2 * Math.PI);
const bar = (g: Pen, x: number, y: number, w: number, h: number, r: number) => (): void => g.roundRect(x, y, w, h, r);
/** The upper half of an oval. */
const dome = (g: Pen, x: number, y: number, rx: number, ry: number) => (): void => {
  g.ellipse(x, y, rx, ry, 0, Math.PI, 0);
  g.closePath();
};
function star(g: Pen, x: number, y: number, r: number): void {
  shape(g, "#ffe36e", () => {
    for (let i = 0; i < 10; i++) g.lineTo(x + Math.sin((i * Math.PI) / 5) * r * (i % 2 ? 0.45 : 1), y - Math.cos((i * Math.PI) / 5) * r * (i % 2 ? 0.45 : 1));
    g.closePath();
  }, 0);
}

/** In the order they come in. */
const HATS = {
  propeller(g: Pen): void {
    for (const [x, c] of [[-44, "#ff4d5e"], [0, "#ffc821"], [44, "#38b6ff"]] as const) {
      g.save();
      g.beginPath();
      g.rect(x - 22, -160, 44, 90);
      g.clip();
      shape(g, c, dome(g, 0, -80, 64, 60), 0);
      g.restore();
    }
    shape(g, "rgba(0,0,0,0)", dome(g, 0, -80, 64, 60));
    shape(g, "#38b6ff", bar(g, -74, -90, 148, 16, 8));
    shape(g, "#fff", bar(g, -5, -164, 10, 26, 4), 5);
    shape(g, "#ff4d5e", oval(g, -37, -166, 36, 11, 0.1), 6);
    shape(g, "#5ddb8a", oval(g, 37, -166, 36, 11, 0.1), 6);
    shape(g, "#ffc821", oval(g, 0, -166, 9), 5);
  },
  duck(g: Pen): void {
    shape(g, "#ffd23a", () => {
      g.moveTo(-66, -132);
      g.quadraticCurveTo(-52, -112, -20, -118);
      g.lineTo(40, -124);
      g.quadraticCurveTo(66, -80, 20, -72);
      g.lineTo(-24, -72);
      g.quadraticCurveTo(-64, -78, -66, -132);
    });
    shape(g, "#ff8a2b", oval(g, 62, -146, 20, 10, 0.1), 6);
    shape(g, "#ffd23a", oval(g, 28, -150, 32));
    shape(g, "#fff", oval(g, 36, -157, 9), 0);
    shape(g, INK, oval(g, 39, -157, 5), 0);
    shape(g, "#f2b415", oval(g, -14, -98, 24, 13, -0.2), 5);
  },
  viking(g: Pen): void {
    for (const s of [-1, 1])
      shape(g, "#fff6e0", () => {
        g.moveTo(s * 56, -78);
        g.quadraticCurveTo(s * 100, -84, s * 92, -158);
        g.quadraticCurveTo(s * 66, -124, s * 50, -112);
        g.closePath();
      });
    shape(g, "#a9b6cf", dome(g, 0, -78, 66, 66));
    shape(g, "#e0a63a", bar(g, -11, -146, 22, 68, 6), 6);
    shape(g, "#e0a63a", bar(g, -74, -92, 148, 20, 8));
    for (const x of [-52, -26, 26, 52]) shape(g, "#fff3c4", oval(g, x, -82, 5), 0);
  },
  chef(g: Pen): void {
    shape(g, "#fff", () => {
      g.moveTo(-46, -84);
      g.lineTo(-50, -122);
      g.bezierCurveTo(-100, -134, -74, -186, -34, -168);
      g.bezierCurveTo(-16, -196, 26, -194, 36, -168);
      g.bezierCurveTo(78, -184, 98, -130, 50, -122);
      g.lineTo(46, -84);
      g.closePath();
    });
    g.strokeStyle = "#c3cfe2";
    g.lineWidth = 6;
    g.lineCap = "round";
    for (const [x, y] of [[-20, -128], [4, -134], [26, -128]] as const) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 18);
      g.stroke();
    }
    shape(g, "#eef3fb", bar(g, -52, -102, 104, 26, 7));
  },
  mushroom(g: Pen): void {
    shape(g, "#ffe9cf", bar(g, -44, -92, 88, 22, 9));
    shape(g, "#f2344f", () => {
      g.moveTo(-92, -88);
      g.bezierCurveTo(-90, -196, 90, -196, 92, -88);
      g.quadraticCurveTo(0, -70, -92, -88);
    });
    for (const [x, y, r] of [[-50, -116, 14], [-8, -142, 17], [42, -122, 15], [-2, -98, 10], [72, -98, 8]] as const) shape(g, "#fff", oval(g, x, y, r, r * 0.86), 0);
  },
  party(g: Pen): void {
    const cone = lines(g, [-46, -78], [46, -78], [0, -176]);
    shape(g, "#a374ff", cone, 0);
    g.save();
    g.beginPath();
    cone();
    g.clip();
    for (const [y, c] of [[-92, "#ffc821"], [-124, "#5ddb8a"], [-154, "#ffc821"]] as const) shape(g, c, lines(g, [-60, y + 10], [60, y - 12], [60, y - 26], [-60, y - 4]), 0);
    g.restore();
    shape(g, "rgba(0,0,0,0)", cone);
    shape(g, "#ff5d8f", oval(g, 0, -174, 15));
  },
  cowboy(g: Pen): void {
    shape(g, "#9a5b2c", () => {
      g.moveTo(-46, -86);
      g.bezierCurveTo(-52, -160, -34, -168, 0, -146);
      g.bezierCurveTo(34, -168, 52, -160, 46, -86);
      g.closePath();
    });
    shape(g, "#ffc821", bar(g, -49, -110, 98, 15, 4), 5);
    shape(g, "#b06d38", () => {
      g.moveTo(-104, -112);
      g.quadraticCurveTo(-60, -86, 0, -88);
      g.quadraticCurveTo(60, -86, 104, -112);
      g.quadraticCurveTo(78, -66, 0, -68);
      g.quadraticCurveTo(-78, -66, -104, -112);
    });
  },
  wizard(g: Pen): void {
    shape(g, "#5b3fd6", () => {
      g.moveTo(-54, -84);
      g.quadraticCurveTo(-18, -128, -6, -170);
      g.quadraticCurveTo(24, -190, 52, -160);
      g.quadraticCurveTo(26, -162, 28, -140);
      g.quadraticCurveTo(38, -110, 54, -84);
      g.closePath();
    });
    star(g, -12, -106, 13);
    star(g, 16, -134, 11);
    star(g, 26, -98, 8);
    shape(g, "#4a30b8", oval(g, 0, -82, 90, 14));
  },
  beanie(g: Pen): void {
    shape(g, "#ff5d5d", dome(g, 0, -90, 60, 60));
    for (const [x, c] of [[-34, -0.35], [0, 0], [34, 0.35]] as const) {
      g.save();
      g.translate(x, -120);
      g.rotate(c);
      shape(g, "#fff", bar(g, -5, -20, 10, 40, 5), 0);
      g.restore();
    }
    shape(g, "#fff", bar(g, -68, -102, 136, 28, 13));
    shape(g, "#fff", oval(g, 0, -160, 20));
  },
  top(g: Pen): void {
    shape(g, "#2f3a66", lines(g, [-46, -84], [-52, -172], [52, -172], [46, -84]));
    shape(g, "#ffc821", lines(g, [-47, -92], [-49, -114], [49, -114], [47, -92]), 5);
    shape(g, "#2f3a66", bar(g, -84, -94, 168, 18, 9));
  },
  unicorn(g: Pen): void {
    for (const s of [-1, 1]) {
      shape(g, "#fff", lines(g, [s * 30, -82], [s * 74, -74], [s * 68, -132]));
      shape(g, "#ffa9cf", lines(g, [s * 44, -86], [s * 64, -84], [s * 62, -112]), 0);
    }
    shape(g, "#ffd75e", lines(g, [-22, -80], [22, -80], [4, -184]));
    g.strokeStyle = "#ff7db4";
    g.lineWidth = 7;
    for (const [y, w] of [[-98, 17], [-122, 12], [-146, 8]] as const) {
      g.beginPath();
      g.moveTo(-w, y + 5);
      g.lineTo(w + 1, y - 7);
      g.stroke();
    }
    for (const [x, c] of [[-26, "#7fd4ff"], [0, "#ff9ad0"], [26, "#b99bff"]] as const) shape(g, c, oval(g, x, -82, 17, 13), 5);
  },
  crown(g: Pen): void {
    shape(g, "#ffc821", lines(g, [-60, -76], [-72, -150], [-34, -118], [0, -168], [34, -118], [72, -150], [60, -76]));
    for (const [x, y, c] of [[-72, -152, "#ff5d8f"], [0, -170, "#38b6ff"], [72, -152, "#ff5d8f"]] as const) shape(g, c, oval(g, x, y, 10), 5);
    shape(g, "#ff9f1c", bar(g, -63, -94, 126, 20, 6), 6);
    for (const x of [-36, 0, 36]) shape(g, "#fff", oval(g, x, -84, 5), 0);
  },
};
export type Hat = keyof typeof HATS;
const ALL = Object.keys(HATS) as Hat[];
export const HAT_COUNT = ALL.length;

/* ---------------- which ones they have ---------------- */

const KEY = "nspace_guest_hats_v1";
export function hats(): Hat[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    if (Array.isArray(all)) return ALL.filter((h) => all.includes(h));
  } catch {
    /* No storage, or something else in it. */
  }
  return [];
}
/** The next one, or null once they have all of them. */
export function findHat(): Hat | null {
  const had = hats();
  const hat = ALL[had.length];
  if (!hat) return null;
  try {
    localStorage.setItem(KEY, JSON.stringify([...had, hat]));
  } catch {
    /* Then it is theirs as long as the page is open. */
  }
  on = hat;
  return hat;
}
let on: Hat | null | undefined;
/** What they have on their head. */
export const wears = (): Hat | null => (on === undefined ? (on = hats().at(-1) ?? null) : on);

/* ---------------- on a head ---------------- */

/** `r`: how far it is from the middle of the head to a corner of it. That middle is at 0. */
export function drawHat(g: Pen, hat: Hat, r: number): void {
  g.save();
  g.scale(r / 100, r / 100);
  g.lineJoin = "round";
  HATS[hat](g);
  g.restore();
}
/** A picture that is as wide as the head with a little beside it. The middle of the head is `HEAD` of its height from the top. */
const SIDE = 224;
export const WIDE = 1.1;
export function hatPicture(hat: Hat): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext("2d");
  const r = SIDE / 2 / WIDE;
  g?.translate(SIDE / 2, SIDE * 0.92);
  if (g) drawHat(g, hat, r);
  return canvas;
}

/** So much larger a picture with a hat has to be shown, for the face to be as large as without. */
export const DRESSED = 1.34;
const FACE = 384;
/**
 * An address of its own for somebody with what they have on their head, for the games that only know addresses. Only
 * for a game in this page alone: nobody else can do anything with it. Once more when they have got another hat.
 */
export async function dressed(address: string): Promise<{ own: string; url: string }> {
  const hat = wears();
  const img = new Image(256, 256);
  img.src = await identiconDataUrl(address);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no_2d");
  const r = FACE / 2 / DRESSED;
  g.translate(FACE / 2, FACE - r);
  g.drawImage(img, -r, -r, 2 * r, 2 * r);
  if (hat) drawHat(g, hat, r);
  const [own, url] = [`${address} me`, canvas.toDataURL()];
  drawnFace(own, url, DRESSED);
  await redrawIdenticonTexture(own);
  return { own, url };
}
