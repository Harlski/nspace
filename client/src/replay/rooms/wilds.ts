import * as THREE from "three";
import type { Game } from "../../game/Game.js";
import { AvatarFx } from "../../wilds/avatarFx.js";
import { DamageNumbers } from "../../wilds/damageNumbers.js";
import { fxLab } from "../../wilds/fxLab.js";
import { GatherFx, type GatherState } from "../../wilds/gatherFx.js";
import { wt } from "../../wilds/i18n.js";
import { itemIconNode } from "../../wilds/itemIcons.js";
import { PlayerFx } from "../../wilds/playerFx.js";
import { WildsScene } from "../../wilds/scene.js";
import { playSwing, PROC_TONE, type Swing } from "../../wilds/swing.js";
import type { BagWire, EnemyWire, Engage, GateWire, ItemDefWire, NodeWire, SelfWire, WildsDefs, WildsServerMsg, ZoneWire } from "../../wilds/types.js";
import { Ticker, type Eye, type Line, type RoomPart } from "./part.js";

/** `wildsZone`: everything there is, as a recording begins with it. */
type Zone = { zone: ZoneWire; items?: Record<string, ItemDefWire>; nodes: NodeWire[]; enemies: EnemyWire[]; gates: GateWire[]; bags: Bag[] };
type Bag = BagWire & { owner?: string };
/** `wildsSelf`: how one player stands. */
type Stand = { hp: number; maxHp: number; engage: Engage | null; action: SelfWire["action"]; level: number; offer?: true };
type Telegraph = Extract<WildsServerMsg, { type: "wildsTelegraph" }>;
type Hit = Extract<WildsServerMsg, { type: "wildsHit" }>;

/** Health stays over the head of a player this long after a hit, as in the game. */
const HEALTH_MS = 6000;
const WINDUP_HOLD_MS = 150;
/** Red tiles are gone this long after the blow, also when nothing said so. */
const TELEGRAPH_GONE_MS = 1000;
/** Names and health of these are worth a target ring. */
const TARGETS = new Set(["node", "enemy", "gate", "bag", "waystone", "campstone"]);

/** Trees, enemies, gates and fights of the Wilds, as the Subject saw them. */
export class WildsPart implements RoomPart {
  private readonly nodes = new Map<string, NodeWire>();
  private readonly enemies = new Map<string, { w: EnemyWire; at: number }>();
  private readonly open = new Map<string, ReadonlySet<string>>();
  private readonly stands = new Map<string, { self: Stand; at: number }>();
  private readonly hurt = new Map<string, { hp: number; maxHp: number; at: number }>();
  private readonly windups = new Map<string, { m: Telegraph; at: number }>();
  private readonly swings = new Map<string, Swing>();
  private bags: readonly Bag[] = [];
  private zone: Zone | null = null;
  private landing: { at: number; land: () => void }[] = [];
  private view: View | null = null;
  /** The scene has to be put together again from what is known. */
  private stale = false;
  /** What the Subject alone sees has to be drawn again. */
  private ownChanged = true;
  private eye: Eye | null = null;
  private now = 0;
  private toldAt = 0;

  constructor(private readonly game: Game) {}

  clear(): void {
    for (const m of [this.nodes, this.enemies, this.open, this.stands, this.hurt, this.windups, this.swings]) m.clear();
    this.bags = [];
    this.zone = null;
    this.landing = [];
    this.stale = true;
  }

  take(line: Line, at: number, fresh: boolean, eye: Eye): void {
    if (!line.type.startsWith("wilds")) return;
    if (line.type === "wildsZone") {
      const z = line as unknown as Zone;
      this.clear();
      this.zone = z;
      for (const n of z.nodes) this.nodes.set(n.id, n);
      for (const e of z.enemies) this.enemies.set(e.id, { w: e, at });
      this.bags = z.bags;
      return;
    }
    if (!this.zone) return;
    this.toldAt = at;
    this.keep(line, at);
    this.ownChanged = true;
    if (fresh) {
      this.eye = eye;
      this.build();
      this.happen(line, at);
    } else if (line.type === "wildsHit" && line.target === "enemy" && !this.stale) {
      this.view?.scene.setEnemyHp(String(line.enemyId), Number(line.hp), Number(line.maxHp), at);
    }
  }

  /** What there still is of a line later on. */
  private keep(line: Line, at: number): void {
    const scene = this.stale ? null : this.view?.scene;
    switch (line.type) {
      case "wildsNodes":
        for (const n of line.nodes as NodeWire[]) {
          this.nodes.set(n.id, n);
          scene?.upsertNode(n);
        }
        break;
      case "wildsEnemies":
        for (const w of line.enemies as EnemyWire[]) {
          this.enemies.set(w.id, { w, at });
          scene?.upsertEnemy(w, at);
        }
        break;
      case "wildsBags":
        this.bags = line.bags as Bag[];
        break;
      case "wildsGates":
        this.open.set(String(line.address), new Set(line.open as string[]));
        break;
      case "wildsSelf":
        this.stands.set(String(line.address), { self: line.self as Stand, at });
        break;
      case "wildsDeath":
        this.stands.delete(String(line.address));
        break;
      case "wildsTelegraph": {
        const m = line as unknown as Telegraph;
        this.windups.set(m.id, { m, at });
        scene?.addTelegraph(m.id, m.tiles, m.windupMs, at);
        break;
      }
      case "wildsTelegraphEnd":
        this.windups.delete(String(line.id));
        scene?.endTelegraph(String(line.id));
        break;
      case "wildsHeal":
        if (this.hurt.has(String(line.address))) {
          this.hurt.set(String(line.address), { ...this.hurt.get(String(line.address))!, hp: Number(line.hp), maxHp: Number(line.maxHp) });
        }
        break;
      case "wildsHit": {
        const m = line as unknown as Hit;
        if (m.target === "player") {
          this.hurt.set(m.address, { hp: m.hp, maxHp: m.maxHp, at });
          const stand = this.stands.get(m.address);
          if (stand) stand.self = { ...stand.self, hp: m.hp };
        } else {
          const e = this.enemies.get(m.enemyId);
          if (e) e.w = { ...e.w, hp: m.hp, maxHp: m.maxHp };
        }
      }
    }
  }

  /** What was only to be seen in that moment. */
  private happen(line: Line, at: number): void {
    const { game, view } = this;
    if (!view) return;
    const { scene, numbers, avatarFx, playerFx, gather } = view;
    const over = (address: string): THREE.Vector3 | null => {
      const p = game.getAvatarWorldPosition(address);
      return p && new THREE.Vector3(p.x, p.y + game.avatarIdenticonDiameter(), p.z);
    };
    switch (line.type) {
      case "wildsSwing": {
        const swing = playSwing(game, scene, avatarFx, String(line.address), String(line.enemyId), at);
        if (swing) this.swings.set(String(line.address), swing);
        break;
      }
      case "wildsHit": {
        const m = line as unknown as Hit;
        if (m.target === "enemy") this.hitEnemy(m, at, view);
        else {
          const top = over(m.address) ?? new THREE.Vector3(m.x, game.avatarIdenticonDiameter(), m.z);
          numbers.spawn(top.x, top.y + 0.15, top.z, m.dmg, this.isMine(m.address) ? "taken" : "takenOther");
          avatarFx.play(m.address, "hurt", at);
          if (this.isMine(m.address)) scene.flashHit(top.x, top.z, at);
        }
        break;
      }
      case "wildsFx": {
        const m = line as unknown as Extract<WildsServerMsg, { type: "wildsFx" }>;
        if (m.fx === "bolt") scene.bolt(m.x, m.z, at);
        else if (m.fx === "arc") scene.arc(m.x, m.z, m.x2 ?? m.x, m.z2 ?? m.z, at);
        else {
          const p = (m.address && game.getAvatarWorldPosition(m.address)) || { x: m.x, y: 0, z: m.z };
          scene.levelUp(p.x, p.z, at, fxLab.lvFx);
          playerFx.levelUp(p.x, p.y + 2.1, p.z, wt("fx.levelUp"), m.level ? wt("hud.level", { level: m.level }) : "", fxLab.lvText);
        }
        break;
      }
      case "wildsHeal": {
        const p = game.getAvatarWorldPosition(String(line.address)) ?? { x: Number(line.x), z: Number(line.z) };
        game.showFloatingText(p.x, p.z, `+${line.amount}`, this.isMine(String(line.address)) ? "#4ade80" : "#86efac");
        break;
      }
      case "wildsGateShort":
        scene.shakeGate(String(line.gateId), at);
        break;
      case "wildsDeath":
        numbers.note(Number(line.x), 1, Number(line.z), "Knocked out");
        break;
      case "wildsGain": {
        if (!this.isMine(String(line.address))) break;
        const [x, z] = [Number(line.x), Number(line.z)];
        const items = Object.entries(line.items as Record<string, number>).filter(([, n]) => n > 0);
        if (items.length === 0) {
          if (line.note) numbers.note(x, 0.9, z, String(line.note));
          break;
        }
        const engage = this.stands.get(String(line.address))?.self.engage;
        const node = engage?.kind === "node" ? scene.nodeAnchor(engage.id) : null;
        const here = node?.x === x && node.z === z ? node : null;
        const fishing = here?.kind === "fishingSpot";
        const delay = fishing ? gather.catchFish(at) : 0;
        if (here && !fishing) gather.completed();
        const p = (fishing && over(String(line.address))) || new THREE.Vector3(x, here ? Math.min(here.top, 1.6) + 0.45 : 0.9, z);
        const defs = { items: this.zone?.items ?? {} } as WildsDefs;
        items.forEach(([id, n], i) => numbers.pop(p.x, p.y, p.z, itemIconNode(id, defs), n, delay + i * 120, (i - (items.length - 1) / 2) * 46));
      }
    }
  }

  /** The number, the drop in health and the jolt come when the blow lands. */
  private hitEnemy(m: Extract<Hit, { target: "enemy" }>, at: number, { scene, numbers }: View): void {
    const swing = this.swings.get(m.by);
    const lands = Math.max(at, swing?.at ?? 0) + (m.proc === "echo" ? 150 : 0);
    if (lands > at) scene.holdEnemy(m.enemyId, lands + 20);
    this.landing.push({
      at: lands,
      land: () => {
        scene.setEnemyHp(m.enemyId, m.hp, m.maxHp, lands);
        const p = scene.enemyWorldPos(m.enemyId);
        if (!p) return;
        if (m.proc !== "burn" && m.proc !== "thorns") {
          const from = swing ?? this.game.getAvatarWorldPosition(m.by) ?? { x: p.x - 1, z: p.z };
          scene.hitEnemy(m.enemyId, from.x, from.z, lands, m.proc === "crit" || !!swing?.heavy);
        }
        numbers.spawn(p.x, scene.enemyTopY(m.enemyId) + 0.12, p.z, m.dmg, this.isMine(m.by) ? (m.proc ? PROC_TONE[m.proc] : "deal") : "other");
      },
    });
  }

  draw(t: number, eye: Eye): void {
    if (this.eye?.subject !== eye.subject) this.ownChanged = true;
    this.eye = eye;
    this.now = t;
    if (!this.zone) {
      this.view?.dispose();
      this.view = null;
      return;
    }
    this.build();
    const due = this.landing.filter((l) => l.at <= t);
    if (due.length > 0) {
      this.landing = this.landing.filter((l) => l.at > t);
      for (const l of due) l.land();
    }
    if (this.ownChanged) this.drawOwn();
  }

  /** Without a Subject everything counts as theirs. */
  private isMine(address: string): boolean {
    return !this.eye?.subject || address === this.eye.subject;
  }

  private build(): void {
    if (!this.stale || !this.zone) return;
    this.stale = false;
    this.ownChanged = true;
    this.view ??= new View(this.game, (v) => this.frame(v), () => this.gathering());
    const { zone } = this.zone;
    const { scene } = this.view;
    this.view.clear();
    scene.setWalls(zone.walls);
    scene.setWaystone(zone.waystone);
    scene.setCampStone(zone.campStone);
    scene.setSafeCamp(zone.safe);
    for (const n of this.nodes.values()) scene.upsertNode(n);
    for (const { w, at } of this.enemies.values()) scene.upsertEnemy(w, at);
    for (const [id, { m, at }] of this.windups) {
      if (at + m.windupMs + TELEGRAPH_GONE_MS < this.toldAt) this.windups.delete(id);
      else scene.addTelegraph(id, m.tiles, m.windupMs, at);
    }
  }

  /** Whose bag it is, which gates are open and what they are busy with. */
  private drawOwn(): void {
    this.ownChanged = false;
    const { scene } = this.view!;
    const subject = this.eye?.subject ?? "";
    const open = this.open.get(subject);
    for (const g of this.zone!.gates) {
      const unlocked = g.unlocked || open?.has(g.id) === true;
      scene.upsertGate({ ...g, unlocked });
      const cost = Object.entries(g.cost).map(([id, n]) => `${this.zone!.items?.[id]?.icon ?? id}${n}`);
      scene.setGateCost(g.id, g.kind === "barrier" && !unlocked ? [{ text: cost.join("  "), color: "#f8fafc" }] : null);
    }
    scene.setCampCall(this.stands.get(subject)?.self.offer === true);
    const bags = this.bags.map((b) => ({ ...b, mine: b.owner === subject }));
    scene.setBags(bags.filter((b) => this.view!.bags.get(b.id) === b.mine));
    scene.setBags(bags);
    this.view!.bags = new Map(bags.map((b) => [b.id, b.mine]));
    const engage = this.stands.get(subject)?.self.engage;
    const target = engage && TARGETS.has(engage.kind) ? (engage as { kind: "node"; id: string }) : null;
    scene.setTarget(target);
    scene.setEnemyHpStyle(fxLab.enemyHp);
    scene.setEnemyLabel(engage?.kind === "enemy" ? engage.id : null);
  }

  /** Every picture, once players and camera are in place. Returns the time to draw. */
  private frame({ scene }: View): number {
    const { game, now } = this;
    const engage = this.stands.get(this.eye?.subject ?? "")?.self.engage;
    // How far the blow of the enemy they fight has come.
    let bar: THREE.Vector3 | null = null;
    let done = -1;
    for (const { m, at } of this.windups.values()) {
      const k = (now - at) / Math.max(1, m.windupMs);
      if (engage?.kind !== "enemy" || m.enemyId !== engage.id || k > 1 + WINDUP_HOLD_MS / Math.max(1, m.windupMs)) continue;
      bar = scene.topOf({ kind: "enemy", id: m.enemyId });
      done = Math.min(1, k);
    }
    if (bar) bar.y += 0.3;
    scene.setProgress(bar, done, done >= 0.8 ? 0xef4444 : 0xf97316);
    for (const address of new Set([...this.stands.keys(), ...this.hurt.keys()])) {
      const hurt = this.hurt.get(address);
      const stand = this.stands.get(address)?.self;
      const recent = hurt !== undefined && now >= hurt.at && now - hurt.at < HEALTH_MS;
      const own = address === this.eye?.subject && stand !== undefined && stand.hp < stand.maxHp;
      const p = recent || own ? game.getAvatarWorldPosition(address) : null;
      const at = p && new THREE.Vector3(p.x, p.y + game.avatarIdenticonDiameter() + 0.35, p.z);
      const from = own ? stand : hurt;
      scene.setPlayerHp(address, at, from?.hp, from?.maxHp);
    }
    return now;
  }

  /** The tool of the Subject at the tree, rock or water they work on. */
  private gathering(): GatherState | null {
    const subject = this.eye?.subject ?? "";
    const stand = this.stands.get(subject);
    const { engage, action } = stand?.self ?? {};
    if (!stand || engage?.kind !== "node" || !action) return null;
    const node = this.view!.scene.nodeAnchor(engage.id);
    const avatar = this.game.getAvatarWorldPosition(subject);
    if (!node || !avatar) return null;
    const startedAt = stand.at - action.elapsedMs;
    return { nodeId: engage.id, verb: action.verb, startedAt, durationMs: action.durationMs, node, avatar, diameter: this.game.avatarIdenticonDiameter() };
  }
}

/** The pieces the game itself draws the Wilds with, put into the viewer. */
class View {
  readonly scene = new WildsScene();
  readonly numbers = new DamageNumbers();
  readonly playerFx = new PlayerFx();
  readonly avatarFx: AvatarFx;
  readonly gather: GatherFx;
  /** Bags drawn now, and whether as the Subject's own. */
  bags = new Map<string, boolean>();
  private readonly layer = document.createElement("div");
  private readonly ticker = new Ticker();
  /** The first picture after a jump: what fades in is there at once. */
  private jumped = true;
  private readonly unhook: () => void;

  constructor(private readonly game: Game, frame: (v: View) => number, gathering: () => GatherState | null) {
    const canvas = game.renderer.domElement;
    const canvasRect = (): DOMRect => canvas.getBoundingClientRect();
    this.avatarFx = new AvatarFx({
      sprite: (a) => game.getAvatarIdenticonSprite(a),
      diameter: () => game.avatarIdenticonDiameter(),
      camera: () => game.overlayView().camera,
    });
    this.gather = new GatherFx({ shakeNode: (id, now) => this.scene.shakeNode(id, now), camera: () => game.overlayView().camera, canvasRect });
    this.layer.className = "rp-over";
    this.layer.append(this.numbers.layer, this.playerFx.layer, this.gather.layer);
    canvas.parentElement!.append(this.layer);
    game.scene.add(this.scene.root, this.gather.root);
    game.setRoomGuests(() => this.scene.places());
    this.unhook = game.addFrameHook(() => {
      const { camera } = game.overlayView();
      const now = frame(this);
      if (canvas.clientHeight > 0) this.scene.setWorldPerPx((camera.top - camera.bottom) / camera.zoom / canvas.clientHeight);
      const dt = this.ticker.since(now);
      this.scene.update(this.jumped ? 1 : dt, now, camera);
      this.jumped = false;
      this.avatarFx.update(now);
      this.gather.update(now, gathering());
      this.gather.project();
      // These are part of the page and fade by its clock.
      this.numbers.update(performance.now(), camera, canvasRect);
      this.playerFx.update(performance.now(), camera, canvasRect);
      return true;
    }, { afterCamera: true });
  }

  clear(): void {
    this.jumped = true;
    this.scene.clear();
    this.avatarFx.clear();
    this.gather.clear();
    this.game.scene.add(this.gather.root);
    this.numbers.clear();
    this.playerFx.clear();
    this.bags.clear();
  }

  dispose(): void {
    this.unhook();
    this.clear();
    this.gather.root.removeFromParent();
    this.scene.root.removeFromParent();
    this.game.setRoomGuests(null);
    this.layer.remove();
  }
}
