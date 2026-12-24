import * as THREE from "three";

/**
 * Side walls that make the ground look thick.
 *
 * Floor tiles are flat top quads: full boxes would show their side faces as lines at tile
 * seams. So only the rim gets sides, one quad for each tile side with no floor next to it.
 * All of them share a single InstancedMesh, whatever the floor batching, and a change only
 * looks at the tiles around it.
 */

/** How far the ground reaches down, in tiles. */
export const GROUND_DEPTH = 0.5;
/** Brightness of the sides against the tile's own colour, on top of the room light. */
const SHADE_TOP = 0.85;
const SHADE_BOTTOM = 0.5;

const INITIAL_CAPACITY = 1024;
/** A tile packed into one integer: far quicker to look up than `x,z` strings. */
const COORD_OFFSET = 4096;
const COORD_SPAN = COORD_OFFSET * 2;

/** Sides in quarter turns around Y: +X, +Z, -X, -Z. The opposite side is `side ^ 2`. */
const SIDE_X = [1, 0, -1, 0] as const;
const SIDE_Z = [0, 1, 0, -1] as const;
const SIDE_STEP = SIDE_X.map((dx, side) => dx * COORD_SPAN + SIDE_Z[side]!);

function tileId(key: string): number {
  const comma = key.indexOf(",");
  const x = Number(key.slice(0, comma));
  const z = Number(key.slice(comma + 1));
  return (x + COORD_OFFSET) * COORD_SPAN + z + COORD_OFFSET;
}

/** The +X side of a unit tile centred on the origin, hanging down from y = 0. */
function edgeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const b = -GROUND_DEPTH;
  geo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [0.5, b, 0.5, 0.5, b, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5],
      3
    )
  );
  geo.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3)
  );
  const shades = [SHADE_BOTTOM, SHADE_BOTTOM, SHADE_TOP, SHADE_TOP];
  geo.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(shades.flatMap((s) => [s, s, s]), 3)
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

export class GroundEdges<Tile> {
  private readonly geometry = edgeGeometry();
  private readonly material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
  });
  private mesh: THREE.InstancedMesh | null = null;
  private count = 0;
  /** The tiles as of the last update, by tile id. */
  private readonly floor = new Map<number, Tile>();
  /** Edge id (tile id * 4 + side) by instance slot, and the way back. */
  private readonly ids: number[] = [];
  private readonly slots = new Map<number, number>();
  private readonly touched = new Set<string>();
  private quadSize = 1;
  private readonly tint = new THREE.Color();

  constructor(
    private readonly scene: THREE.Scene,
    /** The floor tiles on screen, keyed `x,z`. Report every change with {@link touch}. */
    private readonly tiles: ReadonlyMap<string, Tile>,
    private readonly opts: {
      colorOf: (tile: Tile) => number;
      topY: number;
      /** Called for each mesh added to the scene. */
      onMesh: (mesh: THREE.InstancedMesh) => void;
    }
  ) {}

  /** A floor tile was added, removed or recoloured. */
  touch(key: string): void {
    this.touched.add(key);
  }

  /**
   * All floor tiles are gone (room change). `keep` may take the mesh over; it then
   * has to call `mesh.dispose()` itself.
   */
  reset(keep?: (mesh: THREE.InstancedMesh) => boolean): void {
    this.touched.clear();
    this.floor.clear();
    this.slots.clear();
    this.ids.length = 0;
    this.count = 0;
    if (this.mesh && keep?.(this.mesh)) this.mesh = null;
    this.removeMesh();
  }

  /**
   * Bring the walls in line with the tiles touched since the last call.
   * @returns true when something on screen changed.
   */
  update(quadSize: number): boolean {
    if (quadSize !== this.quadSize) {
      this.quadSize = quadSize;
      for (const key of this.tiles.keys()) this.touched.add(key);
    }
    if (this.touched.size === 0) return false;
    const ids: number[] = [];
    for (const key of this.touched) {
      const id = tileId(key);
      const tile = this.tiles.get(key);
      if (tile !== undefined) this.floor.set(id, tile);
      // Neither there before nor now: nothing to do around it.
      else if (!this.floor.delete(id)) continue;
      ids.push(id);
    }
    this.touched.clear();
    let changed = false;
    for (const id of ids) {
      const tile = this.floor.get(id);
      for (let side = 0; side < 4; side++) {
        const nextId = id + SIDE_STEP[side]!;
        const next = this.floor.get(nextId);
        if (this.set(id, side, next === undefined ? tile : undefined)) changed = true;
        if (this.set(nextId, side ^ 2, tile === undefined ? next : undefined)) changed = true;
      }
    }
    if (changed && this.mesh) {
      this.mesh.count = this.count;
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
    return changed;
  }

  dispose(): void {
    this.reset();
    this.geometry.dispose();
    this.material.dispose();
  }

  /** Draw one wall in the colour of `tile`, or none when it is undefined. */
  private set(tileAt: number, side: number, tile: Tile | undefined): boolean {
    const id = tileAt * 4 + side;
    let slot = this.slots.get(id);
    if (tile === undefined) {
      if (slot === undefined) return false;
      this.drop(id, slot);
      return true;
    }
    if (slot === undefined) {
      slot = this.count;
      this.reserve(slot + 1);
      this.count++;
      this.slots.set(id, slot);
      this.ids[slot] = id;
    }
    const mesh = this.mesh!;
    const m = mesh.instanceMatrix.array as Float32Array;
    const o = slot * 16;
    const cos = SIDE_X[side]! * this.quadSize;
    const sin = SIDE_Z[side]! * this.quadSize;
    // Column-major quarter turn that takes +X to the side's own direction.
    m.fill(0, o, o + 16);
    m[o] = cos;
    m[o + 2] = sin;
    m[o + 5] = 1;
    m[o + 8] = -sin;
    m[o + 10] = cos;
    m[o + 12] = Math.floor(tileAt / COORD_SPAN) - COORD_OFFSET;
    m[o + 13] = this.opts.topY;
    m[o + 14] = (tileAt % COORD_SPAN) - COORD_OFFSET;
    m[o + 15] = 1;
    mesh.setColorAt(slot, this.tint.setHex(this.opts.colorOf(tile)));
    return true;
  }

  /** Free a slot by moving the last wall into it. */
  private drop(id: number, slot: number): void {
    const last = --this.count;
    this.slots.delete(id);
    const mesh = this.mesh!;
    if (slot !== last) {
      const m = mesh.instanceMatrix.array as Float32Array;
      const c = mesh.instanceColor!.array as Float32Array;
      m.copyWithin(slot * 16, last * 16, last * 16 + 16);
      c.copyWithin(slot * 3, last * 3, last * 3 + 3);
      const moved = this.ids[last]!;
      this.ids[slot] = moved;
      this.slots.set(moved, slot);
    }
    this.ids.length = last;
  }

  private reserve(needed: number): void {
    const old = this.mesh;
    if (old && needed <= old.instanceMatrix.count) return;
    const capacity = old ? old.instanceMatrix.count * 2 : INITIAL_CAPACITY;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3
    );
    if (old) {
      (mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array);
      (mesh.instanceColor.array as Float32Array).set(old.instanceColor!.array);
    }
    mesh.count = this.count;
    mesh.name = "ground-edges";
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // Clicks on the ground are worked out from its flat top.
    mesh.raycast = () => {};
    mesh.userData["skipBlockPickAndBounds"] = true;
    this.removeMesh();
    this.scene.add(mesh);
    this.mesh = mesh;
    this.opts.onMesh(mesh);
  }

  private removeMesh(): void {
    if (!this.mesh) return;
    this.scene.remove(this.mesh);
    this.mesh.dispose();
    this.mesh = null;
  }
}
