/**
 * Rock paper scissors lab (dev only, not in the production build): plays every result over two
 * avatars with the camera and lights of the game. Open `/rpsLab.html`.
 * `?a=rock&b=scissors` picks the choices (`none` for no choice), `&apart=<tiles>` the distance,
 * `&speed=0.3` slows it down, `&reduced=1` shows the reduced motion version.
 * `?finish=crown` (or trophy, flags, rockets, balloons) shows the ending of other games instead, with
 * `&winner=1` for the player on the right.
 * `&at=<ms>` freezes that moment, counted from the reveal (below 0: still choosing).
 */
import * as THREE from "three";
import { FINISH_MS, GameFinish } from "../communityGames/finish.js";
import { FINISHES } from "../communityGames/types.js";
import { RpsShowdown, rpsTimeline, type RpsSide } from "../rps/showdown.js";
import type { RpsChoice } from "../rps/voxelModels.js";
import { loadIdenticonTexture } from "../game/identiconTexture.js";

const q = new URLSearchParams(location.search);
const pick = (v: string | null, d: RpsChoice): RpsChoice | null =>
  v === "none" ? null : v === "rock" || v === "paper" || v === "scissors" ? v : d;
let choices: [RpsChoice | null, RpsChoice | null] = [pick(q.get("a"), "rock"), pick(q.get("b"), "scissors")];
let apart = Number(q.get("apart") ?? 2.6);
const speed = Number(q.get("speed") ?? 1);
const reducedMotion = q.get("reduced") === "1";
const LEAD = 1400;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b6d8);
scene.add(new THREE.AmbientLight(0xffffff, 0.62));
const sun = new THREE.DirectionalLight(0xfff8f0, 0.72);
sun.position.set(8, 20, 10);
scene.add(sun);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
const resize = (): void => {
  const half = Number(q.get("half") ?? 2.3);
  renderer.setSize(innerWidth, innerHeight);
  const aspect = innerWidth / innerHeight;
  Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
  camera.position.set(20, 20, 20);
  camera.lookAt(0, 0, 0);
  camera.position.y += 0.9;
  camera.updateProjectionMatrix();
};
resize();
addEventListener("resize", resize);

const tile = new THREE.BoxGeometry(0.98, 0.1, 0.98);
const greens = [0x9ccf86, 0x92c67c].map((color) => new THREE.MeshBasicMaterial({ color }));
for (let x = -9; x <= 9; x++) {
  for (let z = -9; z <= 9; z++) {
    const m = new THREE.Mesh(tile, greens[Math.abs(x + z) % 2]);
    m.position.set(x, -0.05, z);
    scene.add(m);
  }
}

// Made-up addresses, only for two different pictures.
const avatars = ["NQ00 LAB0 PLAYER A", "NQ00 LAB0 PLAYER B"].map((address) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x8899aa }));
  s.scale.setScalar(0.8);
  scene.add(s);
  void loadIdenticonTexture(address).then((map: THREE.Texture) => {
    s.material.map = map;
    s.material.color.setHex(0xffffff);
    s.material.needsUpdate = true;
  });
  return s;
});

const host = {
  parent: scene,
  anchor: (side: RpsSide, out: THREE.Vector3): boolean => {
    out.copy(avatars[side]!.position);
    out.y += 1.15;
    return true;
  },
  cameraYaw: () => Math.PI / 4,
  reducedMotion,
};
const show = new RpsShowdown(host);

let finish = FINISHES.find((f) => f === q.get("finish"));
let ending: GameFinish | null = null;
function newEnding(): void {
  ending?.dispose();
  ending = finish ? new GameFinish({ ...host, colors: [0xf6ae2d, 0x38b6ff] }, finish, q.get("winner") === "1" ? 1 : 0, 0) : null;
}

let t0 = 0;
let revealed = false;
function restart(): void {
  show.nextRound();
  revealed = false;
  newEnding();
  t0 = performance.now();
}
/** Draw one moment, `ms` after the reveal. */
function draw(ms: number): boolean {
  const right = new THREE.Vector3(1, 0, -1).normalize();
  avatars.forEach((a, i) => a.position.copy(right).multiplyScalar(((i ? 1 : -1) * apart) / 2).setY(0.45));
  if (ending) {
    const more = ending.update(ms);
    renderer.render(scene, camera);
    return more;
  }
  if (ms > -LEAD + 300) show.lock(0, -LEAD + 300);
  if (ms > -LEAD + 800) show.lock(1, -LEAD + 800);
  if (ms >= 0 && !revealed) {
    show.reveal(choices[0], choices[1], 0);
    revealed = true;
  }
  const more = show.update(ms);
  renderer.render(scene, camera);
  return more;
}
/** For screenshots and recordings. */
const lab = {
  at(ms: number, a?: RpsChoice | null, b?: RpsChoice | null, tiles?: number): void {
    if (a !== undefined && b !== undefined) choices = [a, b];
    if (tiles !== undefined) apart = tiles;
    show.nextRound();
    revealed = false;
    draw(ms);
  },
  finish(ms: number, name: string): void {
    if (finish !== name || !ending) {
      finish = FINISHES.find((f) => f === name);
      newEnding();
    }
    draw(ms);
  },
  end: (): number => finish ? FINISH_MS : rpsTimeline(choices[0], choices[1], reducedMotion).end,
  lead: LEAD,
};
Object.assign(window, { rpsLab: lab });

const bar = document.getElementById("bar")!;
const all: (RpsChoice | null)[] = ["rock", "paper", "scissors", null];
function buttons(): void {
  bar.replaceChildren();
  for (const side of [0, 1] as const) {
    for (const c of all) {
      const b = document.createElement("button");
      b.textContent = c ?? "no choice";
      b.className = choices[side] === c ? "on" : "";
      b.onclick = () => {
        choices[side] = c;
        buttons();
        restart();
      };
      bar.append(b);
    }
    if (side === 0) bar.append(" against ");
  }
  for (const f of FINISHES) {
    const b = document.createElement("button");
    b.textContent = f;
    b.className = finish === f ? "on" : "";
    b.onclick = () => {
      finish = finish === f ? undefined : f;
      buttons();
      restart();
    };
    bar.append(b);
  }
  const far = document.createElement("button");
  far.textContent = apart > 4 ? "stand close" : "stand far apart";
  far.onclick = () => {
    apart = apart > 4 ? 2.6 : 8;
    buttons();
    restart();
  };
  bar.append(far);
}

if (q.has("at")) {
  bar.hidden = true;
  const at = Number(q.get("at"));
  const loop = (): void => {
    lab.at(at);
    requestAnimationFrame(loop);
  };
  loop();
} else {
  bar.hidden = q.has("bare");
  buttons();
  restart();
  const loop = (): void => {
    requestAnimationFrame(loop);
    if (q.has("bare")) return;
    if (!draw((performance.now() - t0) * speed - LEAD)) restart();
  };
  loop();
}
