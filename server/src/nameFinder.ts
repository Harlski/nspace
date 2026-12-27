/** Finding a player's name in what somebody wrote, to take it out. */

/** A wallet in full, or as it is shown in short (`NQ12 AB…YZ`). */
export const WALLET = /\bNQ\d\d(?:[\s.…-]*[0-9A-Z]{2,4}\b)+|\bNQ\d\d[0-9A-Z]{4,}/giu;
/** Characters nobody sees, which would hide a name from us and not from the reader. */
const INVISIBLE = /[\p{Cf}\u034f\u115f\u1160\u17b4\u17b5\u3164\uffa0]/gu;

/** Letters and digits only, without accents: `Sky_Wálker 7` is `skywalker7`. */
export function squeeze(s: string): string {
  return s.normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}

export function clean(s: string): string {
  return s.normalize("NFKC").replace(INVISIBLE, "");
}

/** Without accents, and every letter still in the same place. */
function flat(s: string): string {
  return Array.from(s, (c) => {
    const base = c.normalize("NFD").replace(/\p{M}/gu, "");
    return base.length === c.length ? base : c;
  }).join("");
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `mira` for `mira2001`: people leave the number off. */
export function withoutNumber(name: string): string {
  return name.replace(/\p{N}+$/u, "");
}

/** Finds a name however it is spaced or written: `SkyWalker7`, `sky walker 7`, `Sky_Walker`. */
export function nameFinder(name: string): RegExp | null {
  const text = flat(clean(name)).trim();
  if (!text) return null;
  const letters = text.replace(/[^\p{L}\p{N}]/gu, "");
  // Only signs, such as a heart.
  if (!letters) return new RegExp(escapeRe(text), "giu");
  const spaced = (s: string): string => Array.from(s).join("[^\\p{L}\\p{N}]{0,3}");
  const short = withoutNumber(letters);
  const either = short !== letters && short.length >= 3 ? `${spaced(letters)}|${spaced(short)}` : spaced(letters);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${either})(?![\\p{L}\\p{N}])`, "giu");
}

export function replaceName(text: string, finder: RegExp, by: string): string {
  let out = "";
  let at = 0;
  for (const m of flat(text).matchAll(finder)) {
    out += text.slice(at, m.index) + by;
    at = m.index + m[0].length;
  }
  return out + text.slice(at);
}
