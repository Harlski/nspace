/**
 * The Overspace in the style of a zone: a piece of that zone, broken out and afloat in its own sky.
 * Same floor colours, same trees, rocks and crystals, and its water (or lava) runs over the edge.
 * This file holds what all of them share; the file of a zone says what stands there and what is in the air.
 */
import * as THREE from "three";
import { boxMesh, cloudBoxes, dice, glowDisc, inView, mix, nearness, shade, Swarm, tileDice, type Box, type SkyColors } from "../../kit.js";
import { ISLAND, onIsland, PORTAL, RIM, SCENERY, type Tile } from "../../layout.js";
import type { PortalColors } from "../../portal.js";
import { ZONE_LOOKS } from "../../zones.js";
import { clouds, farZones } from "../backdrop.js";
import type { LookFrame, OverspaceLook } from "../types.js";

/** `t` (milliseconds) and `dt` (seconds) run slower with reduced motion. */
export type WorldFrame = LookFrame & { t: number; dt: number };
export type Mover = (f: WorldFrame) => void;

export type Stage = {
  root: THREE.Group;
  rnd: () => number;
  /** Reduced motion. */
  calm: boolean;
};

export type Prop = {
  body: THREE.Object3D;
  scale?: number;
  /** Colour of the light at its foot, brighter when somebody is near. */
  glow?: number;
  /** `near` is 1 beside it and 0 from two tiles away. */
  react?(near: number, f: WorldFrame): void;
};

/** What stands on the scenery tiles, by where they are on screen. */
export type Props = { back: Prop; right: Prop; left: Prop; middle: Prop };

export type World = {
  /** 1..6 */
  zone: number;
  sky: SkyColors;
  ceiling: string;
  portal: PortalColors;
  clouds: { top: number; shade: number; wind?: number };
  streak: number;
  /** Glow behind the place where you fell, and the light on it. */
  halo: number;
  light?: number;
  /** What runs over the edge: its colour, the brightest in it, and how fast it goes. */
  stream: { color: number; bright: number; speed: number };
  props(stage: Stage): Props;
  /** Everything else: on the ground, under the edge, in the air. */
  dress(stage: Stage): Mover;
};

/** The one scenery tile that is not taken by a prop: at the front, where you see it run over the edge. */
const SPRING: Tile = { x: 1, z: 4 };
const PROP_TILES: Record<keyof Props, Tile> = { back: SCENERY[0]!, right: SCENERY[1]!, left: SCENERY[3]!, middle: SCENERY[4]! };

const same = (a: Tile, x: number, z: number): boolean => a.x === x && a.z === z;

export function worldLook(w: World): OverspaceLook {
  const zone = ZONE_LOOKS[w.zone - 1]!;
  return {
    sky: w.sky,
    ceiling: w.ceiling,
    portal: w.portal,
    flight: { cloud: w.clouds.top, cloudShade: w.clouds.shade, streak: w.streak },
    fall: { light: w.light ?? 0xffffff, halo: w.halo },
    // As the server lays the floor of a zone: banks beside the water, no two tiles quite alike.
    floor(x, z) {
      const wet = Math.max(Math.abs(x - SPRING.x), Math.abs(z - SPRING.z));
      return shade(wet === 0 ? w.stream.color : wet === 1 ? zone.bank : zone.floor, 0.92 + tileDice(x, z) * 0.16);
    },
    build(ctx) {
      const root = new THREE.Group();
      const rnd = dice(w.zone * 53);
      const stage: Stage = { root, rnd, calm: ctx.calm };
      root.add(boxMesh(underside(rnd, zone.soil)), boxMesh(cloudRing(rnd, w.clouds)));
      const drift = clouds(root, rnd, w.clouds.top, w.clouds.shade);
      const bob = farZones(root, w.zone, w.sky.bottom, 0.42);
      const movers: Mover[] = [
        (f) => drift(f.dt * (w.clouds.wind ?? 1)),
        (f) => bob(f.t),
        runOff(stage, w.stream),
        stand(stage, w.props(stage)),
        w.dress(stage),
      ];
      return {
        root,
        update(f) {
          const pace = ctx.calm ? 0.3 : 1;
          const frame: WorldFrame = { ...f, t: f.nowMs * pace, dt: f.dtSec * pace };
          for (const move of movers) move(frame);
        },
      };
    },
  };
}

/** Earth that narrows toward the bottom. */
function underside(rnd: () => number, soil: number): Box[] {
  const out: Box[] = [];
  for (const { x, z } of ISLAND) {
    const r = Math.hypot(x, z) / 5.2;
    const long = 0.7 + (1 - r) * 4 + rnd() * 0.9;
    // Nobody sees the inside.
    if (r >= 0.35) out.push({ at: [x, -0.5 - long, z], size: [1, long, 1], color: shade(soil, 0.75 + rnd() * 0.45) });
  }
  return out;
}

/** The clouds it floats on. */
function cloudRing(rnd: () => number, c: World["clouds"]): Box[] {
  const out: Box[] = [];
  for (const { x, z } of RIM) {
    if (rnd() > 0.62) continue;
    // They leave the run-off free.
    if (Math.hypot(x - SPRING.x, z - SPRING.z) < 1.5) continue;
    const down = 1.5 + rnd() * 1.3;
    const far = 1.08 + rnd() * 0.12;
    for (const b of cloudBoxes(rnd, 1.5 + rnd() * 1.1, c.top, mix(c.shade, c.top, 0.25))) {
      out.push({ ...b, at: [b.at[0] + x * far, b.at[1] - down, b.at[2] + z * far] });
    }
  }
  return out;
}

// ---------------------------------------------------------------- the stream

/** Streaks along the way it runs, light and dark. */
function streaks(color: number, bright: number): THREE.CanvasTexture {
  const [w, h] = [32, 64];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const css = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
  g.fillStyle = css(color);
  g.fillRect(0, 0, w, h);
  const rnd = dice(color);
  for (let i = 0; i < 42; i++) {
    const y = Math.floor(rnd() * h);
    const long = 8 + Math.floor(rnd() * 26);
    const x = Math.floor(rnd() * w);
    g.globalAlpha = 0.25 + rnd() * 0.5;
    g.fillStyle = css(rnd() < 0.6 ? mix(color, bright, 0.75) : shade(color, 0.7));
    // Runs on at the top where it leaves at the bottom.
    for (const at of [y, y - h]) g.fillRect(x, at, 1 + Math.floor(rnd() * 3), long);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

const DROP = 5.2;

/** Up out of the spring tile, across it and over the edge, thinner the further it falls. */
function runOff({ root }: Stage, s: World["stream"]): Mover {
  const map = streaks(s.color, s.bright);
  const edge = SPRING.z + 0.5;
  // The strip from the back of the tile to the end of the drop; v counts tiles.
  const line: [y: number, z: number, v: number, alpha: number, wide: number][] = [
    [0.03, edge - 1, 0, 1, 1],
    [0.03, edge - 0.02, 1, 1, 1],
    [-0.06, edge + 0.07, 1.12, 1, 0.98],
  ];
  for (let i = 1; i <= 10; i++) {
    const k = i / 10;
    line.push([-0.06 - k * DROP, edge + 0.07 + 0.22 * Math.sqrt(k), 1.12 + k * DROP, (1 - k) ** 1.2, 0.98 - 0.16 * k]);
  }
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  line.forEach(([y, z, v, alpha, wide], i) => {
    for (const side of [-0.5, 0.5]) {
      position.push(SPRING.x + side * wide, y, z);
      uv.push(side + 0.5, -v / 2);
      // Darker on the way down, as the side of a block is.
      const light = i < 2 ? 1 : 0.86;
      color.push(light, light, light, alpha);
    }
    const o = i * 2;
    if (i > 0) index.push(o - 2, o, o - 1, o - 1, o, o + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 4));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  root.add(mesh);

  // What breaks loose at the edge.
  const rnd = dice(s.bright);
  const drops = Array.from({ length: s.speed > 0 ? 12 : 0 }, () => ({ x: (rnd() - 0.5) * 0.9, k: rnd(), out: rnd() * 0.3, pace: 0.45 + rnd() * 0.3 }));
  const loose = drops.length > 0 ? new Swarm(new THREE.BoxGeometry(0.07, 0.11, 0.07), new THREE.MeshBasicMaterial({ color: s.bright }), drops.length) : null;
  if (loose) root.add(loose.mesh);
  return ({ dt }) => {
    map.offset.y = (map.offset.y + dt * s.speed * 0.5) % 1;
    drops.forEach((d, i) => {
      d.k = (d.k + dt * d.pace * s.speed) % 1;
      loose!.put(i, (o) => {
        o.position.set(SPRING.x + d.x, 0.1 * Math.sin(d.k * 9) * (1 - d.k) - 3.4 * d.k * d.k, edge + 0.12 + d.out * d.k * 1.6);
        o.scale.setScalar(1 - d.k);
      });
    });
    loose?.done();
  };
}

// ---------------------------------------------------------------- what stands there

function stand({ root }: Stage, props: Props): Mover {
  const all = (Object.keys(PROP_TILES) as (keyof Props)[]).map((where) => {
    const { body, scale = 1, glow, react } = props[where];
    const tile = PROP_TILES[where];
    body.position.set(tile.x, 0, tile.z);
    body.scale.setScalar(scale);
    root.add(body);
    const light = glow === undefined ? null : glowDisc(glow, 1.9, 0.9);
    if (light) {
      light.position.set(tile.x, 0.035, tile.z);
      root.add(light);
    }
    return { tile, react, light, near: 0 };
  });
  return (f) => {
    for (const p of all) {
      p.near += (nearness(f.self, p.tile, 2) - p.near) * Math.min(1, f.dtSec * 5);
      p.light?.material.color.setScalar(0.35 + 0.65 * p.near + 0.05 * Math.sin(f.t * 0.002 + p.tile.x));
      p.react?.(p.near, f);
    }
  };
}

/** Rustles in the wind, and more when somebody walks up to it. */
export function rustle(body: THREE.Object3D, wind = 1): NonNullable<Prop["react"]> {
  const phase = body.id;
  return (near, { t }) => {
    body.rotation.z = 0.025 * wind * Math.sin(t * 0.0013 * wind + phase) + 0.05 * near * Math.sin(t * 0.013);
  };
}

/** Lights up from inside when somebody comes near. */
export function lightUp(body: THREE.Object3D, rest = 1, most = 3.2): NonNullable<Prop["react"]> {
  const mats = new Set<THREE.MeshStandardMaterial>();
  body.traverse((o: THREE.Object3D) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.emissive && m.emissive.getHex() !== 0) mats.add(m);
  });
  return (near, { t }) => {
    for (const m of mats) m.emissiveIntensity = rest + (most - rest) * near + 0.12 * Math.sin(t * 0.0021 + body.position.x);
  };
}

/** Free tiles, a share of them: for grass, cracks and other small things nobody bumps into. None on the way out or in front of it. */
export function strew(rnd: () => number, share: number, put: (x: number, z: number) => void): void {
  for (const { x, z } of ISLAND) {
    if (same(PORTAL, x, z) || same(PORTAL, x, z - 1) || SCENERY.some((s) => same(s, x, z))) continue;
    if (rnd() < share) put(x, z);
  }
}

/** Points along the two edges of the island that face the camera, on the outside of the ground. */
export function alongEdge(rnd: () => number, share: number, put: (x: number, z: number) => void): void {
  for (const { x, z } of RIM) {
    for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
      if (onIsland(x + dx, z + dz) || (same(SPRING, x, z) && dz === 1)) continue;
      for (let i = 0; i < 2; i++) {
        const along = -0.35 + 0.45 * i + rnd() * 0.25;
        if (rnd() < share) put(x + dx * 0.54 + dz * along, z + dz * 0.54 + dx * along);
      }
    }
  }
}

/** Icicles or crystals that hang from the edge. */
export function hangSpikes({ root, rnd }: Stage, material: THREE.Material, share: number, longest: number): void {
  const at: { x: number; z: number; long: number; wide: number }[] = [];
  alongEdge(rnd, share, (x, z) => at.push({ x, z, long: longest * (0.25 + 0.75 * rnd() ** 2), wide: 0.7 + rnd() * 0.6 }));
  const spikes = new Swarm(new THREE.ConeGeometry(0.13, 1, 5), material, at.length);
  at.forEach((s, i) =>
    spikes.put(i, (o) => {
      o.position.set(s.x, -0.42 - s.long / 2, s.z);
      o.rotation.set(Math.PI, i, 0);
      o.scale.set(s.wide, s.long, s.wide);
    })
  );
  spikes.done();
  root.add(spikes.mesh);
}

// ---------------------------------------------------------------- in the air

export type Speck = { right: number; up: number; depth: number; speed: number; phase: number };

/** Many small things that fall (or rise) all around the island. `rise` in tiles a second. */
export function air(
  { root, rnd }: Stage,
  o: { shape: THREE.BufferGeometry; colors: readonly number[]; count: number; rise: number; sway?: number; blow?: number },
  turn: (o: THREE.Object3D, s: Speck, t: number) => void = () => {}
): Mover {
  const specks: Speck[] = Array.from({ length: o.count }, () => ({
    right: -17 + rnd() * 34,
    up: -12 + rnd() * 24,
    depth: -9 + rnd() * 26,
    speed: 0.6 + rnd() * 0.8,
    phase: rnd() * 6.3,
  }));
  const swarm = new Swarm(o.shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), o.count);
  const c = new THREE.Color();
  specks.forEach((_, i) => swarm.mesh.setColorAt(i, c.setHex(o.colors[i % o.colors.length]!)));
  root.add(swarm.mesh);
  return ({ t, dt }) => {
    specks.forEach((s, i) => {
      s.up += o.rise * s.speed * dt;
      s.right += (o.blow ?? 0) * s.speed * dt;
      if (s.up < -12) s.up += 24;
      if (s.up > 12) s.up -= 24;
      if (s.right > 17) s.right -= 34;
      if (s.right < -17) s.right += 34;
      swarm.put(i, (obj) => {
        obj.position.copy(inView(s.right + (o.sway ?? 0) * Math.sin(t * 0.0008 + s.phase), s.up, s.depth));
        turn(obj, s, t);
      });
    });
    swarm.done();
  };
}
