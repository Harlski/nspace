/**
 * Land map on the client: keeps the zones, limits building to your own, and runs buying land:
 * aim at the map, see exactly what it gets you and what it costs, reserve it, pay. The server
 * decides everything; this mirrors its rules so the player sees the answer before asking.
 */
import { t } from "@nspace/i18n";
import { Vector3, type OrthographicCamera } from "three";
import type { Game } from "../game/Game.js";
import { isPaymentIntentUserCancel, sendPaymentIntentCheckout } from "../pay/sendPaymentIntent.js";
import { LUNA_PER_NIM } from "../unlockPad/nimLuna.js";
import { LandHud, type LandHudView, type LandPlace } from "./hud.js";
import { aimLand, besideZone, type LandAim, type LandSpot } from "./placement.js";
import {
  LAND_GAP,
  LAND_MAX_SIDE,
  LAND_MIN_SIDE,
  LandGrid,
  boundsOf,
  fitRoom,
  partsTiles,
  partsWithout,
  rectDepth,
  rectHas,
  rectFrom,
  rectTiles,
  rectWidth,
  type LandRect,
  type LandTile,
} from "./rules.js";
import { LandScene } from "./scene.js";
import {
  isLandRoomId,
  type LandChatLine,
  type LandOrderWire,
  type LandPriceWire,
  type LandRoomChoice,
  type LandServerMsg,
  type LandVisitorWire,
  type LandZoneWire,
} from "./types.js";

/** How far a spot out in the open may be nudged to join the paths around it. */
const SNAP_TILES = 8;
/** How far the first suggestion may be from the player. */
const SUGGEST_TILES = 60;

/** `pinned`: the player chose this spot, so the mouse is free to travel to the panel. */
type Buying = Omit<LandAim, "extend"> & { grow: boolean; roomId: string | null; pinned: boolean; sent: boolean };
type Paying = { order: LandOrderWire; until: number; state: "ready" | "opening" | "confirming" };

export type LandControllerOpts = {
  game: Game;
  getSocket(): WebSocket | null;
  selfAddress(): string;
  isAdmin(): boolean;
  joinRoom(roomId: string): void;
  leaveBuildMode(): void;
  walkTo(x: number, z: number): void;
  /** Open the chat of the zone the player stands in, or close it (null). Without `lines` only the title changes. */
  showChat(title: string | null, lines?: LandChatLine[]): void;
};

const nimText = (luna: number): string =>
  `${(luna / Number(LUNA_PER_NIM)).toLocaleString("en-US", { maximumFractionDigits: 5 })} NIM`;
const compact = (a: string): string => a.replace(/\s+/g, "").toUpperCase();
const clampSide = (n: number): number => Math.max(LAND_MIN_SIDE, Math.min(LAND_MAX_SIDE, n));

export class LandController {
  private readonly scene: LandScene;
  private readonly hud: LandHud;
  private readonly zones = new Map<number, LandZoneWire>();
  private grid = new LandGrid();
  private buildPlaza = false;
  private selling = false;
  private held: LandRect[] = [];
  private rooms: LandRoomChoice[] = [];
  private tilePrice: LandPriceWire = { luna: 0, fullLuna: 0 };
  private buying: Buying | null = null;
  private spot: LandSpot | null = null;
  private paying: Paying | null = null;
  private active = false;
  private offScreen = false;
  private readonly v = new Vector3();
  private standing: { x: number; z: number } | null = null;
  /** The zone whose name was shown last, or 0 on a path. */
  private inZone = 0;
  /** Whose chat is open, or 0 for the public one. Lines sent to it carry this id. */
  private chatZone = 0;
  private choosingPlace = false;
  /** The visitor list, while it is open. */
  private visitors: LandVisitorWire[] | null = null;
  private cleanup: Array<() => void> = [];

  constructor(private readonly o: LandControllerOpts) {
    this.scene = new LandScene(() => o.game.requestRenderFor(200));
    this.hud = new LandHud({
      frameRect: () => o.game.renderer.domElement.getBoundingClientRect(),
      buy: () => this.startBuying(false),
      grow: () => this.startBuying(true),
      setGrow: (grow) => this.setGrow(grow),
      cancel: () => this.setBuying(null),
      confirm: () => this.confirm(),
      pay: () => void this.pay(),
      cancelOrder: () => this.send({ type: "landCancelOrder" }),
      walkThere: () => this.walkToSpot(),
      resize: (w, h) => this.resize(w, h),
      pickRoom: (id) => this.pickRoom(id),
      link: (roomId) => this.onMyZone((z) => this.send({ type: "landLink", zoneId: z.id, roomId })),
      unlink: () => this.onMyZone((z) => this.send({ type: "landUnlink", zoneId: z.id, roomId: this.roomHere(z) })),
      editRoom: () =>
        this.onMyZone((z) => {
          const roomId = this.roomHere(z);
          if (roomId) this.o.joinRoom(roomId);
        }),
      showPlaces: () => this.setChoosingPlace(true),
      visit: (id) => this.visit(id),
      rename: (zoneId, name) => this.send({ type: "landRename", zoneId, name }),
      showVisitors: () => this.showVisitors(true),
      closeVisitors: () => this.showVisitors(false),
      restrict: (address, state) => this.send({ type: "landRestrict", address, state }),
      closePlaces: () => this.setChoosingPlace(false),
      toPath: () => this.send({ type: "landToPath" }),
    });
  }

  onRoomWelcome(roomId: string): void {
    const here = isLandRoomId(roomId);
    this.chatZone = 0;
    if (here && !this.active) this.enter();
    else if (!here && this.active) this.exit();
  }

  get chatZoneId(): number {
    return this.chatZone;
  }

  handleMessage(msg: LandServerMsg): void {
    switch (msg.type) {
      case "landState":
        this.zones.clear();
        this.scene.clear();
        this.grid = new LandGrid(msg.plaza);
        this.buildPlaza = msg.buildPlaza;
        this.selling = msg.selling;
        this.rooms = msg.rooms;
        this.tilePrice = msg.price;
        for (const z of msg.zones) this.putZone(z);
        this.setHeld(msg.held);
        this.setOrder(msg.order);
        break;
      case "landPrice":
        this.tilePrice = msg.price;
        break;
      case "landSelling":
        this.selling = msg.selling;
        if (!msg.selling) this.setBuying(null);
        break;
      case "landZone":
        for (const id of msg.replaces ?? []) {
          this.zones.delete(id);
          this.scene.removeZone(id);
          // Still the same land under the player's feet.
          if (this.inZone === id) this.inZone = msg.zone.id;
        }
        this.putZone(msg.zone);
        if (this.chatZone === msg.zone.id) this.o.showChat(this.titleOf(msg.zone));
        break;
      case "landChat": {
        const zone = this.zones.get(msg.zoneId);
        this.chatZone = zone?.id ?? 0;
        this.o.showChat(zone ? this.titleOf(zone) : null, msg.lines);
        // Said together with the chat changing, so crossing a path to the next zone stays quiet.
        if (!zone && !this.here()) this.hud.showRoad();
        break;
      }
      case "landHeld":
        this.setHeld(msg.held);
        break;
      case "landOrder": {
        const asked = this.buying?.sent === true;
        if (msg.order) this.setBuying(null);
        this.setOrder(msg.order);
        // Straight on to the wallet. If the browser blocks that, the Pay button is there.
        if (msg.order && asked && !msg.order.test) void this.pay();
        break;
      }
      case "landRooms":
        this.rooms = msg.rooms;
        break;
      case "landVisitors":
        // May still be on its way when the list has just been closed.
        if (this.visitors) this.visitors = msg.people;
        break;
      case "landNotice":
        this.hud.toast(t(`land.notice.${msg.key}`, msg.params), msg.tone);
        if (this.buying) this.buying.sent = false;
        break;
    }
    // The map may have changed under the player's feet, or have only just arrived.
    this.nameZone();
    this.aim();
  }

  private putZone(z: LandZoneWire): void {
    this.zones.set(z.id, z);
    this.grid.own(partsTiles(z.parts), z.id);
    this.scene.setZone(z, this.isMine(z));
  }

  private setHeld(held: LandRect[]): void {
    this.grid.release(partsTiles(this.held));
    this.held = held;
    this.grid.hold(partsTiles(held));
    this.scene.setHeld(held);
  }

  private setOrder(order: LandOrderWire | null): void {
    if (order && this.paying?.order.id === order.id) return;
    this.paying = order && { order, until: performance.now() + order.holdMsLeft, state: "ready" };
  }

  private send(msg: Record<string, unknown>): void {
    const ws = this.o.getSocket();
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  // ------------------------------------------------------------------ lifecycle

  private enter(): void {
    const { game } = this.o;
    this.active = true;
    game.scene.add(this.scene.root);
    // Now, behind the loading screen: the first step into a zone would stutter while the light is set up.
    game.renderer.compile(this.scene.root, game.camera, game.scene);
    this.hud.mount(game.renderer.domElement.closest<HTMLElement>(".game-frame") ?? document.body);
    game.setBuildTileRule({
      canBuild: (x, z) => this.refusal(x, z) === null,
      onRefused: (x, z) => this.hud.toast(t(`land.notice.${this.refusal(x, z) ?? "path"}`), "warn"),
    });
    const canvas = game.renderer.domElement;
    const hover = (e: PointerEvent): void => {
      if (e.pointerType !== "mouse" || e.buttons || !this.buying || this.buying.pinned) return;
      this.pointAt(e.clientX, e.clientY, false);
    };
    canvas.addEventListener("pointermove", hover);
    this.cleanup = [
      () => canvas.removeEventListener("pointermove", hover),
      game.addFrameHook((_dt, nowMs) => this.onFrame(nowMs), { afterCamera: true }),
    ];
  }

  private exit(): void {
    this.paying = null;
    this.setBuying(null);
    this.active = false;
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
    this.o.game.setBuildTileRule(null);
    this.o.game.scene.remove(this.scene.root);
    this.scene.clear();
    this.zones.clear();
    this.standing = null;
    this.inZone = 0;
    this.choosingPlace = false;
    this.visitors = null;
    this.hud.unmount();
  }

  private onFrame(nowMs: number): boolean {
    const moving = this.scene.update(this.o.game.camera as OrthographicCamera, nowMs);
    this.hud.syncFrame();
    const p = this.o.game.getSelfPosition();
    if (p) {
      const x = Math.round(p.x);
      const z = Math.round(p.z);
      if (x !== this.standing?.x || z !== this.standing.z) {
        this.standing = { x, z };
        this.nameZone();
        this.refresh();
      }
    }
    if (this.paying) this.hud.setClock(Math.max(0, this.paying.until - performance.now()));
    const off = this.buying !== null && this.spotOffScreen();
    if (off !== this.offScreen) {
      this.offScreen = off;
      this.refresh();
    }
    return moving;
  }

  // ------------------------------------------------------------------ zones

  private isMine(z: LandZoneWire): boolean {
    return z.owner === compact(this.o.selfAddress());
  }

  private zoneAt(x: number, z: number): LandZoneWire | null {
    return this.zones.get(this.grid.zoneAt(x, z)) ?? null;
  }

  private refusal(x: number, z: number): "path" | "notYours" | "linked" | null {
    const zone = this.zoneAt(x, z);
    if (!zone) return this.buildPlaza && rectHas(this.grid.plaza, x, z) ? null : "path";
    if (!this.isMine(zone) && !this.o.isAdmin()) return "notYours";
    return zone.live.some((l) => rectHas(l.area, x, z)) ? "linked" : null;
  }

  private mine(): LandZoneWire[] {
    return [...this.zones.values()].filter((z) => this.isMine(z));
  }

  private here(): LandZoneWire | null {
    return this.standing ? this.zoneAt(this.standing.x, this.standing.z) : null;
  }

  private onMyZone(fn: (z: LandZoneWire) => void): void {
    const z = this.here();
    if (z && this.isMine(z)) fn(z);
  }

  private whose(z: LandZoneWire): string {
    return this.isMine(z) ? t("land.yourZone") : t("land.ownersZone", { name: z.ownerName });
  }

  private titleOf(z: LandZoneWire): string {
    return z.name ?? this.whose(z);
  }

  /** Say whose zone it is and light up its border, once, on the way in. */
  private nameZone(): void {
    const zone = this.here();
    if ((zone?.id ?? 0) === this.inZone) return;
    this.inZone = zone?.id ?? 0;
    if (!zone) return this.hud.hideName();
    this.hud.showName({ owner: zone.owner, name: zone.name, whose: this.whose(zone), live: zone.live.length > 0 });
    this.scene.lightBorder(zone.id, this.standing!);
  }

  private visit(zoneId: number): void {
    this.send({ type: "landGoTo", zoneId });
    this.setChoosingPlace(false);
  }

  private showVisitors(on: boolean): void {
    if (on === (this.visitors !== null)) return;
    this.visitors = on ? [] : null;
    this.send({ type: "landVisitors", open: on });
    this.refresh();
  }

  private setChoosingPlace(on: boolean): void {
    this.choosingPlace = on;
    this.refresh();
  }

  private places(): LandPlace[] {
    const here = this.here()?.id;
    return this.mine().map((z, i) => ({
      id: z.id,
      parts: z.parts,
      given: z.name ?? "",
      unnamed:
        z.live
          .map((l) => this.rooms.find((r) => r.id === l.roomId)?.name)
          .filter(Boolean)
          .join(", ") || t("land.zoneNumber", { n: i + 1 }),
      tiles: z.parts.reduce((n, p) => n + rectWidth(p) * rectDepth(p), 0),
      here: z.id === here,
    }));
  }

  /** Rooms not already shown somewhere on the map. */
  private freeRooms(): LandRoomChoice[] {
    const used = new Set(this.mine().flatMap((z) => z.live.map((l) => l.roomId)));
    return this.rooms.filter((r) => !used.has(r.id));
  }

  /** Rooms that fit on what is left of this zone. */
  private roomsFor(zone: LandZoneWire): LandRoomChoice[] {
    const rooms = this.freeRooms();
    const free = rooms.length > 0 ? partsWithout(zone.parts, zone.live.map((l) => l.area)) : [];
    return rooms.filter((r) => fitRoom(free, r.w, r.h));
  }

  /** The live room the player means: the one they stand on, or else the only one there is. */
  private roomHere(zone: LandZoneWire): string | undefined {
    const at = this.standing;
    const under = at && zone.live.find((l) => rectHas(l.area, at.x, at.z));
    if (under) return under.roomId;
    return zone.live.length === 1 && this.roomsFor(zone).length === 0 ? zone.live[0]!.roomId : undefined;
  }

  // ------------------------------------------------------------------ choosing land

  private setBuying(b: Buying | null): void {
    this.buying = b;
    this.choosingPlace = false;
    this.showVisitors(false);
    // Names matter while looking for a neighbour. Otherwise they show on the way into a zone.
    this.scene.showNames(b !== null);
    this.o.game.setWorldTapInterceptor(b ? (x, y) => this.pointAt(x, y, true) : null);
    this.aim();
  }

  private startBuying(grow: boolean): void {
    this.o.leaveBuildMode();
    this.send({ type: "landListRooms" });
    const at = this.standing ?? { x: 0, z: 0 };
    // With a mouse the selection follows it at once. A finger cannot hover, so there it waits.
    const pinned = !window.matchMedia("(hover: hover)").matches;
    const start: Buying = { at, w: 15, h: 15, grow, whole: !grow, reach: SUGGEST_TILES, roomId: null, pinned, sent: false };
    // Nothing whole left nearby: start right here with whatever is free.
    if (start.whole && this.look(start).problem) start.whole = false;
    this.setBuying(start);
  }

  /** Switch between a zone of its own and more land for one you have. */
  private setGrow(grow: boolean): void {
    if (!this.buying || this.buying.grow === grow) return;
    Object.assign(this.buying, { grow, roomId: null, whole: false, reach: SNAP_TILES });
    this.aim();
  }

  private look(b: Buying): LandSpot {
    return aimLand(this.grid, { ...b, extend: b.grow ? this.mine() : null });
  }

  private resize(w: number, h: number): void {
    if (!this.buying) return;
    this.buying.w = clampSide(w);
    this.buying.h = clampSide(h);
    this.aim();
  }

  private pickRoom(id: string | null): void {
    if (!this.buying) return;
    const room = this.rooms.find((r) => r.id === id);
    this.buying.roomId = room?.id ?? null;
    // A room has to fit as it is; plain land may be any shape.
    this.buying.whole = !!room;
    if (room) this.buying.reach = SUGGEST_TILES;
    if (room) this.resize(room.w, room.h);
    else this.aim();
  }

  /** Aim at a screen point. Always consumes the tap. */
  private pointAt(clientX: number, clientY: number, tapped: boolean): boolean {
    const tile = this.o.game.pickFloorTileAt(clientX, clientY);
    const b = this.buying;
    if (!tile || !b) return true;
    if (!tapped && tile.x === b.at.x && tile.z === b.at.z) return true;
    Object.assign(b, { at: { x: tile.x, z: tile.z }, pinned: tapped, reach: SNAP_TILES, whole: b.roomId !== null });
    this.aim();
    return true;
  }

  /** Work out what the selection gets, and draw it. */
  private aim(): void {
    const b = this.buying;
    this.spot = b && this.look(b);
    this.o.game.setRoomOverviewZoom(b !== null || this.paying !== null);
    if (this.spot) {
      const { area, problem } = this.spot;
      const tiles = problem ? [] : this.spot.tiles;
      this.scene.setGhost({ area, tiles, paths: this.pathsAround(tiles), label: tiles.length ? this.price(tiles.length) : "" });
    } else if (this.paying) {
      const { order } = this.paying;
      this.scene.setGhost({ area: null, tiles: partsTiles(order.parts), paths: [], label: nimText(Number(order.amountLuna)) });
    } else this.scene.setGhost(null);
    this.refresh();
  }

  /** The public path new land would bring with it. */
  private pathsAround(tiles: readonly LandTile[]): LandTile[] {
    if (tiles.length === 0) return [];
    const b = boundsOf(tiles.map((p) => rectFrom(p.x, p.z, 1, 1)));
    const at = (x: number, z: number): number => (z + 1000) * 4096 + x + 1000;
    const mine = new Set(tiles.map((p) => at(p.x, p.z)));
    const near = new Set<number>();
    for (const p of tiles) {
      for (let dz = -LAND_GAP; dz <= LAND_GAP; dz++) for (let dx = -LAND_GAP; dx <= LAND_GAP; dx++) near.add(at(p.x + dx, p.z + dz));
    }
    const around = { minX: b.minX - LAND_GAP, minZ: b.minZ - LAND_GAP, maxX: b.maxX + LAND_GAP, maxZ: b.maxZ + LAND_GAP };
    return rectTiles(around).filter((p) => near.has(at(p.x, p.z)) && !mine.has(at(p.x, p.z)) && !this.grid.zoneAt(p.x, p.z));
  }

  private price(tiles: number): string {
    return nimText(this.tilePrice.luna * tiles);
  }

  private middle(): LandTile {
    const b = boundsOf(this.spot!.problem ? [this.spot!.area] : this.spot!.tiles.map((p) => rectFrom(p.x, p.z, 1, 1)));
    return { x: Math.floor((b.minX + b.maxX) / 2), z: Math.floor((b.minZ + b.maxZ) / 2) };
  }

  /** Is the chosen spot outside the picture? */
  private spotOffScreen(): boolean {
    if (!this.spot) return false;
    const mid = this.middle();
    const p = this.v.set(mid.x, 0, mid.z).project(this.o.game.camera);
    return Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95;
  }

  private walkToSpot(): void {
    if (!this.spot) return;
    const to = this.grid.nearestPublic(this.middle());
    this.o.walkTo(to.x, to.z);
  }

  private confirm(): void {
    const b = this.buying;
    if (!b || !this.spot || this.spot.problem || b.sent) return;
    const { area, tiles, growId, joins } = this.spot;
    b.sent = true;
    b.pinned = true;
    this.send({
      type: "landBuy",
      minX: area.minX,
      minZ: area.minZ,
      w: b.w,
      h: b.h,
      // What was on screen: if the land changed meanwhile the server asks again.
      tiles: tiles.length,
      priceLuna: this.tilePrice.luna,
      ...(growId ? { zoneId: growId, joins: joins.length } : {}),
      ...(b.roomId ? { roomId: b.roomId } : {}),
    });
    this.refresh();
  }

  // ------------------------------------------------------------------ paying

  /** The server watches the chain and hands the land over; here we only open the wallet. */
  private async pay(): Promise<void> {
    const p = this.paying;
    if (!p || p.state === "opening") return;
    if (p.order.test) {
      p.state = "confirming";
      this.send({ type: "landPayTest" });
      return this.refresh();
    }
    p.state = "opening";
    this.refresh();
    try {
      await sendPaymentIntentCheckout(p.order);
      p.state = "confirming";
    } catch (e) {
      p.state = "ready";
      if (!isPaymentIntentUserCancel(e) && this.active) this.hud.toast(t("land.notice.walletFailed"), "warn");
    }
    this.refresh();
  }

  // ------------------------------------------------------------------ hud

  private refresh(): void {
    if (!this.active) return;
    const zone = this.here();
    const mine = zone !== null && this.isMine(zone);
    const at = this.standing;
    const live = mine
      ? this.roomHere(zone) !== undefined
      : at !== null && zone !== null && zone.live.some((l) => rectHas(l.area, at.x, at.z));
    const view: LandHudView = {
      zone: zone ? { mine, live } : null,
      ownsLand: this.mine().length > 0,
      selling: this.selling,
      places: this.choosingPlace ? this.places() : null,
      visitors: this.visitors,
      linkable: mine && !live ? this.roomsFor(zone) : [],
      buying: null,
      paying: null,
    };
    if (this.buying && this.spot) {
      const { problem, tiles, joins } = this.spot;
      const { grow } = this.buying;
      view.buying = {
        grow,
        joins: joins.length > 0,
        separate: !grow && !problem && besideZone(tiles, this.mine()),
        w: this.buying.w,
        h: this.buying.h,
        tiles: problem ? 0 : tiles.length,
        price: problem ? "" : this.price(tiles.length),
        percentOff: Math.round(100 - (100 * this.tilePrice.luna) / this.tilePrice.fullLuna),
        problem,
        pinned: this.buying.pinned,
        sent: this.buying.sent,
        offScreen: this.offScreen,
        rooms: this.freeRooms(),
        roomId: this.buying.roomId,
      };
    } else if (this.paying) {
      const { order, state } = this.paying;
      view.paying = { tiles: order.tiles, price: nimText(Number(order.amountLuna)), state, test: order.test };
    }
    this.hud.render(view);
  }
}
