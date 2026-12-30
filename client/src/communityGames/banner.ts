/**
 * The banners of games with a world of their own, as they stand in a room. Behind the frame is a picture
 * of the game that moves, like the surface of water: whoever jumps in makes rings in it. In the picture are
 * the people who play right now. `banner.webp` of the addon holds 16 pictures, four in a row. Games of the
 * Experience Hall have theirs in `hallBanners.ts`.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GAME_BANNER_BAR as BAR } from "../game/billboardVisual.js";
import type { Game } from "../game/Game.js";
import { loadIdenticonTexture } from "../game/identiconTexture.js";
import type { BannerGame } from "./hallBanners.js";
import type { Seen } from "./passage.js";
import { pointsText, type AwayHop, type PlaceBoard } from "./types.js";

/** Tiles. The picture is 4 to 3, as in `banner.webp`; the frame lies around it. */
const W = 4 - 2 * BAR;
const H = (W * 3) / 4;
/** From the middle of the tiles below it, in front or behind. */
export const NEAR_TILES = 3.2;
/** Between two banners, as close to one as to the other, somebody means the one they see from the front. */
const BEHIND_TILES = 0.5;
/** So high above the floor they go through the picture. */
const HIT_HIGH = 1.3;
const COLS = 4;
const PICTURES = 16;
/** Rings can be seen for so long. */
const WAVES_MS = 3600;
const FACES = 8;
const FACE = 0.6;
/** Of the height of the picture: people of games without a floor of their own. */
const FLOOR = 0.9;
/** Text is drawn on this many pixels, once each time it changes. */
const TEXT_W = 768;
const TEXT_H = 576;

const VERTEX = `
uniform vec2 uHit; uniform float uSince; uniform float uNear; uniform float uTime;
varying vec2 vUv; varying vec2 vSlope;
const vec2 HALF = vec2(${(W / 2).toFixed(4)}, ${(H / 2).toFixed(4)});
float wave(vec2 p) {
  float d = distance(p, uHit);
  float reached = smoothstep(0., .35, uSince * 8. - d);
  float rings = .24 * sin(d * 8. - uSince * 17.) * exp(-uSince * 1.1) * exp(-d * .22) * reached;
  float swell = .028 * uNear * (sin(p.x * 2.4 + uTime * 2.2) + sin(p.y * 3.1 - uTime * 1.8 + p.x * 1.3));
  vec2 edge = smoothstep(vec2(0.), vec2(.42), HALF - abs(p));
  return (rings + swell) * edge.x * edge.y;
}
void main() {
  vUv = uv;
  vec3 at = position;
  float z = wave(at.xy);
  vSlope = vec2(wave(at.xy + vec2(.05, 0.)) - z, wave(at.xy + vec2(0., .05)) - z) / .05;
  at.z += z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
}`;

const FRAGMENT = `
uniform sampler2D uSheet; uniform sampler2D uText; uniform float uPicture; uniform float uThere; uniform float uNear; uniform float uOpacity;
varying vec2 vUv; varying vec2 vSlope;
void main() {
  // Text and picture are the right way round from behind too.
  vec2 at = vec2(gl_FrontFacing ? vUv.x : 1. - vUv.x, vUv.y);
  vec2 slope = gl_FrontFacing ? vSlope : vec2(-vSlope.x, vSlope.y);
  at = clamp(at - slope * .06, .004, .996);
  vec2 cell = vec2(mod(uPicture, ${COLS}.), ${COLS - 1}. - floor(uPicture / ${COLS}.));
  vec3 color = mix(vec3(.018, .02, .06), texture2D(uSheet, (cell + at) / ${COLS}.).rgb, uThere);
  vec4 text = texture2D(uText, at);
  color = mix(color, text.rgb, text.a);
  float light = dot(slope, vec2(-.55, .8));
  color *= 1. + clamp(light, -1., 1.) * .38 + uNear * .06;
  color += vec3(1., .93, .75) * smoothstep(.8, 1.9, light) * .22;
  gl_FragColor = vec4(color, uOpacity);
  #include <colorspace_fragment>
}`;

type Face = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; slot: number; start: number; ms: number; height: number; turns: number; squash: number };
type Banner = {
  id: string;
  gameId: string;
  root: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  text: THREE.CanvasTexture;
  faces: Map<string, Face>;
  hitAt: number;
  near: number;
  sheetUrl: string;
  written: string;
  picture: number;
};
type Sheet = { texture: THREE.Texture | null; users: number };

/** How high a jump looks in the picture: as high as it is for the low ones, and all of it for the best. */
export const hopShare = (height: number): number => Math.sqrt(Math.min(1, Math.max(0, height)));
/** From the middle to both sides. */
export const slotX = (slot: number): number => (slot % 2 ? -1 : 1) * Math.ceil(slot / 2) * 0.44;

/** Four bars, with a thin light one inside. */
function frameMesh(): THREE.Mesh {
  const bar = (w: number, h: number, d: number, x: number, y: number, color: number): THREE.BufferGeometry => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, 0);
    const c = new THREE.Color(color);
    g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position!.count * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
    return g;
  };
  const [gold, pale, dark] = [0xe3a01f, 0xffd77a, 0x8a5414];
  const [x, y] = [W / 2 + BAR / 2, H / 2 + BAR / 2];
  const lip = 0.045;
  const parts = [
    bar(W + 2 * BAR, BAR, 0.24, 0, y, gold),
    bar(W + 2 * BAR, BAR, 0.24, 0, -y, gold),
    bar(BAR, H, 0.24, -x, 0, gold),
    bar(BAR, H, 0.24, x, 0, gold),
    ...[-1, 1].flatMap((s) => [bar(W, lip, 0.3, 0, s * (H / 2 + lip / 2), pale), bar(lip, H + 2 * lip, 0.3, s * (W / 2 + lip / 2), 0, pale)]),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bar(BAR * 1.5, BAR * 1.5, 0.34, a * x, b * y, dark))),
  ];
  const all = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return new THREE.Mesh(all, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.12, emissive: 0x4a3208 }));
}

export type GameBannersOptions = {
  game: Game;
  entry: (gameId: string) => BannerGame | undefined;
  /** This player can go in there. */
  playable: (gameId: string) => boolean;
  title: (gameId: string) => string;
  picture: (address: string) => Promise<string>;
};

export class GameBanners {
  private readonly all = new Map<string, Banner>();
  private readonly sheets = new Map<string, Sheet>();
  private boards: PlaceBoard[] = [];
  private readonly nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly view = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly small = new Map<string, HTMLImageElement>();
  private stop: (() => void) | null = null;
  private sweeping: ReturnType<typeof setTimeout> | undefined;
  /** A leap that is on its way when the room draws its billboards anew keeps its rings. */
  private readonly hits = new Map<string, { at: number; x: number; y: number }>();

  constructor(private readonly o: GameBannersOptions) {
    this.nothing.needsUpdate = true;
  }

  /** `root` is a billboard with an empty face. Returns what to do when it goes. */
  mount(id: string, gameId: string, root: THREE.Group): () => void {
    const mesh = root.userData["billboardMesh"] as THREE.Mesh;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    mesh.geometry = new THREE.PlaneGeometry(W, H, 44, 33);
    const canvas = document.createElement("canvas");
    canvas.width = TEXT_W;
    canvas.height = TEXT_H;
    const text = new THREE.CanvasTexture(canvas);
    text.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: THREE.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      uniforms: {
        uHit: { value: new THREE.Vector2() },
        uSince: { value: 1000 },
        uNear: { value: 0 },
        uTime: { value: 0 },
        uSheet: { value: this.nothing },
        uText: { value: text },
        uPicture: { value: 0 },
        uThere: { value: 0 },
        uOpacity: { value: 1 },
      },
    });
    mesh.material = material;
    mesh.onBeforeRender = () => void (material.uniforms.uOpacity!.value = material.opacity);
    const frame = frameMesh();
    mesh.add(frame);
    root.userData["billboardMat"] = material;
    root.userData["billboardPreview"] = text;
    const b: Banner = { id, gameId, root, mesh, material, text, faces: new Map(), hitAt: -Infinity, near: 0, sheetUrl: "", written: "", picture: -1 };
    const hit = this.hits.get(id);
    if (hit) {
      b.hitAt = hit.at;
      material.uniforms.uHit!.value.set(hit.x, hit.y);
    }
    this.all.set(id, b);
    this.dress(b);
    this.stop ??= this.o.game.addFrameHook((dt, now) => this.update(dt, now));
    return () => {
      if (this.all.get(id) === b) this.all.delete(id);
      for (const address of [...b.faces.keys()]) this.dropFace(b, address);
      this.useSheet(b, "");
      text.dispose();
      if (this.all.size === 0) {
        this.stop?.();
        this.stop = null;
      }
    };
  }

  /** The list of games changed, or who plays them. */
  sync(boards?: PlaceBoard[]): void {
    if (boards) this.boards = boards;
    for (const b of this.all.values()) this.dress(b);
    this.o.game.requestRenderFor(300);
  }

  private dress(b: Banner): void {
    const addon = this.o.entry(b.gameId);
    this.useSheet(b, addon?.sheet ?? "");
    const board = addon && this.boards.find((x) => x.addonId === b.gameId);
    const people = (board?.people ?? []).slice(0, FACES);
    for (const address of [...b.faces.keys()]) if (!people.some((p) => p.address === address)) this.dropFace(b, address);
    for (const p of people) if (!b.faces.has(p.address)) this.addFace(b, p.address);
    this.write(b, addon, board);
  }

  // ---- the picture -------------------------------------------------------------------------------

  private useSheet(b: Banner, url: string): void {
    if (b.sheetUrl === url) return;
    const before = this.sheets.get(b.sheetUrl);
    if (before) before.users--;
    b.sheetUrl = url;
    b.material.uniforms.uThere!.value = 0;
    b.material.uniforms.uSheet!.value = this.nothing;
    clearTimeout(this.sweeping);
    // A room draws all of its billboards anew when one of them changes.
    this.sweeping = setTimeout(() => this.sweep(), 3000);
    if (!url) return;
    let sheet = this.sheets.get(url);
    if (!sheet) {
      sheet = { texture: null, users: 0 };
      this.sheets.set(url, sheet);
      const mine = sheet;
      new THREE.TextureLoader().load(url, (texture: THREE.Texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        if (this.sheets.get(url) !== mine) return texture.dispose();
        mine.texture = texture;
        for (const x of this.all.values()) if (x.sheetUrl === url) this.showSheet(x, texture);
      });
    }
    sheet.users++;
    if (sheet.texture) this.showSheet(b, sheet.texture);
  }

  private showSheet(b: Banner, texture: THREE.Texture): void {
    b.material.uniforms.uSheet!.value = texture;
    b.material.uniforms.uThere!.value = 1;
    this.o.game.requestRenderFor(100);
  }

  private sweep(): void {
    for (const [url, s] of this.sheets) {
      if (s.users > 0) continue;
      s.texture?.dispose();
      this.sheets.delete(url);
    }
  }

  /** What the game is called, and the mark to beat in each way to play it. */
  private write(b: Banner, addon: BannerGame | undefined, board: PlaceBoard | undefined): void {
    const title = addon ? this.o.title(b.gameId) : "";
    const best = (board?.best ?? []).map((m) => ({ points: pointsText(m.points, addon), face: this.smallFace(m.address, b), address: m.address }));
    const more = Math.max(0, (board?.people.length ?? 0) - FACES);
    const sig = JSON.stringify([title, addon?.icon, best.map((m) => [m.points, m.address, !!m.face]), more]);
    if (sig === b.written) return;
    b.written = sig;
    // Not by an empty canvas: Chromium now and then keeps what was on it when it is only cleared.
    b.material.uniforms.uText!.value = addon ? b.text : this.nothing;
    const g = (b.text.image as HTMLCanvasElement).getContext("2d")!;
    g.clearRect(0, 0, TEXT_W, TEXT_H);
    if (addon) {
      g.textBaseline = "middle";
      // Large: a banner is seen from far away.
      const pill = (y: number, w: number, h: number): void => {
        g.fillStyle = "rgba(9, 11, 30, .74)";
        g.beginPath();
        g.roundRect(18, y, w, h, h / 2);
        g.fill();
      };
      let px = 76;
      const most = TEXT_W - 36 - 150;
      do g.font = `800 ${px}px ${FONT}`;
      while (g.measureText(title).width > most && (px -= 3) > 34);
      pill(18, Math.min(most, g.measureText(title).width) + 146, 112);
      g.fillStyle = "#fff";
      g.fillText(title, 130, 78, most);
      g.font = `68px ${FONT}`;
      g.fillText(addon.icon, 38, 78);
      best.forEach(({ points, face }, i) => {
        const y = 142 + i * 98;
        g.font = `800 62px ${FONT}`;
        pill(y, g.measureText(points).width + 212, 88);
        star(g, 66, y + 44, 28);
        if (face) g.drawImage(face, 102, y + 9, 70, 70);
        g.fillStyle = "#ffe19a";
        g.fillText(points, 184, y + 47);
      });
      if (more) {
        g.font = `800 58px ${FONT}`;
        g.fillStyle = "#fff";
        g.fillText(`+${more}`, TEXT_W - 130, TEXT_H * (addon.banner?.floor ?? FLOOR) - 50);
      }
    }
    b.text.needsUpdate = true;
    this.o.game.requestRenderFor(100);
  }

  private smallFace(address: string, b: Banner): HTMLImageElement | null {
    const known = this.small.get(address);
    if (known) return known.complete && known.naturalWidth > 0 ? known : null;
    const img = new Image();
    this.small.set(address, img);
    if (this.small.size > 40) this.small.delete(this.small.keys().next().value!);
    img.onload = () => this.all.get(b.id) && this.sync();
    void this.o.picture(address).then((url) => (img.src = url), () => {});
    return null;
  }

  // ---- the people in it --------------------------------------------------------------------------

  private addFace(b: Banner, address: string): void {
    const taken = new Set([...b.faces.values()].map((f) => f.slot));
    let slot = 0;
    while (taken.has(slot)) slot++;
    const material = new THREE.MeshBasicMaterial({ color: 0x8899aa, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.renderOrder = -19;
    void loadIdenticonTexture(address, material).then(
      (texture) => {
        material.map = texture;
        material.color.setHex(0xffffff);
        material.needsUpdate = true;
        this.o.game.requestRenderFor(100);
      },
      () => {}
    );
    b.mesh.add(mesh);
    b.faces.set(address, { mesh, slot, start: 0, ms: 0, height: 0, turns: 0, squash: 0 });
  }

  private dropFace(b: Banner, address: string): void {
    const f = b.faces.get(address);
    if (!f) return;
    b.faces.delete(address);
    b.mesh.remove(f.mesh);
    f.mesh.geometry.dispose();
    f.mesh.material.dispose();
  }

  /** Somebody in a game has just been thrown up. */
  hop(h: AwayHop): void {
    for (const b of this.all.values()) {
      const f = b.faces.get(h.address);
      if (!f) continue;
      Object.assign(f, { start: performance.now(), ms: h.ms, height: hopShare(h.height), turns: h.turns, squash: 1 });
      if (this.inView(b)) this.o.game.requestRenderFor(h.ms + 300);
    }
  }

  // ---- in the room -------------------------------------------------------------------------------

  private inView(b: Banner): boolean {
    const camera = this.o.game.overlayView().camera as THREE.Camera;
    this.view.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return this.view.intersectsObject(b.mesh);
  }

  private update(dt: number, now: number): boolean {
    const self = this.o.game.getSelfPosition();
    const camera = this.o.game.overlayView().camera as THREE.Camera;
    const stands = this.at(self)?.id;
    let soon = false;
    for (const b of this.all.values()) {
      if (!this.inView(b)) continue;
      const u = b.material.uniforms;
      const addon = this.o.entry(b.gameId);
      const near = b.id === stands ? 1 : 0;
      b.near += (near - b.near) * (1 - Math.exp(-dt * 6));
      if (b.near < 0.004) b.near = 0;
      u.uNear!.value = this.calm ? 0 : b.near;
      u.uTime!.value = (now / 1000) % 1000;
      const since = now - b.hitAt;
      u.uSince!.value = this.calm || since > WAVES_MS ? 1000 : since / 1000;
      const picture = this.calm ? 0 : Math.floor((now / 1000) * (addon?.banner?.fps ?? 6)) % PICTURES;
      if (picture !== b.picture) {
        b.picture = u.uPicture!.value = picture;
        // The picture moves only a few times in a second, and the room only has to be drawn as often.
        this.o.game.requestRenderFor(0);
      }
      const behind = b.mesh.worldToLocal(camera.position.clone()).z < 0 ? -1 : 1;
      let hops = false;
      for (const f of b.faces.values()) hops = this.pose(f, addon, behind, dt, now) || hops;
      soon = soon || hops || (!this.calm && b.near > 0) || since < WAVES_MS;
    }
    return soon;
  }

  private pose(f: Face, addon: BannerGame | undefined, behind: number, dt: number, now: number): boolean {
    const floor = H / 2 - H * (addon?.banner?.floor ?? FLOOR);
    const room = H / 2 - 0.2 - floor - FACE;
    const k = f.ms > 0 ? (now - f.start) / f.ms : 1;
    const up = k < 1 ? 4 * k * (1 - k) * f.height * room : 0;
    f.squash = Math.max(0, f.squash - dt * 5);
    const q = this.calm ? 0 : f.squash * 0.25;
    // Seen from behind, left is on the other side.
    f.mesh.position.set(behind * slotX(f.slot), floor + FACE * (0.5 - q / 2) + (this.calm ? Math.min(up, 0.3) : up), behind * 0.05);
    f.mesh.scale.set(behind * FACE * (1 + q), FACE * (1 - q), 1);
    f.mesh.rotation.z = this.calm || k >= 1 ? 0 : -behind * Math.min(1, k / 0.85) * Math.min(4, f.turns) * Math.PI * 2;
    return k < 1 || f.squash > 0;
  }

  /** From the tiles below it, and from which side. */
  private distance(b: Banner, at: { x: number; y: number; z: number }): { tiles: number; behind: boolean } {
    if (Math.abs(at.y - (b.root.position.y - H / 2 - BAR)) > 1.2) return { tiles: Infinity, behind: false };
    const p = b.mesh.worldToLocal(new THREE.Vector3(at.x, b.root.position.y, at.z));
    return { tiles: Math.hypot(Math.max(0, Math.abs(p.x) - 1.5), p.z), behind: p.z < 0 };
  }

  /** The banner this player stands at, with a game behind it that can be played. `only`: whether it is this one, also with another one closer. */
  at(self: { x: number; y: number; z: number } | null, only?: string): { id: string; gameId: string } | null {
    if (!self) return null;
    let best: { id: string; gameId: string } | null = null;
    let far = Infinity;
    for (const b of this.all.values()) {
      if ((only !== undefined && b.id !== only) || !this.o.entry(b.gameId) || !this.o.playable(b.gameId)) continue;
      const { tiles, behind } = this.distance(b, self);
      const d = tiles + (behind ? BEHIND_TILES : 0);
      if (tiles > NEAR_TILES || d > far) continue;
      far = d;
      best = { id: b.id, gameId: b.gameId };
    }
    return best;
  }

  /** The picture that is on it now. */
  seen(id: string): Seen | null {
    const b = this.all.get(id);
    const image = b && (b.material.uniforms.uSheet!.value as THREE.Texture).image as HTMLImageElement | undefined;
    if (!image?.naturalWidth) return null;
    const [width, height, i] = [image.naturalWidth / COLS, image.naturalHeight / COLS, Math.max(0, b!.picture)];
    return { image, x: (i % COLS) * width, y: Math.floor(i / COLS) * height, width, height };
  }

  gameOf(id: string): string {
    return this.all.get(id)?.gameId ?? "";
  }

  /** Where somebody who stands there goes into the picture. */
  entry(id: string, from: { x: number; z: number } | null): THREE.Vector3 | null {
    const b = this.all.get(id);
    if (!b) return null;
    b.mesh.updateWorldMatrix(true, false);
    const p = from ? b.mesh.worldToLocal(new THREE.Vector3(from.x, b.root.position.y, from.z)) : new THREE.Vector3();
    const side = W / 2 - 0.7;
    p.set(Math.max(-side, Math.min(side, p.x)), HIT_HIGH - b.root.position.y, 0);
    return b.mesh.localToWorld(p);
  }

  /** Rings, from this point on. */
  hit(id: string, at: THREE.Vector3): void {
    const b = this.all.get(id);
    if (!b) return;
    const p = b.mesh.worldToLocal(at.clone());
    b.hitAt = performance.now();
    b.material.uniforms.uHit!.value.set(p.x, p.y);
    this.hits.clear();
    this.hits.set(id, { at: b.hitAt, x: p.x, y: p.y });
    this.o.game.requestRenderFor(WAVES_MS);
  }

  dispose(): void {
    clearTimeout(this.sweeping);
    this.stop?.();
    this.stop = null;
    for (const s of this.sheets.values()) s.texture?.dispose();
    this.sheets.clear();
    this.nothing.dispose();
  }
}

const FONT = `"Mulish", "Muli", system-ui, sans-serif`;

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = "#f6ae2d";
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const far = i % 2 ? r * 0.46 : r;
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.closePath();
  g.fill();
}
