/**
 * Shaper Lab (dev only, not in the production build): renders every Shaper Look with the real
 * renderer for visual review. Open `/shaperLab.html?view=auras|trails|usables|labels`.
 * `&at=<seconds>` sets when usable effects should be mid-animation (for screenshots).
 */
import * as THREE from "three";
import {
  syncCosmeticLoadoutVfx,
  tickCosmeticTrailSpawn,
  updateCosmeticAuraForGroup,
  updateCosmeticTrailPuffsForGroup,
} from "../cosmetics/cosmeticPrefabFactory.js";
import { SHAPER_AURA_PRESETS, SHAPER_TRAIL_PRESETS } from "../cosmetics/shaperPrefabs.js";
import {
  listBubbleLooks,
  listDeployableLooks,
  listNameplateLooks,
  paintBubble,
  paintNameplateOrnaments,
  paintNameplatePill,
} from "../cosmetics/cosmeticLooks.js";
import { startDeployableEffect, tickDeployableEffects } from "../cosmetics/deployableFx.js";
import { cosmeticThumbnailDataUrl } from "../cosmetics/cosmeticThumbnail.js";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "auras";
const stage = document.getElementById("stage")!;

function makeAvatar(color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 24, 16),
    new THREE.MeshBasicMaterial({ color })
  );
  body.position.y = 0.42;
  body.renderOrder = 2;
  g.add(body);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.03, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  ring.position.y = 0.42;
  g.add(ring);
  return g;
}

function floor(scene: THREE.Scene, w: number, d: number): void {
  const tiles = new THREE.Group();
  for (let x = -w; x <= w; x++) {
    for (let z = -d; z <= d; z++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 0.1, 0.98),
        new THREE.MeshBasicMaterial({ color: (x + z) % 2 === 0 ? 0x4b6b3f : 0x456339 })
      );
      m.position.set(x, -0.05, z);
      tiles.add(m);
    }
  }
  scene.add(tiles);
}

type Label = { el: HTMLElement; obj: THREE.Object3D };

function setup(cols: number, rows: number, spacing: number) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  renderer.setClearColor(0x87b6d8);
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const span = Math.max(cols, rows) * spacing * 0.42 + 0.6;
  const aspect = w / h;
  const cam = new THREE.OrthographicCamera(-span * aspect, span * aspect, span, -span, 0.1, 200);
  cam.position.set(20, 20, 20);
  cam.lookAt(0, 0.6, 0);
  floor(scene, Math.ceil((cols * spacing) / 2) + 1, Math.ceil((rows * spacing) / 2) + 1);
  const labels: Label[] = [];
  const addLabel = (obj: THREE.Object3D, text: string, sub = ""): void => {
    const el = document.createElement("div");
    el.className = "lab-label";
    el.innerHTML = `${text}${sub ? `<span class="lab-rarity">${sub}</span>` : ""}`;
    stage.appendChild(el);
    labels.push({ el, obj });
  };
  const v = new THREE.Vector3();
  const placeLabels = (): void => {
    for (const l of labels) {
      l.obj.getWorldPosition(v);
      v.y -= 0.6;
      v.project(cam);
      l.el.style.left = `${((v.x + 1) / 2) * w}px`;
      l.el.style.top = `${((1 - v.y) / 2) * h}px`;
    }
  };
  // Grid positions along the iso diagonal so rows read left → right on screen.
  const cell = (i: number): THREE.Vector3 => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const sx = (c - (cols - 1) / 2) * spacing;
    const sy = (r - (rows - 1) / 2) * spacing;
    // screen-right = (+x, -z), screen-down = (+x, +z)
    return new THREE.Vector3((sx + sy) / Math.SQRT2, 0, (sy - sx) / Math.SQRT2);
  };
  return { renderer, scene, cam, addLabel, placeLabels, cell };
}

const NAMES: Record<string, [string, string]> = {
  "aura-shaper-emberheart": ["Emberheart", "Epic"],
  "aura-shaper-frostbloom": ["Frostbloom", "Rare"],
  "aura-shaper-hexfield": ["Hexfield", "Legendary"],
  "aura-shaper-void-rift": ["Void Rift", "Epic"],
  "aura-shaper-sakura": ["Sakura Drift", "Rare"],
  "aura-shaper-prismatic": ["Prismatic", "Legendary"],
  "trail-shaper-comet": ["Comet Tail", "Rare"],
  "trail-shaper-ember-steps": ["Ember Steps", "Epic"],
  "trail-shaper-prism": ["Prism Ribbon", "Legendary"],
  "trail-shaper-frost": ["Frost Prints", "Rare"],
  "trail-shaper-petals": ["Petal Path", "Common"],
  "usable-shaper-confetti": ["Confetti Cannon", "Common"],
  "usable-shaper-firework": ["Skyburst Firework", "Rare"],
  "usable-shaper-bubbles": ["Bubble Machine", "Common"],
  "usable-shaper-raincloud": ["Personal Raincloud", "Rare"],
  "usable-shaper-disco": ["Disco Ball", "Epic"],
  "usable-shaper-hearts": ["Heart Burst", "Common"],
};

const AVATAR_COLORS = [0xf5a623, 0x21bca5, 0xe9b213, 0x5f4bb6, 0xfc8702, 0x1f2348];

function runAuras(): void {
  const lab = setup(3, 2, 3.2);
  const groups = SHAPER_AURA_PRESETS.map((def, i) => {
    const g = makeAvatar(AVATAR_COLORS[i % AVATAR_COLORS.length]!);
    g.position.copy(lab.cell(i));
    lab.scene.add(g);
    syncCosmeticLoadoutVfx(g, { cosmeticAura: def.presetId }, false);
    const [n, r] = NAMES[def.presetId] ?? [def.presetId, ""];
    lab.addLabel(g, n, r);
    return g;
  });
  const loop = (): void => {
    const now = performance.now();
    for (const g of groups) updateCosmeticAuraForGroup(g, now);
    lab.renderer.render(lab.scene, lab.cam);
    lab.placeLabels();
    requestAnimationFrame(loop);
  };
  loop();
}

function runTrails(): void {
  const lab = setup(3, 2, 3.6);
  const rigs = SHAPER_TRAIL_PRESETS.map((def, i) => {
    const g = makeAvatar(AVATAR_COLORS[i % AVATAR_COLORS.length]!);
    const center = lab.cell(i);
    lab.scene.add(g);
    syncCosmeticLoadoutVfx(g, { cosmeticTrail: def.presetId }, false);
    const [n, r] = NAMES[def.presetId] ?? [def.presetId, ""];
    const anchor = new THREE.Object3D();
    anchor.position.copy(center);
    lab.scene.add(anchor);
    lab.addLabel(anchor, n, r);
    return { g, def, center, phase: i * 0.7 };
  });
  const loop = (): void => {
    const now = performance.now();
    for (const r of rigs) {
      const a = now * 0.0016 + r.phase;
      const x = r.center.x + Math.cos(a) * 1.05;
      const z = r.center.z + Math.sin(a) * 1.05;
      r.g.position.set(x, 0, z);
      tickCosmeticTrailSpawn(lab.scene, r.g, r.def.presetId, x, 0, z, true, now);
      updateCosmeticTrailPuffsForGroup(r.g, now);
    }
    lab.renderer.render(lab.scene, lab.cam);
    lab.placeLabels();
    requestAnimationFrame(loop);
  };
  loop();
}

const IDEAL_PHASE: Record<string, number> = {
  confetti: 1.1,
  firework: 1.35,
  bubbles: 3.2,
  raincloud: 2.2,
  disco: 2.4,
  hearts: 1.6,
};

function runUsables(): void {
  const lab = setup(3, 2, 4.6);
  const at = Number(params.get("at") ?? "4");
  const t0 = performance.now();
  const pending = listDeployableLooks().map((look, i) => {
    const p = lab.cell(i);
    const anchor = new THREE.Object3D();
    anchor.position.copy(p);
    lab.scene.add(anchor);
    const [n, r] = NAMES[look.presetId] ?? [look.presetId, ""];
    lab.addLabel(anchor, `${look.emoji} ${n}`, r);
    return { look, p, startAt: Math.max(0, at - (IDEAL_PHASE[look.kind] ?? 1)) * 1000, started: false };
  });
  const loop = (): void => {
    const el = performance.now() - t0;
    for (const p of pending) {
      if (!p.started && el >= p.startAt) {
        p.started = true;
        startDeployableEffect(lab.scene, p.look.presetId, p.p.x, p.p.z, { loop: true });
      }
    }
    tickDeployableEffects();
    lab.renderer.render(lab.scene, lab.cam);
    lab.placeLabels();
    requestAnimationFrame(loop);
  };
  loop();
}

function runLabels(): void {
  stage.hidden = true;
  const host = document.getElementById("labels")!;
  host.hidden = false;
  const R = 2;
  for (const look of listNameplateLooks()) {
    const card = document.createElement("div");
    card.className = "lab-card";
    const title = document.createElement("h3");
    title.textContent = look.presetId;
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    const font = '600 20px system-ui, "Segoe UI", sans-serif';
    ctx.font = font;
    const pad = 10 + (look.ornament ? 12 : 0);
    const name = "satoshi.nim";
    const w = Math.ceil(ctx.measureText(name).width + pad * 2);
    const h = 32;
    c.width = w * R;
    c.height = h * R;
    c.style.width = `${w * 1.5}px`;
    ctx.setTransform(R, 0, 0, R, 0, 0);
    paintNameplatePill(ctx, look, 0, 0, w, h, 9, "rgba(0,0,0,0.48)");
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.fillStyle = look.text ?? "#e8edf2";
    ctx.fillText(name, pad, h / 2 + 0.5);
    paintNameplateOrnaments(ctx, look, 0, 0, w, h);
    card.append(title, c);
    host.appendChild(card);
  }
  for (const look of listBubbleLooks()) {
    const card = document.createElement("div");
    card.className = "lab-card";
    const title = document.createElement("h3");
    title.textContent = look.presetId;
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    const font = look.font ?? '500 17px system-ui, "Segoe UI", sans-serif';
    ctx.font = font;
    const lines = ["gm everyone!", "who's up for soccer?"];
    const w = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width)) + 10);
    const h = 8 + lines.length * 22;
    c.width = (w + 4) * R;
    c.height = (h + 4) * R;
    c.style.width = `${(w + 4) * 1.5}px`;
    ctx.setTransform(R, 0, 0, R, 0, 0);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.roundRect(2, 2, w, h, look.radius);
    ctx.fill();
    paintBubble(ctx, look, w, h, 1);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = look.text;
    lines.forEach((l, i) => ctx.fillText(l, w / 2, 4 + i * 22 + 11));
    card.append(title, c);
    host.appendChild(card);
  }
  const thumbs = document.createElement("div");
  thumbs.className = "lab-card";
  thumbs.style.gridColumn = "1 / -1";
  thumbs.style.display = "flex";
  thumbs.style.flexWrap = "wrap";
  thumbs.style.gap = "8px";
  const ids = [
    ...SHAPER_AURA_PRESETS.map((d) => d.presetId),
    ...SHAPER_TRAIL_PRESETS.map((d) => d.presetId),
    ...listNameplateLooks().map((l) => l.presetId),
    ...listBubbleLooks().map((l) => l.presetId),
    ...listDeployableLooks().map((l) => l.presetId),
  ];
  for (const id of ids) {
    const url = cosmeticThumbnailDataUrl(id);
    if (!url) continue;
    const img = document.createElement("img");
    img.src = url;
    img.title = id;
    img.style.cssText = "width:56px;height:56px;background:#0c1018;border-radius:6px;border:1px solid #334155";
    thumbs.appendChild(img);
  }
  host.appendChild(thumbs);
}

if (view === "trails") runTrails();
else if (view === "usables") runUsables();
else if (view === "labels") runLabels();
else runAuras();
