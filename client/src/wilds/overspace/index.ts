/**
 * The Overspace on screen: an island in the style of the zone you fell in, the portal that is the way
 * out, the place where you fell below it, the players and the words. The room itself (floor, walking, chat,
 * other players) is an ordinary room of the game; the server says who is there and when somebody leaves.
 */
import * as THREE from "three";
import type { Game } from "../../game/Game.js";
import { loadIdenticonTexture } from "../../game/identiconTexture.js";
import type { GameSound } from "../../sound/index.js";
import { isMobilePortraitDocument } from "../../ui/pseudoFullscreen.js";
import { FallIsland } from "./fallIsland.js";
import { BUZZ, buzz, rattle } from "./haptics.js";
import { boxMesh, disposeTree, inView, SkyBackdrop, smooth } from "./kit.js";
import { CLIMB, LAUNCH } from "./launch.js";
import { ISLAND, onIsland, PORTAL } from "./layout.js";
import { overspaceLook, type LookScene, type OverspaceLook, type OverspaceLookId } from "./looks/index.js";
import { Recap } from "./recap.js";
import { Landing, Rider, type RiderCues } from "./rider.js";
import { Sheet } from "./sheet.js";
import { forgetKnockout, keepKnockout, recallKnockout } from "./saved.js";
import { Step } from "./step.js";
import { hasLost, type Knockout } from "./story.js";
import { IDLE_POSE, Portal } from "./portal.js";
import { setSystemBar } from "./systemBar.js";
import { ARRIVAL, CameraNudge, compose, viewMiddle, viewSize } from "./view.js";
import { ZONE_LOOKS } from "./zones.js";

export type OverspaceOpts = {
  game: Game;
  selfAddress(): string;
  sound: Pick<GameSound, "portalPull" | "portalPop" | "landed">;
  /** The game picture on the page. */
  frame(): DOMRect;
  /** Close the view (see ../veil.ts). */
  close(color: string, ms: number): void;
  /** Walk to a tile. */
  walkTo(x: number, z: number): void;
  /** Ask the server for the way out. */
  leave(): void;
};

/** What the bar takes of the lower edge of the picture, in pixels. */
const BAR_PX = 56;
/** The place where you fell lies far below: it moves less than the island when you walk. */
const FAR = 0.6;
const cssColor = (rgb: number): string => `#${rgb.toString(16).padStart(6, "0")}`;

const calm = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

export class Overspace {
  private active = false;
  private look: OverspaceLook = overspaceLook(0, 0);
  private knockout: Knockout | null = null;
  /** Everything of the look but the sky; goes with the room if it warps away. */
  private world: THREE.Group | null = null;
  private scene: LookScene | null = null;
  private sky: SkyBackdrop | null = null;
  private portal: Portal | null = null;
  private step: Step | null = null;
  private fall: FallIsland | null = null;
  private recap: Recap | null = null;
  private sheet: Sheet | null = null;
  private readonly nudge: CameraNudge;
  /** Pixels of the lower edge the view leaves free: moves along with the sheet. */
  private coverPx = 0;
  /** Where the player came to. */
  private cameToAt: { x: number; z: number } | null = null;
  private readonly riders = new Map<string, Rider>();
  private landing: Landing | null = null;
  private unhook: (() => void) | null = null;
  private keep: ReadonlySet<THREE.Texture> = new Set();

  constructor(private readonly o: OverspaceOpts) {
    this.nudge = new CameraNudge(o.game.camera);
  }

  isActive(): boolean {
    return this.active;
  }

  /** What to tell on arrival. Call before {@link enter}. */
  remember(k: Knockout): void {
    this.knockout = k;
    keepKnockout(this.o.selfAddress(), k);
  }

  /** In another room: that knockout is behind you. Not on unload, see ./saved.ts. */
  forget(): void {
    this.knockout = null;
    forgetKnockout();
  }

  /** On the welcome, before the game takes the room. */
  enter(lookId: OverspaceLookId): void {
    if (this.active) return; // the same island after a reconnect
    this.active = true;
    this.coverPx = 0;
    this.cameToAt = null;
    // After a reload the page has forgotten, but it wrote it down.
    this.knockout ??= recallKnockout(this.o.selfAddress());
    this.look = overspaceLook(lookId, this.zone());
    this.build();
    this.recap = new Recap(this.knockout, () => this.o.frame());
    this.sheet = new Sheet(this.knockout, { walk: () => this.o.walkTo(PORTAL.x, PORTAL.z), leave: () => this.o.leave() });
    this.hook();
  }

  /** The island comes into view. */
  shown(): void {
    if (this.active) setSystemBar(cssColor(this.look.sky.top));
    this.recap?.show();
    this.landing?.start(performance.now());
    this.o.game.requestRenderFor(3000);
  }

  /** On the way to another room. `veiled`: nobody can see it go. */
  exit(veiled: boolean): void {
    if (!this.active) return;
    this.active = false;
    const own = this.riders.get(this.o.selfAddress());
    // Only those who left by the portal come down out of the sky.
    if (own && veiled) {
      this.landing?.dispose();
      this.landing = new Landing(this.o.game, this.o.selfAddress(), this.look.portal.light, calm(), () => {
        this.o.sound.landed();
        buzz(BUZZ.landed);
      });
    }
    for (const r of this.riders.values()) r.dispose();
    this.riders.clear();
    this.nudge.undo();
    this.recap?.dispose();
    this.recap = null;
    this.sheet?.dispose();
    this.sheet = null;
    setSystemBar(null);
    this.tearDown(!veiled);
    if (!this.landing) this.unhookFrame();
  }

  /** Try another look on the spot. */
  setLook(id: OverspaceLookId): void {
    if (!this.active) return;
    this.look = overspaceLook(id, this.zone());
    this.tearDown(false);
    this.build();
  }

  relabel(): void {
    this.recap?.relabel();
    this.sheet?.relabel();
  }

  /** The local player can ask to leave: under the portal, and not on the way already. */
  canLeave(): boolean {
    if (!this.active || this.riders.size > 0) return false;
    const p = this.o.game.getSelfPosition();
    return !!p && Math.round(p.x) === PORTAL.x && Math.round(p.z) === PORTAL.z;
  }

  isLeaving(): boolean {
    return this.riders.has(this.o.selfAddress());
  }

  /** On the way down out of the sky, not on the ground yet. */
  isFalling(): boolean {
    return this.landing !== null && !this.landing.touched;
  }

  /** Somebody is in the portal and will be gone after `ms`. */
  ascend(address: string, ms: number): void {
    if (!this.active) return;
    this.riders.get(address)?.dispose();
    const own = address === this.o.selfAddress();
    const cues: RiderCues = {
      caught: () => {
        this.o.sound.portalPull(0.3);
        if (own) buzz(BUZZ.caught);
      },
      pull: (force, length) => {
        this.o.sound.portalPull(force);
        if (own) buzz(rattle(force, length));
      },
      pop: () => {
        this.o.sound.portalPop();
        if (own) buzz(BUZZ.pop);
      },
    };
    const quiet = calm();
    this.riders.set(address, new Rider(this.o.game, address, own, performance.now(), ms, PORTAL, this.look, quiet, quiet ? null : cues));
    if (own) {
      this.recap?.leave();
      this.sheet?.leave();
      // By the clock, not by frames: a tab in the background draws none.
      const from = ms * LAUNCH.veil;
      setTimeout(() => {
        if (!this.active || !this.isLeaving()) return;
        this.o.close(this.look.ceiling, ms * 0.075);
        setSystemBar(this.look.ceiling);
      }, from);
    }
    this.o.game.requestRenderFor(ms);
  }

  /** The player left the game. */
  dispose(): void {
    this.exit(true);
    this.landing?.dispose();
    this.landing = null;
    this.unhookFrame();
  }

  // ---------------------------------------------------------------- inside

  /** The zone they fell in (1..6); 0 when that is lost. */
  private zone(): number {
    return this.knockout?.zoneIndex ?? 0;
  }

  private build(): void {
    const { game } = this.o;
    const face = loadIdenticonTexture(this.o.selfAddress()).then(
      (t) => {
        this.keep = new Set([t]);
        return t as THREE.Texture;
      },
      () => null
    );
    this.world = new THREE.Group();
    // Laid over the plain floor of the room, and past its edge so that its sides are covered too.
    const ground = boxMesh(
      ISLAND.map(({ x, z }) => {
        const [dx, dz] = [onIsland(x + 1, z) ? 0 : 0.03, onIsland(x, z + 1) ? 0 : 0.03];
        return { at: [x + dx / 2, -0.53, z + dz / 2], size: [1 + dx, 0.546, 1 + dz], color: this.look.floor(x, z) };
      })
    );
    this.scene = this.look.build({ enemy: this.knockout?.enemy ?? null, zoneIndex: this.zone(), face, calm: calm() });
    this.portal = new Portal(this.look.portal);
    this.portal.group.position.set(PORTAL.x, 0, PORTAL.z);
    this.step = new Step(this.look.portal);
    this.step.group.position.set(PORTAL.x, 0, PORTAL.z);
    this.world.add(ground, this.scene.root, this.portal.group, this.step.group);
    const spot = this.knockout?.spot;
    if (spot && spot.tiles.length > 0) {
      this.fall = new FallIsland(spot, {
        ...this.look.fall,
        soil: ZONE_LOOKS[(this.knockout?.zoneIndex ?? 1) - 1]?.soil ?? 0x5a4a3a,
        face,
        avatar: game.avatarIdenticonDiameter(),
        bag: hasLost(this.knockout),
        calm: calm(),
      });
      this.world.add(this.fall.root);
    }
    this.sky = new SkyBackdrop(this.look.sky);
    game.scene.add(this.world, this.sky.mesh);
    game.requestRenderFor(500);
  }

  private tearDown(warping: boolean): void {
    const { world, keep } = this;
    this.sky?.dispose();
    this.sky = null;
    this.world = null;
    this.scene = null;
    this.portal = null;
    this.step = null;
    this.fall = null;
    if (!world) return;
    const dispose = (): void => disposeTree(world, keep);
    if (warping) this.o.game.leaveToRoomWarp(world, dispose);
    else dispose();
  }

  private hook(): void {
    this.unhook ??= this.o.game.addFrameHook((dt) => this.frame(Math.min(dt, 0.1)), { afterCamera: true });
  }

  private unhookFrame(): void {
    this.unhook?.();
    this.unhook = null;
  }

  private frame(dt: number): boolean {
    const now = performance.now();
    if (this.landing && !this.landing.update(now, dt)) {
      this.landing.dispose();
      this.landing = null;
      if (!this.active) this.unhookFrame();
    }
    if (!this.active || !this.scene || !this.portal) return this.landing !== null;
    const { game } = this.o;
    const own = this.riders.get(this.o.selfAddress());
    for (const [address, r] of this.riders) {
      // Another player is gone once their time is up; your own ride ends with the new room.
      if (!r.own && r.progress(now) >= 1) {
        r.dispose();
        this.riders.delete(address);
      }
    }
    const rider = own ?? this.riders.values().next().value ?? null;
    const quiet = calm();
    for (const r of this.riders.values()) r.update(now, dt, this.portal);
    const pose = rider?.pose ?? IDLE_POSE;
    this.portal.update(now, dt, pose, quiet);
    this.step?.update(now, dt, pose, this.canLeave(), quiet);
    const climb = own?.pose.climb ?? 0;
    const upright = isMobilePortraitDocument();
    this.frameView(now, dt, upright, own ?? null);
    const self = game.getSelfPosition();
    this.scene.update({ nowMs: now, dtSec: dt, camera: game.camera, self, climb });
    this.sky?.update(now, climb / CLIMB);
    this.recap?.place(upright);
    this.sheet?.update(upright, this.recap?.isSettled() === true, this.canLeave());
    // Off for a walk: enough read, more to see.
    if (self) {
      this.cameToAt ??= { x: self.x, z: self.z };
      if (Math.hypot(self.x - this.cameToAt.x, self.z - this.cameToAt.z) > 1) this.sheet?.shrink();
    }
    return true;
  }

  /** Point the view so that both islands are in it, and carry it along on the ride. */
  private frameView(now: number, dt: number, upright: boolean, own: Rider | null): void {
    const { camera } = this.o.game;
    this.nudge.undo();
    const { halfW, halfH } = viewSize(camera);
    const perPx = (halfH * 2) / Math.max(1, this.o.frame().height);
    this.coverPx += ((upright ? (this.sheet?.height() ?? 0) : BAR_PX) - this.coverPx) * Math.min(1, dt * 5);
    const c = compose(halfW, halfH, this.coverPx * perPx);
    const middle = viewMiddle(camera);
    if (this.fall) {
      this.fall.root.position.copy(
        inView(c.fall.right + FAR * (middle.right - ARRIVAL.right), c.fall.up + FAR * (middle.up - ARRIVAL.up), -12)
      );
      this.fall.root.scale.setScalar(c.half / this.fall.half);
      this.fall.update(now);
    }
    // On the way up there is nothing below to look at any more.
    const look = this.fall ? 1 - smooth((own?.pose.climb ?? 0) / 14) : 0;
    this.nudge.apply(inView(c.offset.right * look, c.offset.up * look, 0).add(own?.view ?? new THREE.Vector3()));
  }
}
