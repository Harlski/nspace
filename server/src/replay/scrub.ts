/** Taking people out of recordings: for good after 90 days, and out of a Moment by name only. */
import { nameFinder, replaceName, WALLET } from "../nameFinder.js";
import { lineHead } from "./recordingIO.js";

type Obj = Record<string, unknown>;

/** Messages that say how the room looked, and nothing about who was in it. */
const WORLD: ReadonlySet<string> = new Set([
  "obstacles",
  "obstaclesDelta",
  "extraFloor",
  "extraFloorDelta",
  "baseFloorColorDelta",
  "removedBaseFloorDelta",
  "signboards",
  "billboards",
  "voxelTextDelta",
  "attentionMarkers",
  "roomBackgroundHue",
  "holidayState",
  "dayNightState",
  "keyframe",
  "gap",
  "end",
]);

/** What else the viewer plays. Anything we do not know may name somebody, so it is left out of an old Moment. */
const PLAYED: ReadonlySet<string> = new Set([
  "state",
  "stateDelta",
  "playerJoined",
  "playerLeft",
  "moveOrder",
  "moveAbort",
  "chat",
  "ballState",
  "goalieState",
  "goalScored",
  "matchState",
  "matchGoal",
  "matchEnded",
  "matchPortalSpawn",
  "matchPortalRemove",
  "worldcupLeaderboard",
  "mineBurst",
  "wave",
  "mosquitoTag",
  "cosmeticDeployed",
  "achievementCelebration",
  "canvasClaims",
  "canvasClaim",
  "canvasCountdown",
  "canvasTimer",
  "cosmeticGallery",
  "saleDisplays",
  "addonRoom",
  "addonShow",
  "addonHall",
  "addonHallNews",
  "landZones",
  "landZone",
  "goldRoom",
  "hallRun",
  "hallNews",
  "hallCheer",
  "hallAct",
  "wildsZone",
  "wildsNodes",
  "wildsEnemies",
  "wildsBags",
  "wildsGates",
  "wildsSelf",
  "wildsTelegraph",
  "wildsTelegraphEnd",
  "wildsHit",
  "wildsHeal",
  "wildsSwing",
  "wildsFx",
  "wildsGain",
  "wildsDeath",
  "wildsAscend",
]);

/** Fields with somebody's name. */
const NAME = /(^|by|scorer|player|owner|author|from|to|partner|host|guest|user|holder|winner)(display)?name$/i;
/** The names of things. */
const THING = /^(name|roomName|targetRoomDisplayName|rewardDisplayName)$/;
/** Fields that say who did something. */
const WHO = /(address|wallet|username|owner|author|holder)$|^(by|from)$|By$/i;

/** The mannequins of The Shaper have made-up wallets and are nobody. */
const isGallery = (v: object): boolean => (v as Obj).type === "cosmeticGallery";

/** Fields people write in, or that quote a name. */
const WORDS = /^(text|message|note|title)$/;

const isName = (key: string): boolean => NAME.test(key) && !THING.test(key);

function hasWallet(s: string): boolean {
  return s.search(WALLET) !== -1;
}

/** A copy without anybody in it. */
function nobody(v: unknown): unknown {
  if (typeof v === "string") return hasWallet(v) ? v.replace(WALLET, "") : v;
  if (Array.isArray(v)) return v.map(nobody);
  if (!v || typeof v !== "object") return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => !WHO.test(k) && !isName(k)).map(([k, x]) => [k, nobody(x)]));
}

/** A line of a recording as world history: how the room changed, without who did it. */
export function worldOnly(line: string, first: boolean): string | null {
  if (first) {
    const { v, roomId, t, layout } = JSON.parse(line) as Obj;
    return JSON.stringify({ v, roomId, t, layout: nobody(layout), players: [], moveOrders: [] });
  }
  const head = lineHead(line);
  if (!head || !WORLD.has(head.type)) return null;
  const [t, m] = JSON.parse(line) as [number, Obj];
  if (head.type === "gap") return line;
  return JSON.stringify([t, head.type === "keyframe" ? { type: "keyframe", layout: nobody(m.layout), players: [], moveOrders: [] } : nobody(m)]);
}

/**
 * Players who did not agree to be shown become "Player 1", "Player 2" … and what they said goes.
 * One of these per Moment, so everybody keeps their number from file to file.
 */
export class Unnamed {
  private readonly ids = new Map<string, { address: string; name: string }>();
  private finders: RegExp[] = [];
  private readonly known = new Set<string>();

  constructor(private readonly mayShow: (address: string) => boolean) {}

  line(line: string): string | null {
    const head = lineHead(line);
    if (head && !WORLD.has(head.type) && !PLAYED.has(head.type)) return null;
    const parsed = JSON.parse(line) as unknown;
    const msg = (Array.isArray(parsed) ? parsed[1] : parsed) as Obj;
    this.meet(msg);
    if (msg.type === "chat") {
      const by = String(msg.fromAddress ?? "");
      if (!this.mayShow(by)) return null;
      msg.text = this.withoutNames(String(msg.text ?? ""));
    }
    return JSON.stringify(this.walk(parsed));
  }

  /** Learns the names in a message before anything in it is changed. */
  private meet(v: unknown): void {
    if (Array.isArray(v)) v.forEach((x) => this.meet(x));
    else if (v && typeof v === "object" && !isGallery(v)) {
      const { address, displayName } = v as Obj;
      if (typeof address === "string" && !this.mayShow(address)) {
        const id = this.idOf(address);
        if (typeof displayName === "string" && displayName !== id.name && !this.known.has(displayName)) {
          this.known.add(displayName);
          const f = nameFinder(displayName);
          if (f) this.finders.push(f);
        }
      }
      Object.values(v).forEach((x) => this.meet(x));
    }
  }

  private idOf(address: string): { address: string; name: string } {
    const key = address.replace(/\s+/g, "").toUpperCase();
    // Walkers the server makes up are nobody.
    if (key.includes("FAKENPC") || key.startsWith("GUEST:PLAYER-")) return { address, name: "" };
    let id = this.ids.get(key);
    if (!id) {
      const n = this.ids.size + 1;
      id = { address: `guest:player-${n}`, name: `Player ${n}` };
      this.ids.set(key, id);
    }
    return id;
  }

  private withoutNames(text: string): string {
    let out = text.replace(WALLET, "");
    for (const f of this.finders) out = replaceName(out, f, "somebody");
    return out;
  }

  /** The number of a player instead of their address, wherever that is all a text says. */
  private who(v: string): string {
    if (!/^guest:/i.test(v) && !(hasWallet(v) && v.replace(WALLET, "").trim() === "")) return v;
    return this.mayShow(v) ? v : this.idOf(v).address;
  }

  private walk(v: unknown): unknown {
    if (typeof v === "string") return this.who(v);
    if (Array.isArray(v)) return v.map((x) => this.walk(x));
    if (!v || typeof v !== "object" || isGallery(v)) return v;
    const out: Obj = {};
    const { address } = v as Obj;
    const hidden = typeof address === "string" && !this.mayShow(address) ? this.idOf(address) : null;
    for (const [key, x] of Object.entries(v)) {
      // Some lists have an entry for each player, under their address.
      const k = this.who(key);
      if (WORDS.test(k) && typeof x === "string") out[k] = this.withoutNames(x);
      else if (!isName(k)) out[k] = this.walk(x);
      // A name beside its player. Any other cannot be told apart from one who did not agree.
      else if (k === "displayName" && typeof address === "string") out[k] = hidden?.name || x;
    }
    return out;
  }
}
