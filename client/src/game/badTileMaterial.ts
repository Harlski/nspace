import * as THREE from "three";

const SIZE = 128;

/**
 * Tint for a tile where something can't go, with a white cross: red against green alone looks the same
 * to a red-green blind builder. The arms run along the tile's edges, which the tilted camera shows as an X.
 */
export function createBadTileMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(SIZE / 2, SIZE * 0.24);
    ctx.lineTo(SIZE / 2, SIZE * 0.76);
    ctx.moveTo(SIZE * 0.24, SIZE / 2);
    ctx.lineTo(SIZE * 0.76, SIZE / 2);
    // The dark edge is for light floors.
    for (const [ink, width, alpha] of [["#000000", 24, 0.4], ["#ffffff", 12, 0.75]] as const) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  mat.addEventListener("dispose", () => map.dispose());
  return mat;
}
