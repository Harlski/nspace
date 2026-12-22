/** Isometric floor sketch for the create-room form: the room's real shape, with you standing at its center. */

/** Same axes as the game camera: +x runs down-right, +z runs down-left. */
const ISO_X = Math.cos(Math.PI / 6);
const ISO_Z = 0.5;
const SLAB_TILES = 0.6;
const RESIZE_MS = 220;

export type RoomPreviewLayout = {
  /** Pixels per tile. */
  scale: number;
  originX: number;
  originY: number;
  /** Grid line spacing in tiles, coarser as the room grows. */
  gridStep: number;
};

/** Fit a w×h tile floor into a view, leaving room for the edge labels and the avatar. */
export function layoutRoomPreview(
  w: number,
  h: number,
  viewW: number,
  viewH: number
): RoomPreviewLayout {
  const pad = 30;
  const spanX = (w + h) * ISO_X;
  const spanY = (w + h) * ISO_Z + SLAB_TILES;
  const scale = Math.max(
    0.1,
    Math.min(
      (viewW - pad * 2) / spanX,
      (viewH - pad * 2) / spanY,
      // Small rooms stay visibly small instead of filling the frame.
      Math.min(viewW, viewH) / 14
    )
  );
  const px = scale * ISO_X;
  return {
    scale,
    originX: viewW / 2 - ((w - h) / 2) * px,
    originY: (viewH - spanY * scale) / 2,
    gridStep: px >= 5 ? 1 : px >= 2.2 ? 5 : 10,
  };
}

export type RoomCreatePreview = {
  setSize(w: number, h: number): void;
  setAvatar(url: string): void;
  dispose(): void;
};

export function mountRoomCreatePreview(canvas: HTMLCanvasElement): RoomCreatePreview {
  const ctx = canvas.getContext("2d");
  let shown = { w: 16, h: 16 };
  let from = shown;
  let target = shown;
  let startMs = 0;
  let raf = 0;
  let avatar: HTMLImageElement | null = null;

  const draw = (): void => {
    const viewW = canvas.clientWidth;
    const viewH = canvas.clientHeight;
    if (!ctx || viewW === 0 || viewH === 0) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const bw = Math.round(viewW * dpr);
    const bh = Math.round(viewH * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    const { w, h } = shown;
    const l = layoutRoomPreview(w, h, viewW, viewH);
    const at = (x: number, z: number): [number, number] => [
      l.originX + (x - z) * ISO_X * l.scale,
      l.originY + (x + z) * ISO_Z * l.scale,
    ];
    const slab = Math.max(4, SLAB_TILES * l.scale);
    const poly = (points: [number, number][], fill: string): void => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const back = at(0, 0);
    const right = at(w, 0);
    const front = at(w, h);
    const left = at(0, h);
    const down = ([x, y]: [number, number]): [number, number] => [x, y + slab];

    poly([left, front, down(front), down(left)], "#1c212c");
    poly([front, right, down(right), down(front)], "#151a23");
    poly([back, right, front, left], "#2d3340");

    ctx.beginPath();
    for (let x = l.gridStep; x < w; x += l.gridStep) {
      ctx.moveTo(...at(x, 0));
      ctx.lineTo(...at(x, h));
    }
    for (let z = l.gridStep; z < h; z += l.gridStep) {
      ctx.moveTo(...at(0, z));
      ctx.lineTo(...at(w, z));
    }
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = "700 12px Muli, Mulish, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
    const label = (a: [number, number], b: [number, number], text: string, side: 1 | -1): void => {
      ctx.textAlign = side === 1 ? "left" : "right";
      ctx.fillText(text, (a[0] + b[0]) / 2 + side * 8, (a[1] + b[1]) / 2 + slab + 10);
    };
    label(front, right, String(target.w), 1);
    label(left, front, String(target.h), -1);

    // You, about one tile wide, never too small to find.
    const [cx, cy] = at(Math.floor(w / 2) + 0.5, Math.floor(h / 2) + 0.5);
    const size = Math.max(14, l.scale * 1.3);
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.5, size * 0.26, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fill();
    if (avatar) {
      ctx.drawImage(avatar, cx - size / 2, cy - size * 0.95, size, size);
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy - size * 0.45, size * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = "#e9b213";
      ctx.fill();
    }
  };

  const step = (now: number): void => {
    raf = 0;
    const t = Math.min(1, Math.max(0, (now - startMs) / RESIZE_MS));
    const e = 1 - (1 - t) ** 3;
    shown =
      t === 1
        ? target
        : { w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e };
    draw();
    if (t < 1) raf = requestAnimationFrame(step);
  };

  const observer = new ResizeObserver(draw);
  observer.observe(canvas);

  return {
    setSize(w, h) {
      if (w === target.w && h === target.h) return;
      target = { w, h };
      cancelAnimationFrame(raf);
      raf = 0;
      if (
        canvas.clientWidth === 0 ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        shown = target;
        draw();
        return;
      }
      from = shown;
      startMs = performance.now();
      raf = requestAnimationFrame(step);
    },
    setAvatar(url) {
      const img = new Image();
      img.onload = () => {
        avatar = img;
        draw();
      };
      img.src = url;
    },
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
    },
  };
}
