import type { Change } from "../api.js";
import { keyOf, type Person } from "../people.js";
import type { Scene } from "../scenes.js";

/** Letters and digits only, without accents: names are often written a little differently. */
export function squeeze(s: string): string {
  return s.normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}

const WALLET = /NQ\d\d[0-9A-Z\s]{4,}/i;
/** A whole address, of a player with or without a wallet. */
const ADDRESS = /^(NQ\d\d[0-9A-Z\s]{32,}|guest:.+)$/;
const HALL = new Set(["hallRun", "hallNews", "hallCheer", "hallAct"]);
/** Told of an admin nobody saw: such a line is left out. */
const GONE = Symbol("gone");

/**
 * Takes everybody who did not agree to be in videos out of a scene, but not their play: they get
 * another picture, no name and no messages. Admins who were invisible to the others are gone.
 */
export class Disguise {
  /** Show those who agreed as they are. */
  showAgreed = true;
  private readonly aliases = new Map<string, string>();
  private readonly nameless = new Set<string>();
  private made = new WeakMap<Scene, Scene>();

  setShowAgreed(on: boolean): void {
    this.showAgreed = on;
    this.made = new WeakMap();
  }

  /** Who this player is in the Clip. */
  alias(address: string): string {
    return this.aliases.get(keyOf(address)) ?? address;
  }

  /** Addresses in the Clip that wear no name. */
  get withoutName(): ReadonlySet<string> {
    return this.nameless;
  }

  scene(scene: Scene): Scene {
    let out = this.made.get(scene);
    if (!out) this.made.set(scene, (out = this.make(scene)));
    return out;
  }

  private make(scene: Scene): Scene {
    const all = [...scene.people.values()];
    const isHidden = (p: Person): boolean => !p.bot && !(this.showAgreed && p.inVideos);
    const names = all.filter(isHidden).map((p) => squeeze(p.name)).filter((n) => n.length >= 2);
    // A line about somebody who did not agree stays out as a whole.
    const mayStay = (line: string): boolean => {
      const text = squeeze(line);
      return !WALLET.test(line) && !names.some((n) => text.includes(n));
    };
    const people = new Map<string, Person>();
    for (const p of all) {
      if (p.hidden) continue;
      if (!isHidden(p)) {
        this.aliases.delete(keyOf(p.address));
        people.set(p.address, p.as(p.address, p.name, mayStay));
        continue;
      }
      const alias = this.stranger(p.address);
      this.nameless.add(alias);
      people.set(alias, p.as(alias, "", () => false));
    }
    const gone = new Set(all.filter((p) => p.hidden).map((p) => keyOf(p.address)));
    // Also those who are not here themselves: whose land it is, whose tile of the maze.
    const known = new Set(all.map((p) => keyOf(p.address)));
    // A game in the Experience Hall is told in differences, so no line of it can be left out.
    let whole = false;
    const other = (v: string): string => {
      if (gone.has(keyOf(v))) {
        if (!whole) throw GONE;
        return this.stranger(v);
      }
      return known.has(keyOf(v)) || !ADDRESS.test(v) ? this.alias(v) : this.stranger(v);
    };
    const change = (v: unknown, key = ""): unknown => {
      if (typeof v === "string") return /name$/i.test(key) ? "" : other(v);
      if (Array.isArray(v)) return v.map((x) => change(x));
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [known.has(keyOf(k)) || ADDRESS.test(k) ? other(k) : k, k === "type" ? x : change(x, k)]));
      return v;
    };
    const shown: Change[] = [];
    for (const [t, m] of scene.shown) {
      // The mannequins and Hexley are nobody.
      if (m.type === "cosmeticGallery") {
        shown.push([t, m]);
        continue;
      }
      whole = HALL.has(m.type);
      try {
        shown.push([t, change(m) as Change[1]]);
      } catch (e) {
        if (e !== GONE) throw e;
      }
    }
    return { ...scene, people, shown };
  }

  private stranger(address: string): string {
    const key = keyOf(address);
    let alias = this.aliases.get(key);
    if (!alias) this.aliases.set(key, (alias = `guest:clip-${this.aliases.size + 1}`));
    return alias;
  }
}
