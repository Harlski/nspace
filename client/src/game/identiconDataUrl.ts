// Use the ESM bundle entry so `IdenticonsAssets` is available; the package
// `browser` field points at identicons.min.js which has no named export.
import Identicons, { IdenticonsAssets } from "@nimiq/identicons/dist/identicons.bundle.min.js";
import { toNimiqUserFriendlyForIdenticon } from "../nimiqIdenticonAddress.js";

/**
 * @nimiq/identicons loads sprite parts from `IdenticonsAssets` only if that
 * name exists as a **global**. The ESM bundle exports the string but does not
 * set `globalThis`, so Vite/Rollup builds fall back to fetching
 * `/node_modules/@nimiq/identicons/dist/identicons.min.svg` (404) and only the
 * base hex/circle renders.
 */
type IdenticonsGlobal = typeof globalThis & { IdenticonsAssets?: string };
const identiconsGlobal = globalThis as IdenticonsGlobal;
if (identiconsGlobal.IdenticonsAssets === undefined) {
  identiconsGlobal.IdenticonsAssets = IdenticonsAssets;
}

export function identiconCacheKey(address: string): string {
  return toNimiqUserFriendlyForIdenticon(address);
}

const dataUrlPending = new Map<string, Promise<string>>();
const dataUrlResolved = new Map<string, string>();

/** Faces that are drawn by hand, for somebody who is no person and has no address. */
const drawn = new Map<string, { url: string; large: number }>();
/** `large`: so much larger it is shown in a world, because there is more in the picture than a face. */
export function drawnFace(address: string, url: string, large = 1): void {
  drawn.set(identiconCacheKey(address), { url, large });
}
export const largeOf = (address: string): number => drawn.get(identiconCacheKey(address))?.large ?? 1;

/**
 * SVG data URL for `<img src>` (e.g. lobby).
 * `@nimiq/identicons` composes the face from embedded sprite paths into one SVG document;
 * `toDataUrl()` returns `data:image/svg+xml;base64,...` - plate / background shapes are normal SVG fills, not separate HTML.
 */
export function identiconDataUrl(address: string): Promise<string> {
  const key = identiconCacheKey(address);
  if (!key) return Promise.resolve("");
  const resolved = drawn.get(key)?.url ?? dataUrlResolved.get(key);
  if (resolved) return Promise.resolve(resolved);
  let pending = dataUrlPending.get(key);
  if (!pending) {
    pending = Identicons.toDataUrl(key).then((url) => {
      dataUrlResolved.set(key, url);
      return url;
    });
    dataUrlPending.set(key, pending);
  }
  return pending;
}

/** Drop the kept data URL of a face nobody shows any more. */
export function forgetIdenticonDataUrl(key: string): void {
  dataUrlResolved.delete(key);
  dataUrlPending.delete(key);
}
