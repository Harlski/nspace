/**
 * Wilds controller: owns client state for the dev gathering room, routes `wilds*` server
 * messages to the scene and HUD, and turns taps on world objects into intents.
 *
 * Input model (touch first): tap a tree / rock / fishing spot / enemy / gate / bag and the
 * server walks you over and keeps working or fighting until you tap the floor. Taps are
 * matched in screen space with a finger-sized tolerance. Long-press (touch) or right-click
 * opens a small action menu for the object. Progress shows as a bar over the objective.
 * In build mode a tap on the outlined area places the armed block (or removes your own).
 */
import * as THREE from "three";
import type { Game } from "../game/Game.js";
import type { GameSound } from "../sound/index.js";
import { AvatarFx, LUNGE_IMPACT_MS, PULSE_CHARGE_MS } from "./avatarFx.js";
import { DamageNumbers, type NumberTone } from "./damageNumbers.js";
import { GatherFx, type GatherState } from "./gatherFx.js";
import { itemIconNode } from "./itemIcons.js";
import { WildsHud } from "./hud.js";
import { fxLab, fxLabPanelEnabled, makeFxLabPanel, makeOverspacePanel } from "./fxLab.js";
import { gateName, localizeDefs, noticeText, onWildsLocaleChange, waystoneName, wt } from "./i18n.js";
import { sendEnterPortal, sendMoveTo } from "../net/ws.js";
import { BUZZ, buzz } from "./overspace/haptics.js";
import { Overspace } from "./overspace/index.js";
import { isOverspaceRoomId } from "./overspace/layout.js";
import { takeSpot } from "./overspace/spot.js";
import { setSystemBar } from "./overspace/systemBar.js";
import { PlayerFx } from "./playerFx.js";
import { WildsScene } from "./scene.js";
import { Veil } from "./veil.js";
import {
  WILDS_ROOM_ID,
  isWildsRoomId,
  sendWilds,
  type BagWire,
  type GateWire,
  type Inventory,
  type HitProc,
  type RankedOutcomeWire,
  type SelfWire,
  type TileRect,
  type WaystoneWire,
  type WildsDefs,
  type WildsServerMsg,
} from "./types.js";

/** Show the zone anyway if the Wilds content never arrives. */
const CONTENT_FALLBACK_MS = 5000;
/** How long the full wind-up bar lingers after the blow (unless the telegraph ends first). */
const WINDUP_BAR_HOLD_MS = 150;
/** From the last blow to black. */
const KNOCKOUT_BLACK_MS = 1300;
/** And from black to seeing where you are. */
const WAKE_UP_MS = 2600;
const SKY_OPENS_MS = 700;

/** `dev-wilds` is zone 1, `dev-wilds-N` zone N. */
function zoneIndexOfRoom(roomId: string): number {
  const m = /^dev-wilds-(\d+)$/.exec(roomId);
  return m ? Number(m[1]) : 1;
}

export type WildsControllerOpts = {
  game: Game;
  getSocket(): WebSocket | null;
  selfAddress(): string;
  sound: Pick<GameSound, "wildsWarning" | "wildsHit" | "wildsLevelUp" | "portalPull" | "portalPop" | "landed">;
};

/** Height of one stacked block level (matches the game's block size). */
const BLOCK_STEP = 0.82;
/** Mirrors the server's no-build tiles (server/src/wilds/layout.ts WILDS_SPAWN / WILDS_HUB_DOOR). */
const SPAWN = { x: -14, z: 0 };
const HUB_DOOR = { x: -16, z: 0 };
/** Screen-space pick tolerance (px) around an object's vertical axis. */
const PICK_TOL_TOUCH = 34;
const PICK_TOL_MOUSE = 10;
/**
 * Extra pick tolerance for enemies you are not already fighting (they move, and the camera
 * follows you). None for your current target: taps beside it are sidesteps, and the fight
 * stays locked on through them, so it never needs re-tapping.
 */
const ENEMY_PICK_BONUS = 0.5;
const LONG_PRESS_MS = 450;
/** How long a player's HP stays over their head after being hit. */
const COMBAT_SHOW_MS = 6000;
const LONG_PRESS_SLOP = 12;
/** Node verb (server id, English) -> menu action key (`wilds.menu.<key>`). */
const VERB_ACTION: Record<string, string> = {
  Chopping: "chop",
  Mining: "mine",
  Fishing: "fish",
  Cooking: "cook",
  Cutting: "cut",
  Digging: "dig",
};
type Target = { kind: "node" | "enemy" | "gate" | "bag" | "waystone" | "campstone"; id: string };

/** Floating damage number per proc: prefix and colour (own hits; others' are dimmer). */
/** Number colour for your own hits, by proc. */
const PROC_TONE: Record<HitProc, NumberTone> = {
  crit: "crit",
  storm: "storm",
  burn: "burn",
  cleave: "cleave",
  echo: "deal",
  thorns: "thorns",
};

/** Hex Pulse flight time from the identicon to the enemy. */
const PULSE_TRAVEL_MS = 150;

export class WildsController {
  private readonly scene = new WildsScene();
  private readonly numbers = new DamageNumbers();
  private readonly pfx = new PlayerFx();
  private labPanel: HTMLElement | null = null;
  /** Hides the way into the Overspace and out of it. The room change waits for it (see main.ts). */
  readonly veil = new Veil();
  readonly overspace: Overspace;
  private overspacePanel: HTMLElement | null = null;
  /** FX lab: pretend HP fraction for testing the bar (null = real). */
  private fakeHp: number | null = null;
  private readonly avatarFx: AvatarFx;
  private readonly gather: GatherFx;
  /** Per attacker: when the blow of their latest swing lands, and where it came from. */
  private readonly swingImpact = new Map<string, { at: number; x: number; z: number; heavy: boolean }>();
  private readonly hud: WildsHud;
  private active = false;
  private content: Promise<void> = Promise.resolve();
  private released = false;
  private contentReady: () => void = () => {};
  /** Defs with names in the player's language (`rawDefs` as the server sent them). */
  private defs: WildsDefs | null = null;
  private rawDefs: WildsDefs | null = null;
  private self: SelfWire | null = null;
  private buildRange = 3;
  private readonly nodeNames = new Map<string, string>();
  private readonly nodeKinds = new Map<string, string>();
  private readonly enemyKinds = new Map<string, string>();
  private readonly gates = new Map<string, GateWire>();
  private lastPointerType = "mouse";
  private swallowTap = false;
  private press: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  private menuOpenedAt = 0;
  /** Own attack timing, from `wildsSwing` (for the swing bar over the enemy). */
  /** Each enemy's current wind-up (from `wildsTelegraph`), for the bar over its head. */
  private readonly windups = new Map<string, { telegraphId: string; at: number; windupMs: number }>();
  /** Client-side clock for the gather cycle, re-based on each `wildsSelf`. */
  private action: { startedAt: number; durationMs: number } | null = null;
  private readonly unlisten: Array<() => void> = [];
  private buildingEnabled = false;
  /** Last known HP of players hit recently (others) and when (for the over-head label). */
  private readonly combatHp = new Map<string, { hp: number; maxHp: number; at: number }>();
  private bags: BagWire[] = [];
  private ownedBlocks = new Set<string>();
  private unhookFrame: (() => void) | null = null;
  /** Ranked result to show in the Overspace, with the summit card, or once the room changes. */
  private pendingRanked: RankedOutcomeWire | null = null;
  private zoneName = "";
  private zoneIndex = 0;
  private safe: TileRect | null = null;
  private waystone: WaystoneWire | null = null;

  constructor(private readonly o: WildsControllerOpts) {
    this.avatarFx = new AvatarFx({
      sprite: (a) => o.game.getAvatarIdenticonSprite(a),
      diameter: () => o.game.avatarIdenticonDiameter(),
      camera: () => o.game.camera,
    });
    const canvasRect = () => o.game.renderer.domElement.getBoundingClientRect();
    this.gather = new GatherFx({
      shakeNode: (id, now) => this.scene.shakeNode(id, now),
      camera: () => o.game.camera,
      canvasRect,
    });
    const frame = () => (document.querySelector(".letterbox") ?? o.game.renderer.domElement).getBoundingClientRect();
    this.overspace = new Overspace({
      game: o.game,
      selfAddress: o.selfAddress,
      sound: o.sound,
      frame,
      close: (color, ms) => this.veil.close(color, ms),
      walkTo: (x, z) => {
        const ws = o.getSocket();
        if (ws) sendMoveTo(ws, x, z, 0);
      },
      leave: () => {
        const ws = o.getSocket();
        if (ws) sendEnterPortal(ws);
      },
    });
    this.hud = new WildsHud({
      onArmRecipe: () => this.syncBuildTiles(),
      onToggleRemove: () => this.syncBuildTiles(),
      onBuildOpen: () => this.syncBuildTiles(),
      onEat: () => sendWilds(o.getSocket(), { type: "wildsEat" }),
      onPickAbility: (id) => sendWilds(o.getSocket(), { type: "wildsPickAbility", id }),
      frameRect: frame,
    });
  }

  isActive(): boolean {
    return this.active;
  }

  /**
   * Call on every `welcome`, before the game takes the new room; enters or leaves Wilds mode.
   * What stood in the zone we leave is handed to the game, so it goes with the old room.
   */
  onRoomWelcome(roomId: string): void {
    const inWilds = isWildsRoomId(roomId);
    if (this.active) this.scene.release((obj, dispose) => this.o.game.leaveToRoomWarp(obj, dispose));
    if (!isOverspaceRoomId(roomId)) {
      this.leaveOverspace();
      this.overspace.forget();
    }
    if (inWilds && !this.active) this.enter();
    else if (!inWilds && this.active) this.exit();
    if (isOverspaceRoomId(roomId)) this.enterOverspace();
    this.contentReady();
    if (inWilds) {
      this.released = false;
      this.hud.beginArrival(zoneIndexOfRoom(roomId));
      // The room's own welcome comes before the Wilds content (wildsWelcome).
      this.content = new Promise((resolve) => {
        this.contentReady = resolve;
        setTimeout(resolve, CONTENT_FALLBACK_MS);
      });
    }
    if (!inWilds && this.pendingRanked) {
      this.hud.showRankedResult(this.pendingRanked);
      this.pendingRanked = null;
    }
  }

  private enterOverspace(): void {
    if (this.overspace.isActive()) return;
    this.overspace.enter(fxLab.over);
    // In the portal there is no walking away.
    this.o.game.setWorldTapInterceptor(() => this.overspace.isLeaving());
    this.unlisten.push(onWildsLocaleChange(() => this.overspace.relabel()));
    if (fxLabPanelEnabled()) {
      this.overspacePanel = makeOverspacePanel((id) => this.overspace.setLook(id));
      document.body.append(this.overspacePanel);
    }
  }

  private leaveOverspace(): void {
    if (!this.overspace.isActive()) return;
    this.overspace.exit(this.veil.isUp());
    this.o.game.setWorldTapInterceptor(null);
    for (const u of this.unlisten.splice(0)) u();
    this.overspacePanel?.remove();
    this.overspacePanel = null;
  }

  /** Back to the login screen. */
  dispose(): void {
    this.leaveOverspace();
    this.overspace.dispose();
    this.veil.remove();
  }

  /** Resolves when the zone's trees, enemies… are in the scene (at once outside the Wilds). */
  whenReady(): Promise<void> {
    return this.active ? this.content : Promise.resolve();
  }

  /** The room may grow in; the title follows once it does (see the frame hook). */
  onRoomShown(): void {
    this.overspace.shown();
    if (this.veil.isUp()) this.veil.open(this.overspace.isActive() ? WAKE_UP_MS : SKY_OPENS_MS);
    if (!this.active) return;
    this.released = true;
    this.o.game.requestRenderFor(3000);
  }

  /** Dev builds only: screen positions of world objects for scripted checks / screenshots. */
  private installDebugHook(): void {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as Record<string, unknown>;
    w.__wildsDebug = {
      self: () => this.self,
      selfPos: () => this.o.game.getSelfPosition(),
      screenOf: (x: number, y: number, z: number) => {
        const v = new THREE.Vector3(x, y, z).project(this.o.game.camera);
        const r = this.o.game.renderer.domElement.getBoundingClientRect();
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
      objects: () => this.scene.listObjects(),
      telegraphs: () => this.scene.debugTelegraphCount(),
      knockOut: (enemy?: string) => this.devKnockOut(enemy),
      buildTiles: () => this.buildTiles(),
      enemyGallery: (x: number, z: number) =>
        this.scene.debugEnemyGallery(x, z, [
          "slime",
          "mushroom",
          "beetle",
          "toad",
          "wisp",
          "bat",
          "golem",
          "imp",
          "brute",
          "wolf",
          "yeti",
          "hawk",
          "titan",
        ]),
    };
  }

  private enter(): void {
    this.active = true;
    this.installDebugHook();
    this.o.game.scene.add(this.scene.root);
    this.o.game.setRoomGuests(() => this.scene.places());
    this.hud.mount();
    this.hud.addLayer(this.numbers.layer);
    this.hud.addLayer(this.pfx.layer);
    // Level-up effects are cut in half around the player (material clipping planes).
    this.o.game.renderer.localClippingEnabled = true;
    if (fxLabPanelEnabled()) {
      this.labPanel ??= makeFxLabPanel({
        previewLevelUp: () => this.previewLevelUp(),
        cycleHp: () => {
          const steps = [null, 0.8, 0.45, 0.15];
          this.fakeHp = steps[(steps.indexOf(this.fakeHp) + 1) % steps.length] ?? null;
          return this.fakeHp === null ? "real" : `${Math.round(this.fakeHp * 100)}%`;
        },
        knockOut: () => this.devKnockOut(),
      });
      this.hud.addLayer(this.labPanel);
    }
    this.hud.addLayer(this.gather.layer);
    this.o.game.scene.add(this.gather.root);
    this.o.game.setWorldTapInterceptor((x, y) => this.onTap(x, y));
    this.o.game.setWorldContextInterceptor((x, y) => this.openMenuAt(x, y));
    this.o.game.setHideSelfNameTag(true);
    this.listenPointers();
    this.unlisten.push(onWildsLocaleChange(() => this.relocalize()));
    this.unhookFrame = this.o.game.addFrameHook((dt, now) => {
      const cam = this.o.game.camera as THREE.OrthographicCamera;
      const h = this.o.game.renderer.domElement.clientHeight;
      if (cam.isOrthographicCamera && h > 0) this.scene.setWorldPerPx((cam.top - cam.bottom) / cam.zoom / h);
      this.scene.update(dt, now, this.o.game.camera);
      if (this.released && !this.o.game.isRoomHeld()) {
        this.released = false;
        this.hud.showArrival();
      }
      this.avatarFx.update(now);
      this.gather.update(now, this.gatherState());
      this.numbers.update(now, this.o.game.camera, () => this.o.game.renderer.domElement.getBoundingClientRect());
      this.pfx.update(now, this.o.game.camera, () => this.o.game.renderer.domElement.getBoundingClientRect());
      this.gather.project();
      this.syncBuildTiles();
      this.syncOverlays(now);
      return true;
    }, { afterCamera: true });
  }

  /** Language switched while in the Wilds: re-translate names and HUD labels. */
  private relocalize(): void {
    if (this.rawDefs) {
      this.defs = localizeDefs(this.rawDefs);
      this.hud.setDefs(this.defs);
    }
    this.hud.relabel();
  }

  /** Pointer type (tap tolerance) and touch long-press -> action menu (iOS has no contextmenu). */
  private listenPointers(): void {
    const canvas = this.o.game.renderer.domElement;
    const cancel = () => {
      if (this.press) clearTimeout(this.press.timer);
      this.press = null;
    };
    const down = (e: PointerEvent) => {
      this.lastPointerType = e.pointerType;
      cancel();
      if (e.pointerType !== "touch" || !e.isPrimary) return;
      const { clientX: x, clientY: y, pointerId: id } = e;
      this.press = {
        id,
        x,
        y,
        timer: setTimeout(() => {
          this.press = null;
          if (this.openMenuAt(x, y)) this.swallowTap = true;
        }, LONG_PRESS_MS),
      };
    };
    const move = (e: PointerEvent) => {
      if (this.press && e.pointerId === this.press.id && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > LONG_PRESS_SLOP) cancel();
    };
    canvas.addEventListener("pointerdown", down, true);
    canvas.addEventListener("pointermove", move, true);
    canvas.addEventListener("pointerup", cancel, true);
    canvas.addEventListener("pointercancel", cancel, true);
    this.unlisten.push(() => {
      cancel();
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", cancel, true);
      canvas.removeEventListener("pointercancel", cancel, true);
    });
  }

  private exit(): void {
    this.active = false;
    this.o.game.setRoomGuests(null);
    this.o.game.setWorldTapInterceptor(null);
    this.o.game.setWorldContextInterceptor(null);
    this.o.game.setHideSelfNameTag(false);
    for (const u of this.unlisten.splice(0)) u();
    this.hud.closeMenu();
    this.windups.clear();
    this.action = null;
    this.combatHp.clear();
    this.unhookFrame?.();
    this.unhookFrame = null;
    this.avatarFx.clear();
    this.gather.clear();
    this.numbers.clear();
    this.pfx.clear();
    this.swingImpact.clear();
    this.scene.clear();
    this.o.game.scene.remove(this.scene.root);
    this.hud.unmount();
    this.self = null;
    this.zoneIndex = 0;
    this.safe = null;
    this.waystone = null;
  }

  // ------------------------------------------------------------------ input

  private onTap(clientX: number, clientY: number): boolean {
    if (!this.active) return false;
    if (this.swallowTap || performance.now() - this.menuOpenedAt < 350) {
      // The finger lifting after a long-press must not also tap.
      this.swallowTap = false;
      return true;
    }
    const ws = this.o.getSocket();
    if (this.hud.isBuilding()) {
      // Only outlined tiles build; any other tap falls through to engage / walk as usual.
      const key = this.o.game.pickPlacedBlockKeyAt(clientX, clientY);
      const tile = key ? parseTileKey(key) : this.o.game.pickFloorTileAt(clientX, clientY);
      const valid = tile && this.buildTiles().some((t) => t.x === tile.x && t.z === tile.z);
      if (tile && valid) {
        const recipe = this.hud.isArmed();
        if (this.hud.isRemoveMode()) {
          sendWilds(ws, { type: "wildsRemove", x: tile.x, z: tile.z });
        } else if (recipe) {
          sendWilds(ws, { type: "wildsPlace", recipe, x: tile.x, z: tile.z });
        } else {
          this.hud.toast(wt(this.hud.canAffordAny() ? "toast.pickBlock" : "toast.notEnough"), "warn");
        }
        return true;
      }
    }
    let hit = this.pickAt(clientX, clientY, this.lastPointerType === "touch" ? PICK_TOL_TOUCH : PICK_TOL_MOUSE);
    // The enemy you are fighting: its body and bars cover the tiles behind it, and re-tapping
    // it does nothing (the fight stays locked on through sidesteps). So a tap on it walks to the
    // floor tile under the finger, unless that is the enemy's own tile.
    const fighting = this.self?.engage?.kind === "enemy" ? this.self.engage.id : null;
    if (hit?.kind === "enemy" && hit.id === fighting) {
      const tile = this.o.game.pickFloorTileAt(clientX, clientY);
      const own = this.scene.enemyTiles(hit.id) ?? [];
      if (!tile || own.some((t) => t.x === tile.x && t.z === tile.z)) return true;
      hit = null;
    }
    if (!hit) {
      // Plain floor tap: the normal walk runs and the server cancels the current job, except
      // mid-fight, where it is a sidestep: the fight stays locked on and resumes where you stop.
      if (this.self?.engage?.kind !== "enemy") this.scene.setTarget(null);
      return false;
    }
    if (hit.kind === "bag") {
      const bag = this.bags.find((b) => b.id === hit.id);
      if (bag && !bag.mine) {
        this.hud.toast(wt("notice.notYourBag"), "warn");
        return true;
      }
    }
    this.engage(hit);
    return true;
  }

  private engage(t: Target): void {
    this.scene.setTarget(t);
    sendWilds(this.o.getSocket(), { type: "wildsEngage", target: { kind: t.kind, id: t.id } });
  }

  /** Exact ray hit first, then the nearest object within `tolPx` on screen. */
  private pickAt(clientX: number, clientY: number, tolPx: number): Target | null {
    const ray = this.o.game.pickRayAt(clientX, clientY);
    const hit = ray ? this.scene.pick(ray) : null;
    if (hit) return hit;
    const rect = this.o.game.renderer.domElement.getBoundingClientRect();
    const e = this.self?.engage;
    const fighting = e?.kind === "enemy" ? e.id : null;
    return this.scene.pickScreen(clientX, clientY, this.o.game.camera, rect, tolPx, (p) =>
      p.kind === "enemy" && p.id !== fighting ? tolPx * ENEMY_PICK_BONUS : 0
    );
  }

  /** Right-click / long-press: action menu for the object under the pointer. */
  private openMenuAt(clientX: number, clientY: number): boolean {
    if (!this.active || this.hud.isBuilding()) return false;
    if (performance.now() - this.menuOpenedAt < 600) return true;
    const t = this.pickAt(clientX, clientY, PICK_TOL_TOUCH);
    if (!t) return false;
    const defs = this.defs;
    const items: Array<{ label: string; run(): void }> = [];
    let title = "";
    const go = (label: string) => items.push({ label, run: () => this.engage(t) });
    if (t.kind === "node") {
      const kind = this.nodeKinds.get(t.id) ?? "";
      const def = defs?.nodes[kind];
      title = def?.name ?? wt("menu.node");
      go(wt(`menu.${VERB_ACTION[def?.verb ?? ""] ?? "use"}`));
    } else if (t.kind === "enemy") {
      const kind = this.enemyKinds.get(t.id) ?? "";
      title = defs?.enemies[kind]?.name ?? wt("menu.enemy");
      go(wt("menu.attack"));
    } else if (t.kind === "gate") {
      const g = this.gates.get(t.id);
      title = g ? gateName(g.id, g.name) : wt("menu.gate");
      if (!g || g.kind === "return" || g.unlocked) go(wt("menu.cross"));
      else go(`${wt("menu.open")} · ${this.costText(g.cost)}`);
    } else if (t.kind === "waystone") {
      const w = this.waystone;
      title = w ? waystoneName(w.id, w.name) : wt("menu.waystone");
      if (w && !w.unlocked && Object.keys(w.cost).length > 0) go(`${wt("menu.attune")} · ${this.costText(w.cost)}`);
      else go(wt("menu.travel"));
    } else if (t.kind === "campstone") {
      title = wt("stone.title");
      go(wt("menu.open"));
    } else {
      title = wt("bag.title");
      go(wt("menu.pickUp"));
    }
    this.menuOpenedAt = performance.now();
    this.hud.showMenu(clientX, clientY, title, items);
    return true;
  }

  private costText(cost: Inventory): string {
    return Object.entries(cost)
      .map(([id, n]) => `${n} ${this.defs?.items[id]?.name ?? id}`)
      .join(", ");
  }

  /** Per-frame world overlays: objective bar, enemy hp label, danger marker. */
  private syncOverlays(nowMs: number): void {
    const s = this.self;
    const e = s?.engage;
    let bar: THREE.Vector3 | null = null;
    let frac = -1;
    let color = 0xfacc15;
    if (e && (e.kind === "node" || e.kind === "enemy" || e.kind === "gate" || e.kind === "waystone" || e.kind === "bag" || e.kind === "campstone")) {
      // Gathering shows the tool swing and gem pips instead of a bar.
      bar = e.kind === "node" ? null : this.scene.topOf(e);
      if (e.kind === "enemy") {
        // The enemy's wind-up: fills on the same clock as the red tiles and is full the moment
        // the blow lands. Hidden between attacks.
        const w = this.windups.get(e.id);
        const k = w ? (nowMs - w.at) / Math.max(1, w.windupMs) : Infinity;
        if (w && k <= 1 + WINDUP_BAR_HOLD_MS / Math.max(1, w.windupMs)) {
          frac = Math.min(1, k);
          color = frac >= 0.8 ? 0xef4444 : 0xf97316;
          if (bar) bar.y += 0.3;
        } else {
          if (w) this.windups.delete(e.id);
          bar = null;
        }
      }
    }
    this.scene.setProgress(bar, frac, color);
    this.scene.setEnemyHpStyle(fxLab.enemyHp);
    this.scene.setEnemyLabel(e?.kind === "enemy" ? e.id : null);
    const p = this.o.game.getSelfPosition();
    const danger = p && this.scene.isDangerAt(Math.round(p.x), Math.round(p.z));
    this.scene.setDanger(danger && p ? new THREE.Vector3(p.x, p.y + 1.75, p.z) : null);
    const s0 = this.safe;
    const rx = p ? Math.round(p.x) : 0;
    const rz = p ? Math.round(p.z) : 0;
    this.hud.setInCamp(!!p && !!s0 && rx >= s0.minX && rx <= s0.maxX && rz >= s0.minZ && rz <= s0.maxZ);
    // Ability waiting: light the camp up (after the zone intro) until it's picked.
    this.scene.setCampCall(!!s?.run.offer && this.hud.introDone());
    this.syncPlayerHp(nowMs);
  }

  /** Level-up glow on the ground plus the "Level up!" text above the head, in the picked looks. */
  private showLevelUp(pos: { x: number; y: number; z: number }, level: number, nowMs: number): void {
    this.scene.levelUp(pos.x, pos.z, nowMs, fxLab.lvFx);
    const lv = level > 0 ? wt("hud.level", { level }) : "";
    this.pfx.levelUp(pos.x, pos.y + 2.1, pos.z, wt("fx.levelUp"), lv, fxLab.lvText);
  }

  /** FX lab: play the picked level-up on yourself (local only). */
  private previewLevelUp(): void {
    const pos = this.o.game.getAvatarWorldPosition(this.o.selfAddress());
    if (!pos) return;
    this.showLevelUp(pos, this.self?.run.level ?? 1, performance.now());
    this.o.game.requestRenderFor(1700);
  }

  /** Knocked out: you tip over, everything goes black, and you wake up in the Overspace. */
  private knockedOut({ lost, x, z, blow }: Extract<WildsServerMsg, { type: "wildsDeath" }>): void {
    this.avatarFx.play(this.o.selfAddress(), "fall", performance.now());
    this.overspace.remember({
      enemy: blow?.kind ?? null,
      zoneIndex: this.zoneIndex,
      zone: this.zoneName,
      level: this.self?.run.level ?? 1,
      lost,
      defs: this.rawDefs,
      ranked: this.pendingRanked,
      spot: takeSpot({ at: { x, z }, blow, colorAt: (tx, tz) => this.o.game.getFloorColorAt(tx, tz), things: this.scene.groundThings() }),
    });
    buzz(BUZZ.knockout);
    setTimeout(() => {
      if (this.veil.isUp()) setSystemBar("#000000");
    }, KNOCKOUT_BLACK_MS * 0.6);
    this.pendingRanked = null;
    this.veil.close("#000", KNOCKOUT_BLACK_MS);
    this.o.game.requestRenderFor(KNOCKOUT_BLACK_MS + 200);
  }

  /** FX lab: a real knockout (development servers only), as if by `enemy` or whatever is nearest. */
  private devKnockOut(enemy?: string): void {
    sendWilds(this.o.getSocket(), { type: "wildsDevKnockout", enemy });
  }

  /**
   * HP over heads in combat: yourself while fighting or recently hit, others while recently
   * hit (their HP is only known from hit / heal events).
   */
  private syncPlayerHp(nowMs: number): void {
    const me = this.o.selfAddress();
    const s = this.self;
    if (s) {
      const recent = this.combatHp.get(me);
      const fighting = s.engage?.kind === "enemy" || (!!recent && nowMs - recent.at < COMBAT_SHOW_MS);
      this.combatHp.set(me, { hp: s.hp, maxHp: s.maxHp, at: recent?.at ?? 0 });
      const bar = fxLab.hpBar;
      const hp = this.fakeHp === null ? s.hp : Math.round(s.maxHp * this.fakeHp);
      // Always-on bar under your feet (not while arriving, or still in the air)...
      const feet = bar !== 0 && !this.hud.isArriving() && !this.overspace.isFalling() ? this.o.game.getAvatarWorldPosition(me) : null;
      this.pfx.setBar(feet ? new THREE.Vector3(feet.x, feet.y, feet.z) : null, hp, s.maxHp, bar);
      // ...or, with the bar off, the old "hp/max" tag where the (hidden) own name tag would be.
      const p = bar === 0 && fighting ? this.o.game.getAvatarWorldPosition(me) : null;
      this.scene.setPlayerHp(me, p ? new THREE.Vector3(p.x, p.y + 1.25, p.z) : null, hp, s.maxHp);
    } else this.pfx.setBar(null, 0, 1, 0);
    for (const [addr, v] of this.combatHp) {
      if (addr === me) continue;
      const p = nowMs - v.at < COMBAT_SHOW_MS ? this.o.game.getAvatarWorldPosition(addr) : null;
      this.scene.setPlayerHp(addr, p ? new THREE.Vector3(p.x, p.y + 1.75, p.z) : null, v.hp, v.maxHp);
      if (!p) this.combatHp.delete(addr);
    }
  }

  /** Cost labels over locked barriers and an un-attuned waystone, red where the bag is short. */
  private syncGateLabels(): void {
    const inv = this.self?.inv ?? {};
    const w = this.waystone;
    if (w) {
      const locked = !w.unlocked && Object.keys(w.cost).length > 0;
      this.scene.setGateCost(
        w.id,
        locked
          ? Object.entries(w.cost).flatMap(([id, n], i) => [
              ...(i > 0 ? [{ text: "  " }] : []),
              {
                text: `${this.defs?.items[id]?.icon ?? id}${n}`,
                color: (inv[id] ?? 0) >= (n ?? 0) ? "#f8fafc" : "#f87171",
              },
            ])
          : null
      );
    }
    for (const g of this.gates.values()) {
      const locked = g.kind === "barrier" && !g.unlocked;
      this.scene.setGateCost(
        g.id,
        locked
          ? Object.entries(g.cost).flatMap(([id, n], i) => [
              ...(i > 0 ? [{ text: "  " }] : []),
              {
                text: `${this.defs?.items[id]?.icon ?? id}${n}`,
                color: (inv[id] ?? 0) >= (n ?? 0) ? "#f8fafc" : "#f87171",
              },
            ])
          : null
      );
    }
  }

  /**
   * Tiles the player can build on right now (place mode) or remove from (remove mode):
   * within build range of where they stand, mirroring the server's placement rules.
   */
  private buildTiles(): Array<{ x: number; z: number; y: number }> {
    const game = this.o.game;
    const p = game.getSelfPosition();
    if (!p) return [];
    const out: Array<{ x: number; z: number; y: number }> = [];
    const r = this.buildRange;
    const cx = Math.round(p.x);
    const cz = Math.round(p.z);
    const remove = this.hud.isRemoveMode();
    const busy = new Set<string>();
    if (!remove) {
      for (const o of this.scene.listObjects()) {
        if (o.kind.startsWith("enemy:") && o.alive) busy.add(`${Math.round(o.x)},${Math.round(o.z)}`);
        if (o.kind === "bag") busy.add(`${Math.round(o.x)},${Math.round(o.z)}`);
      }
    }
    const R = Math.ceil(r);
    for (let x = cx - R; x <= cx + R; x++) {
      for (let z = cz - R; z <= cz + R; z++) {
        if (Math.hypot(p.x - x, p.z - z) > r) continue;
        const open = game.getNextOpenStackLevelAt(x, z);
        if (remove) {
          const top = (open ?? 3) - 1;
          if (top < 0 || !this.ownedBlocks.has(`${x},${z},${top}`)) continue;
          out.push({ x, z, y: (top + 1) * BLOCK_STEP });
          continue;
        }
        if (open === null) continue;
        if (x === cx && z === cz) continue;
        if (!game.isFloorTileWalkable(x, z)) continue;
        if (x === HUB_DOOR.x && z === HUB_DOOR.z) continue;
        if (Math.max(Math.abs(x - SPAWN.x), Math.abs(z - SPAWN.z)) <= 1) continue;
        if (busy.has(`${x},${z}`)) continue;
        out.push({ x, z, y: open * BLOCK_STEP });
      }
    }
    return out;
  }

  private syncBuildTiles(): void {
    const show = this.active && this.buildingEnabled && this.hud.isBuilding();
    this.scene.setBuildTiles(show ? this.buildTiles() : null, this.hud.isRemoveMode() ? "remove" : "place");
  }

  // ------------------------------------------------------------------ messages

  handleMessage(msg: WildsServerMsg): void {
    const now = performance.now();
    const game = this.o.game;
    switch (msg.type) {
      case "wildsWelcome": {
        if (!this.active) this.enter();
        this.scene.clear();
        this.windups.clear();
        this.rawDefs = msg.defs;
        this.defs = localizeDefs(msg.defs);
        this.buildRange = msg.combat.buildRange;
        this.buildingEnabled = msg.building;
        this.hud.setBuildingEnabled(msg.building);
        this.hud.setDefs(this.defs);
        this.nodeNames.clear();
        this.nodeKinds.clear();
        for (const n of msg.nodes) {
          this.nodeNames.set(n.id, this.defs.nodes[n.kind]?.name ?? n.kind);
          this.nodeKinds.set(n.id, n.kind);
          this.scene.upsertNode(n);
        }
        this.enemyKinds.clear();
        for (const e of msg.enemies) {
          this.enemyKinds.set(e.id, e.kind);
          this.scene.upsertEnemy(e, now);
        }
        this.gates.clear();
        for (const g of msg.gates) {
          this.gates.set(g.id, g);
          this.scene.upsertGate(g);
        }
        this.bags = msg.bags;
        this.scene.setBags(msg.bags);
        this.ownedBlocks = new Set(msg.ownedBlocks);
        this.scene.setWalls(msg.zone.walls);
        this.scene.setWaystone(msg.zone.waystone);
        this.scene.setCampStone(msg.zone.campStone);
        this.waystone = msg.zone.waystone;
        this.zoneName = msg.zone.name;
        this.hud.closeStone();
        this.safe = msg.zone.safe;
        this.scene.setSafeCamp(msg.zone.safe);
        this.hud.setZone(msg.zone);
        this.zoneIndex = msg.zone.index;
        this.applySelf(msg.self);
        this.contentReady();
        if (msg.bags.some((b) => b.mine && b.kind === "grave")) {
          this.hud.toast(wt("toast.bagHere"));
        }
        return;
      }
      case "wildsSelf":
        this.applySelf(msg.self);
        return;
      case "wildsXp":
        this.hud.xpGained(msg.amount, (this.self?.run.xpMult ?? 1) < 1);
        return;
      case "wildsNodes":
        for (const n of msg.nodes) this.scene.upsertNode(n);
        return;
      case "wildsEnemies":
        for (const e of msg.enemies) {
          this.enemyKinds.set(e.id, e.kind);
          this.scene.upsertEnemy(e, now);
        }
        return;
      case "wildsBags":
        this.bags = msg.bags;
        this.scene.setBags(msg.bags);
        return;
      case "wildsBlocks":
        this.ownedBlocks = new Set(msg.ownedBlocks);
        return;
      case "wildsGates":
        for (const g of msg.gates) {
          this.gates.set(g.id, g);
          this.scene.upsertGate(g);
        }
        this.syncGateLabels();
        return;
      case "wildsGateShort":
        this.scene.shakeGate(msg.gateId, now);
        return;
      case "wildsHeal": {
        const isSelf = msg.address === this.o.selfAddress();
        const known = this.combatHp.get(msg.address);
        if (known) this.combatHp.set(msg.address, { ...known, hp: msg.hp, maxHp: msg.maxHp });
        const pos = game.getAvatarWorldPosition(msg.address) ?? { x: msg.x, z: msg.z };
        game.showFloatingText(pos.x, pos.z, `+${msg.amount}`, isSelf ? "#4ade80" : "#86efac");
        game.requestRenderFor(400);
        return;
      }
      case "wildsCleared": {
        // You stay at the summit now: show it right away (with the ranked result, if any).
        const ranked = this.pendingRanked?.end === "cleared" ? this.pendingRanked : null;
        if (ranked) this.pendingRanked = null;
        this.hud.showCleared(msg.abilities, msg.first, ranked);
        return;
      }
      case "wildsRanked":
        // Arrives just before the knockout / room change / summit card that it belongs with.
        if (this.active || msg.result.end === "cleared") this.pendingRanked = msg.result;
        else this.hud.showRankedResult(msg.result);
        return;
      case "wildsCampStone": {
        const self = this.self;
        if (!self) return;
        this.hud.showCampStone({
          zoneIndex: this.zoneIndex,
          zoneName: this.zoneName,
          self,
          zones: msg.zones,
          today: msg.today,
          yesterday: msg.yesterday,
          onTravel: (zone) => sendWilds(this.o.getSocket(), { type: "wildsTravel", zone }),
          onRankedStart: () => sendWilds(this.o.getSocket(), { type: "wildsRankedStart" }),
          onBoard: () => sendWilds(this.o.getSocket(), { type: "wildsBoard" }),
        });
        return;
      }
      case "wildsBoard":
        this.hud.showBoard(msg.board);
        return;
      case "wildsTelegraph":
        this.scene.addTelegraph(msg.id, msg.tiles, msg.windupMs, now);
        this.o.sound.wildsWarning(msg.tiles);
        this.windups.set(msg.enemyId, { telegraphId: msg.id, at: now, windupMs: msg.windupMs });
        return;
      case "wildsTelegraphEnd":
        this.scene.endTelegraph(msg.id);
        for (const [enemyId, w] of this.windups) if (w.telegraphId === msg.id) this.windups.delete(enemyId);
        return;
      case "wildsFx": {
        if (msg.fx === "bolt") this.scene.bolt(msg.x, msg.z, now);
        else if (msg.fx === "arc") this.scene.arc(msg.x, msg.z, msg.x2 ?? msg.x, msg.z2 ?? msg.z, now);
        else {
          const pos = (msg.address && game.getAvatarWorldPosition(msg.address)) || { x: msg.x, y: 0, z: msg.z };
          const level = msg.level ?? (msg.address === this.o.selfAddress() ? (this.self?.run.level ?? 0) + 1 : 0);
          this.showLevelUp(pos, level, now);
          if (msg.address === this.o.selfAddress()) this.o.sound.wildsLevelUp();
        }
        game.requestRenderFor(1700);
        return;
      }
      case "wildsSwing":
        this.playSwing(msg.address, msg.enemyId, now);
        return;
      case "wildsHit": {
        if (msg.target === "enemy") {
          // Land the number, HP drop and hit reaction when the attack animation connects.
          const imp = this.swingImpact.get(msg.by);
          let delay = imp ? Math.max(0, imp.at - now) : 0;
          if (msg.proc === "echo") delay += 150;
          const mine = msg.by === this.o.selfAddress();
          const tone: NumberTone = mine ? (msg.proc ? PROC_TONE[msg.proc] : "deal") : "other";
          const land = () => {
            if (!this.active) return;
            if (mine && (!msg.proc || msg.proc === "crit")) this.o.sound.wildsHit();
            const t = performance.now();
            this.scene.setEnemyHp(msg.enemyId, msg.hp, msg.maxHp, t);
            const p = this.scene.enemyWorldPos(msg.enemyId);
            if (!p) return;
            if (msg.proc !== "burn" && msg.proc !== "thorns") {
              const src = imp ?? game.getAvatarWorldPosition(msg.by) ?? { x: p.x - 1, z: p.z };
              this.scene.hitEnemy(msg.enemyId, src.x, src.z, t, msg.proc === "crit" || !!imp?.heavy);
            }
            this.numbers.spawn(p.x, this.scene.enemyTopY(msg.enemyId) + 0.12, p.z, msg.dmg, tone);
            game.requestRenderFor(1200);
          };
          if (delay > 0) {
            this.scene.holdEnemy(msg.enemyId, now + delay + 20);
            setTimeout(land, delay);
          } else land();
        } else {
          const isSelf = msg.address === this.o.selfAddress();
          const pos = game.getAvatarWorldPosition(msg.address) ?? { x: msg.x, y: 0, z: msg.z };
          const top = (pos.y ?? 0) + game.avatarIdenticonDiameter() + 0.15;
          this.numbers.spawn(pos.x, top, pos.z, msg.dmg, isSelf ? "taken" : "takenOther");
          this.avatarFx.play(msg.address, "hurt", now);
          this.combatHp.set(msg.address, { hp: msg.hp, maxHp: msg.maxHp, at: now });
          if (isSelf) {
            this.scene.flashHit(pos.x, pos.z, now);
            this.hud.flashDamage();
            if (this.self) this.applySelf({ ...this.self, hp: msg.hp });
          }
        }
        game.requestRenderFor(400);
        return;
      }
      case "wildsGain": {
        const items = Object.entries(msg.items).filter(([, n]) => (n ?? 0) > 0) as Array<[string, number]>;
        const node = this.self?.engage?.kind === "node" ? this.scene.nodeAnchor(this.self.engage.id) : null;
        const atNode = node && node.x === msg.x && node.z === msg.z ? node : null;
        const y = atNode ? Math.min(atNode.top, 1.6) + 0.45 : 0.9;
        if (items.length === 0) {
          const note = msg.noteKey ? wt(`gain.${msg.noteKey}`, undefined, msg.note) : msg.note;
          if (note) this.numbers.note(msg.x, y, msg.z, note);
          game.requestRenderFor(1200);
          return;
        }
        // A catch: the fish leaps out to you first, and the icon pops over your head.
        const fishing = atNode?.kind === "fishingSpot";
        const delay = fishing ? this.gather.catchFish(now) : 0;
        if (!fishing && atNode) this.gather.completed();
        const me = fishing ? game.getAvatarWorldPosition(this.o.selfAddress()) : null;
        const at = me
          ? { x: me.x, y: me.y + game.avatarIdenticonDiameter() + 0.25, z: me.z }
          : { x: msg.x, y, z: msg.z };
        items.forEach(([id, n], i) => {
          const icon = itemIconNode(id, this.defs);
          const dx = (i - (items.length - 1) / 2) * 46;
          this.numbers.pop(at.x, at.y, at.z, icon, n, delay + i * 120, dx);
        });
        game.requestRenderFor(1600 + delay);
        return;
      }
      case "wildsNotice":
        this.hud.toast(noticeText(msg, this.defs), msg.tone);
        return;
      case "wildsDeath":
        // The room change right behind this waits until the view is black.
        this.knockedOut(msg);
        return;
      case "wildsAscend":
        this.overspace.ascend(msg.address, msg.ms);
        return;
      case "wildsPing":
        sendWilds(this.o.getSocket(), { type: "wildsPong", t: msg.t });
        this.hud.setRtt(msg.rttMs);
        return;
    }
  }

  /**
   * Attack animation for any player's swing: a lean lunge next to the enemy, or a Hex Pulse
   * (swell, then a gold hexagon flies over) when the swing comes from further away.
   */
  private playSwing(address: string, enemyId: string, now: number): void {
    const game = this.o.game;
    const a = game.getAvatarWorldPosition(address);
    const e = this.scene.enemyWorldPos(enemyId);
    if (!a || !e) return;
    const from = new THREE.Vector3(a.x, a.y, a.z);
    const gap = Math.max(Math.abs(Math.round(e.x) - Math.round(a.x)), Math.abs(Math.round(e.z) - Math.round(a.z)));
    let impact = LUNGE_IMPACT_MS;
    if (gap > 1) {
      const d = game.avatarIdenticonDiameter();
      this.avatarFx.play(address, "pulse", now, from, e);
      this.scene.hexPulse(
        new THREE.Vector3(a.x, a.y + d * 0.55, a.z),
        new THREE.Vector3(e.x, this.scene.enemyTopY(enemyId) * 0.55, e.z),
        now,
        PULSE_CHARGE_MS,
        PULSE_TRAVEL_MS
      );
      impact = PULSE_CHARGE_MS + PULSE_TRAVEL_MS;
    } else {
      this.avatarFx.play(address, "lunge", now, from, e);
    }
    this.swingImpact.set(address, { at: now + impact, x: a.x, z: a.z, heavy: gap > 1 });
    game.requestRenderFor(800);
  }

  /** Your own gather cycle, for the tool / rod / pips (null when not gathering). */
  private gatherState(): GatherState | null {
    const s = this.self;
    const a = this.action;
    if (!s || !a || s.engage?.kind !== "node" || !s.action) return null;
    const node = this.scene.nodeAnchor(s.engage.id);
    const avatar = this.o.game.getAvatarWorldPosition(this.o.selfAddress());
    if (!node || !avatar) return null;
    return {
      nodeId: s.engage.id,
      verb: s.action.verb,
      startedAt: a.startedAt,
      durationMs: a.durationMs,
      node,
      avatar,
      diameter: this.o.game.avatarIdenticonDiameter(),
    };
  }

  private applySelf(self: SelfWire): void {
    this.self = self;
    this.action = self.action
      ? { startedAt: performance.now() - self.action.elapsedMs, durationMs: self.action.durationMs }
      : null;
    this.hud.setSelf(self);
    this.scene.setLowXp(self.run.xpMult <= 0.25);
    if (!self.engage) this.scene.setTarget(null);
    else if (
      self.engage.kind === "enemy" ||
      self.engage.kind === "node" ||
      self.engage.kind === "gate" ||
      self.engage.kind === "bag" ||
      self.engage.kind === "waystone" ||
      self.engage.kind === "campstone"
    ) {
      this.scene.setTarget({ kind: self.engage.kind, id: self.engage.id });
    }
    this.syncGateLabels();
  }
}

function parseTileKey(key: string): { x: number; z: number } | null {
  const [x, z] = key.split(",").map(Number);
  return Number.isFinite(x) && Number.isFinite(z) ? { x: x!, z: z! } : null;
}
