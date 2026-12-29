/**
 * Land map on the client: keeps the zones, limits building to your own, and runs buying land:
 * aim at the map, see exactly what it gets you and what it costs, reserve it, pay. The server
 * decides everything; this mirrors its rules so the player sees the answer before asking.
 */
import { t } from "@nspace/i18n";
import { Vector3, type Object3D, type OrthographicCamera } from "three";
import { rotateDesignOffset, rotateObstacleProps, rotatedFootprint } from "../game/designFootprint.js";
import type { Game } from "../game/Game.js";
import { isPaymentIntentUserCancel, sendPaymentIntentCheckout } from "../pay/sendPaymentIntent.js";
import { LUNA_PER_NIM } from "../unlockPad/nimLuna.js";
import { LandHud, type LandHudView, type LandPlace } from "./hud.js";
import { aimLand, aimRoom, besideZone, type LandAim, type LandSpot, type RoomSpot } from "./placement.js";
import {
  LAND_GAP,
  LAND_MAX_SIDE,
  LAND_MIN_SIDE,
  LandGrid,
  boundsOf,
  fitRoom,
  partsTiles,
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
  type LandRoomPreview,
  type LandServerMsg,
  type LandVisitorWire,
  type LandZoneWire,
} from "./types.js";

/** How far a spot out in the open may be nudged to join the paths around it. */
const SNAP_TILES = 8;
/** How far the first suggestion may be from the player. */
const SUGGEST_TILES = 60;

/** Ask again for a room's looks after this long: the server drops requests that follow each other too fast. */
const PREVIEW_RETRY_MS = 1000;

/** `pinned`: the player chose this spot, so the mouse is free to travel to the panel. */
type Buying = Omit<LandAim, "extend"> & { grow: boolean; pinned: boolean; sent: boolean };
/** A room being placed. `looks` is null until the server has sent what it looks like. */
type Placing = {
  room: LandRoomChoice;
  at: LandTile;
  spot: RoomSpot;
  /** Quarter turns, as for prefabs. */
  yaw: number;
  pinned: boolean;
  moved: boolean;
  looks: LandRoomPreview | null;
  model: Object3D | null;
  sent: boolean;
};
type Paying = { order: LandOrderWire; until: number; state: "ready" | "opening" | "confirming"; away: boolean };

export type LandControllerOpts = {
  game: Game;
  getSocket(): WebSocket | null;
  selfAddress(): string;
  isAdmin(): boolean;
  leaveBuildMode(): void;
  enterBuildMode(): void;
  /** Offer the player's own rooms in the build menu, or not (null). */
  offerRooms(open: (() => void) | null): void;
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
  private choosingRoom = false;
  private placing: Placing | null = null;
  /** The visitor list, while it is open. */
  private visitors: LandVisitorWire[] | null = null;
  private cleanup: Array<() => void> = [];
  private giftGold: ((want: { roomId: string; zoneId: number } | null) => void) | null = null;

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
      payLater: (later) => this.payLater(later),
      leave: () => this.leave(),
      walkThere: () => this.walkToSpot(),
      resize: (w, h) => this.resize(w, h),
      pickRoom: (id) => this.startPlacing(id),
      closeRooms: () => this.stopPlacing(),
      place: () => this.place(),
      cancelPlace: () => this.stopPlacing(),
      turn: (clockwise) => this.turnRoom(clockwise),
      undoRoom: () => this.send({ type: "landUndoRoom" }),
      showPlaces: () => this.setChoosingPlace(true),
      visit: (id) => this.visit(id),
      rename: (zoneId, name) => this.send({ type: "landRename", zoneId, name }),
      showVisitors: () => this.showVisitors(true),
      closeVisitors: () => this.showVisitors(false),
      restrict: (address, state) => this.send({ type: "landRestrict", address, state }),
      closePlaces: () => this.setChoosingPlace(false),
      toPath: () => this.send({ type: "landToPath" }),
      giftGold: () => {
        const zone = this.here();
        this.giftGold?.(zone && { roomId: this.o.game.getRoomId(), zoneId: zone.id });
      },
    });
  }

  /** In the middle of buying land or setting a room down on it. */
  isTrading(): boolean {
    return this.buying !== null || this.paying !== null || this.placing !== null;
  }

  onRoomWelcome(roomId: string): void {
    const here = isLandRoomId(roomId);
    this.chatZone = 0;
    if (here && !this.active) this.enter();
    else if (!here && this.active) this.exit();
  }

  /** goldRoom: offer to gift a gold room, or not (null). */
  setGoldGifts(open: ((want: { roomId: string; zoneId: number } | null) => void) | null): void {
    this.giftGold = open;
    this.refresh();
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
      case "landRoomPreview":
        this.showPreview(msg);
        break;
      case "landRoomPlaced":
        if (this.placing) this.stopPlacing();
        this.hud.offerUndo(msg.undoMs);
        break;
      case "landUndoGone":
        this.hud.offerUndo(0);
        break;
      case "landVisitors":
        // May still be on its way when the list has just been closed.
        if (this.visitors) this.visitors = msg.people;
        break;
      case "landNotice":
        this.hud.toast(t(`land.notice.${msg.key}`, msg.params), msg.tone);
        if (this.buying) this.buying.sent = false;
        if (this.placing) this.placing.sent = false;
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
    this.paying = order && { order, until: performance.now() + order.holdMsLeft, state: "ready", away: false };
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
      const choosing = this.buying ?? this.placing;
      if (e.pointerType !== "mouse" || e.buttons || !choosing || choosing.pinned) return;
      this.pointAt(e.clientX, e.clientY, false);
    };
    canvas.addEventListener("pointermove", hover);
    const onKey = (e: KeyboardEvent): void => {
      if (!this.placing || e.key.toLowerCase() !== "r" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      this.turnRoom(true);
    };
    window.addEventListener("keydown", onKey);
    this.cleanup = [
      () => canvas.removeEventListener("pointermove", hover),
      () => window.removeEventListener("keydown", onKey),
      game.addFrameHook((_dt, nowMs) => this.onFrame(nowMs), { afterCamera: true }),
    ];
  }

  private exit(): void {
    this.paying = null;
    this.setBuying(null);
    this.setPlacing(null);
    this.choosingRoom = false;
    this.active = false;
    this.o.offerRooms(null);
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
    const moving = this.scene.update(this.o.game.camera as OrthographicCamera, nowMs, this.o.game.revealedArea());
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
    // The build bar goes where these panels are.
    if (this.o.game.getBuildMode() && (this.placing || this.choosingRoom || this.choosingPlace || this.visitors)) {
      this.choosingRoom = false;
      this.showVisitors(false);
      this.setChoosingPlace(false);
      this.setPlacing(null);
    }
    const off = this.spotOffScreen();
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

  private refusal(x: number, z: number): "path" | "notYours" | null {
    const zone = this.zoneAt(x, z);
    if (!zone) return this.buildPlaza && rectHas(this.grid.plaza, x, z) ? null : "path";
    return this.isMine(zone) || this.o.isAdmin() ? null : "notYours";
  }

  private mine(): LandZoneWire[] {
    return [...this.zones.values()].filter((z) => this.isMine(z));
  }

  private here(): LandZoneWire | null {
    return this.standing ? this.zoneAt(this.standing.x, this.standing.z) : null;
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
    this.hud.showName({ owner: zone.owner, name: zone.name, whose: this.whose(zone) });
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
      unnamed: t("land.zoneNumber", { n: i + 1 }),
      tiles: z.parts.reduce((n, p) => n + rectWidth(p) * rectDepth(p), 0),
      here: z.id === here,
    }));
  }

  // ------------------------------------------------------------------ choosing land

  private setBuying(b: Buying | null): void {
    this.buying = b;
    this.choosingPlace = false;
    if (b) {
      this.setPlacing(null);
      this.choosingRoom = false;
    }
    this.showVisitors(false);
    // Names matter while looking for a neighbour. Otherwise they show on the way into a zone.
    this.scene.showNames(b !== null);
    this.o.game.setWorldTapInterceptor(b ? (x, y) => this.pointAt(x, y, true) : null);
    this.aim();
  }

  private startBuying(grow: boolean): void {
    this.o.leaveBuildMode();
    const at = this.standing ?? { x: 0, z: 0 };
    // With a mouse the selection follows it at once. A finger cannot hover, so there it waits.
    const pinned = !window.matchMedia("(hover: hover)").matches;
    const start: Buying = { at, w: 15, h: 15, grow, whole: !grow, reach: SUGGEST_TILES, pinned, sent: false };
    // Nothing whole left nearby: start right here with whatever is free.
    if (start.whole && this.look(start).problem) start.whole = false;
    this.setBuying(start);
  }

  /** Switch between a zone of its own and more land for one you have. */
  private setGrow(grow: boolean): void {
    if (!this.buying || this.buying.grow === grow) return;
    Object.assign(this.buying, { grow, whole: false, reach: SNAP_TILES });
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

  /** Aim at a screen point. Always consumes the tap. */
  private pointAt(clientX: number, clientY: number, tapped: boolean): boolean {
    const tile = this.o.game.pickFloorTileAt(clientX, clientY);
    const b = this.buying ?? this.placing;
    if (!tile || !b || b.sent) return true;
    if (!tapped && tile.x === b.at.x && tile.z === b.at.z) return true;
    Object.assign(b, { at: { x: tile.x, z: tile.z }, pinned: tapped });
    if (this.placing) this.placing.moved = true;
    if (this.buying) Object.assign(this.buying, { reach: SNAP_TILES, whole: false });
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
    } else if (this.placing) this.drawPlacing(this.placing);
    else if (this.paying) {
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
    const b = this.placing?.spot.area ?? boundsOf(this.spot!.problem ? [this.spot!.area] : this.spot!.tiles.map((p) => rectFrom(p.x, p.z, 1, 1)));
    return { x: Math.floor((b.minX + b.maxX) / 2), z: Math.floor((b.minZ + b.maxZ) / 2) };
  }

  /** Is the chosen spot outside the picture? */
  private spotOffScreen(): boolean {
    if (!this.spot && !this.placing) return false;
    const mid = this.middle();
    const p = this.v.set(mid.x, 0, mid.z).project(this.o.game.camera);
    return Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95;
  }

  private walkToSpot(): void {
    if (!this.spot && !this.placing) return;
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
    });
    this.refresh();
  }

  // ------------------------------------------------------------------ placing a room

  /** Opened from the build menu. */
  private chooseRoom(): void {
    this.o.leaveBuildMode();
    this.setBuying(null);
    this.setPlacing(null);
    this.choosingRoom = true;
    this.send({ type: "landListRooms" });
    this.refresh();
  }

  private startPlacing(roomId: string): void {
    const room = this.rooms.find((r) => r.id === roomId);
    if (!room) return;
    this.choosingRoom = false;
    const at = this.standing ?? { x: 0, z: 0 };
    const pinned = !window.matchMedia("(hover: hover)").matches;
    // Turned already if that is the only way it fits.
    const yaw = this.fits(room.w, room.h) ? 0 : 1;
    const { w, d } = rotatedFootprint(room.w, room.h, yaw);
    const spot = aimRoom(this.mine(), at, w, d, Infinity);
    const p: Placing = { room, at, spot, yaw, pinned, moved: false, looks: null, model: null, sent: false };
    this.setPlacing(p);
    const ask = (): void => {
      if (this.placing !== p || p.looks) return;
      this.send({ type: "landPreviewRoom", roomId });
      window.setTimeout(ask, PREVIEW_RETRY_MS);
    };
    ask();
  }

  private setPlacing(p: Placing | null): void {
    if (!p && !this.placing) return;
    this.placing = p;
    if (!p) {
      this.scene.setRoom(null);
      this.o.game.hideBlocksIn(null);
    }
    this.o.game.setWorldTapInterceptor(p ? (x, y) => this.pointAt(x, y, true) : null);
    this.aim();
  }

  /** Placed, cancelled or closed: back to building. */
  private stopPlacing(): void {
    this.choosingRoom = false;
    this.setPlacing(null);
    this.refresh();
    this.o.enterBuildMode();
  }

  private showPreview(msg: LandRoomPreview): void {
    const p = this.placing;
    if (!p || p.room.id !== msg.roomId || p.looks) return;
    p.looks = msg;
    this.modelRoom(p);
  }

  /** Built turned, tile by tile like the server does it, so it shows exactly what will be placed. */
  private modelRoom(p: Placing): void {
    if (!p.looks) return;
    const turn = (x: number, z: number): [number, number] => {
      const { dx, dz } = rotateDesignOffset(x, z, p.room.w, p.room.h, p.yaw);
      return [dx, dz];
    };
    p.model = this.o.game.makeRoomModel(
      p.looks.blocks.map(([x, z, level, was]) => {
        const props = rotateObstacleProps(was, p.yaw);
        if (!props.gate) return [...turn(x, z), level, props];
        const [exitX, exitZ] = turn(props.gate.exitX, props.gate.exitZ);
        return [...turn(x, z), level, { ...props, gate: { ...props.gate, exitX, exitZ } }];
      }),
      p.looks.floor.map(([x, z, rgb]) => [...turn(x, z), rgb])
    );
  }

  private turnRoom(clockwise: boolean): void {
    const p = this.placing;
    if (!p || p.sent) return;
    p.yaw = (p.yaw + (clockwise ? 3 : 1)) % 4;
    this.modelRoom(p);
    this.aim();
  }

  private fits(w: number, h: number): boolean {
    return this.mine().some((z) => fitRoom(z.parts, w, h) !== null);
  }

  private drawPlacing(p: Placing): void {
    // The first spot, picked for the player, may be far away. After that the room follows the pointer.
    const { at, room } = p;
    const { w, d } = rotatedFootprint(room.w, room.h, p.yaw);
    p.spot = aimRoom(this.mine(), at, w, d, p.moved ? undefined : Infinity);
    const { area, ok } = p.spot;
    this.scene.setGhost({ area, tiles: ok ? rectTiles(area) : [], paths: [], label: "" });
    this.scene.setRoom(p.model, { x: area.minX, z: area.minZ }, ok);
    this.o.game.hideBlocksIn(ok && p.model ? area : null);
  }

  private place(): void {
    const p = this.placing;
    if (!p || !p.spot.ok || !p.model || p.sent) return;
    p.sent = true;
    p.pinned = true;
    this.send({ type: "landPlaceRoom", roomId: p.room.id, x: p.spot.area.minX, z: p.spot.area.minZ, yaw: p.yaw });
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

  private payLater(later: boolean): void {
    if (!this.paying) return;
    this.paying.away = later;
    this.refresh();
  }

  // ------------------------------------------------------------------ hud

  /** Something else opened. Land that is being paid for stays reserved. */
  private leave(): void {
    if (this.paying) this.paying.away = true;
    this.choosingRoom = false;
    this.setPlacing(null);
    this.setBuying(null);
  }

  private refresh(): void {
    if (!this.active) return;
    const zone = this.here();
    const mine = zone !== null && this.isMine(zone);
    this.o.offerRooms(this.mine().length > 0 ? () => this.chooseRoom() : null);
    const view: LandHudView = {
      zone: zone ? { mine } : null,
      ownsLand: this.mine().length > 0,
      selling: this.selling,
      goldGifts: this.giftGold !== null,
      places: this.choosingPlace ? this.places() : null,
      visitors: this.visitors,
      rooms: this.choosingRoom
        ? this.rooms.map((r) => ({ ...r, fits: this.fits(r.w, r.h) || this.fits(r.h, r.w) }))
        : null,
      placing: null,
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
      };
    } else if (this.paying) {
      const { order, state, away } = this.paying;
      view.paying = { tiles: order.tiles, price: nimText(Number(order.amountLuna)), state, test: order.test, away };
    }
    if (this.placing) {
      const { room, spot, pinned, model, sent } = this.placing;
      view.placing = {
        name: room.name,
        w: rectWidth(spot.area),
        h: rectDepth(spot.area),
        ok: spot.ok,
        replaces: spot.ok ? this.o.game.countBlocksIn(spot.area) : 0,
        pinned,
        busy: sent || model === null,
        offScreen: this.offScreen,
      };
    }
    this.hud.render(view);
  }
}
