import * as THREE from "three";
import { forgetIdenticonDataUrl, identiconCacheKey, identiconDataUrl } from "./identiconDataUrl.js";

export { identiconDataUrl };

const texturePending = new Map<string, Promise<THREE.CanvasTexture>>();
/** Oldest first; a face moves to the back when its last material goes. */
const textureResolved = new Map<string, THREE.CanvasTexture>();
/** How many live materials show, or wait for, each face. */
const textureHolders = new Map<string, number>();
/** Faces nobody shows that are kept anyway, so a player who comes back is drawn at once. */
const SPARE_TEXTURES = 32;

/** Keep this face from being freed until `user` is disposed. */
function holdTexture(key: string, user: THREE.Material): void {
  textureHolders.set(key, (textureHolders.get(key) ?? 0) + 1);
  const release = (): void => {
    user.removeEventListener("dispose", release);
    const left = textureHolders.get(key)! - 1;
    if (left > 0) {
      textureHolders.set(key, left);
      return;
    }
    textureHolders.delete(key);
    const tex = textureResolved.get(key);
    if (!tex) return;
    textureResolved.delete(key);
    textureResolved.set(key, tex);
  };
  user.addEventListener("dispose", release);
}

/**
 * Runs when a new face is added, not when one is released: leaving a room and coming straight
 * back must not redraw everybody in it.
 */
function freeSpareTextures(): void {
  const spare = [...textureResolved.keys()].filter((key) => !textureHolders.has(key));
  for (const key of spare.slice(0, -SPARE_TEXTURES)) {
    textureResolved.get(key)!.dispose();
    textureResolved.delete(key);
    texturePending.delete(key);
    forgetIdenticonDataUrl(key);
  }
}

async function buildIdenticonTexture(key: string): Promise<THREE.CanvasTexture> {
  const dataUrl = await identiconDataUrl(key);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      // 256 (was 128): the wardrobe/profile preview renders the identicon large on high-DPR
      // screens, where 128px upscaled looked soft. SVG source rasterizes crisply at 256, and the
      // extra texture cost is negligible for the small in-world avatar billboards.
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("no_2d"));
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      textureResolved.set(key, tex);
      freeSpareTextures();
      resolve(tex);
    };
    img.onerror = () => reject(new Error("identicon_load"));
    img.src = dataUrl;
  });
}

/**
 * Nimiq wallet identicon as a texture (deterministic from address string).
 * The texture is shared and may be freed once no material holds it: pass the material that will
 * show it as `user`. It holds the texture from this call until the material is disposed.
 */
export function loadIdenticonTexture(
  address: string,
  user?: THREE.Material
): Promise<THREE.CanvasTexture> {
  const key = identiconCacheKey(address);
  if (!key) return Promise.reject(new Error("identicon_empty"));
  if (user) holdTexture(key, user);
  const resolved = textureResolved.get(key);
  if (resolved) return Promise.resolve(resolved);
  let pending = texturePending.get(key);
  if (!pending) {
    pending = buildIdenticonTexture(key).catch((err) => {
      texturePending.delete(key);
      throw err;
    });
    texturePending.set(key, pending);
  }
  return pending;
}

/** Their picture is another one now, and whoever shows it shows that. */
export async function redrawIdenticonTexture(address: string): Promise<void> {
  const tex = textureResolved.get(identiconCacheKey(address));
  if (!tex) return;
  const img = new Image();
  img.src = await identiconDataUrl(address);
  await img.decode();
  const canvas = tex.image as HTMLCanvasElement;
  const g = canvas.getContext("2d");
  g?.clearRect(0, 0, canvas.width, canvas.height);
  g?.drawImage(img, 0, 0, canvas.width, canvas.height);
  tex.needsUpdate = true;
}

/** Synchronous lookup after {@link loadIdenticonTexture} has resolved for this address. */
export function peekIdenticonTexture(
  address: string
): THREE.CanvasTexture | undefined {
  const key = identiconCacheKey(address);
  return key ? textureResolved.get(key) : undefined;
}

/** Shared identicon textures must not be disposed with individual avatar sprites. */
export function isCachedIdenticonTexture(tex: THREE.Texture): boolean {
  for (const cached of textureResolved.values()) {
    if (cached === tex) return true;
  }
  return false;
}

/** Start generating SVG + raster textures so UI can reuse them without a visible placeholder flash. */
export function warmIdenticonCache(address: string): void {
  const key = identiconCacheKey(address);
  if (!key) return;
  void identiconDataUrl(key);
  void loadIdenticonTexture(key);
}
