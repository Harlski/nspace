/**
 * Wilds damage numbers and item pops: gold-gradient digits with a navy edge (Nimiq palette), drawn in a DOM
 * layer over the game so they keep the same on-screen size at every zoom. Each number is
 * anchored to a world point and re-projected every frame while it rises and fades.
 */
import * as THREE from "three";

export type NumberTone = "deal" | "crit" | "storm" | "burn" | "cleave" | "thorns" | "other" | "taken" | "takenOther";

const STYLE_ID = "wilds-dmg-style";
const LIFE_MS = 1150;
const MAX_LIVE = 40;
const POP_MS = 1300;
const NOTE_MS = 1100;

const CSS = `
.wilds-dmg{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.wilds-dmg-n{position:absolute;left:0;top:0;will-change:transform}
.wilds-dmg-n b{display:block;transform:translate(-50%,-100%);white-space:nowrap;font:900 20px/1 Muli,Mulish,system-ui,sans-serif;letter-spacing:.3px;
  background:linear-gradient(#fff6c8,#E9B213 70%,#c98a00);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 0 1px #1F2348) drop-shadow(0 2px 0 #1F2348) drop-shadow(0 0 4px rgba(31,35,72,.67));
  animation:wilds-dmg-rise ${LIFE_MS}ms ease-out forwards}
.wilds-dmg-n.crit b{font-size:29px;background-image:linear-gradient(#fff,#FC8702 60%,#d4380d);filter:drop-shadow(0 0 1px #1F2348) drop-shadow(0 2px 0 #1F2348) drop-shadow(0 0 10px #FC8702);animation-name:wilds-dmg-crit}
.wilds-dmg-n.crit b i{font-style:normal;font-size:.55em;margin-left:2px}
.wilds-dmg-n.storm b{background-image:linear-gradient(#e0f2ff,#4fc3ff 60%,#265DD7)}
.wilds-dmg-n.burn b{font-size:16px;background-image:linear-gradient(#ffe2c4,#FC8702 65%,#c2410c)}
.wilds-dmg-n.cleave b{font-size:17px;background-image:linear-gradient(#f5ecff,#c9a8ff 65%,#7c4dcc)}
.wilds-dmg-n.thorns b{font-size:17px;background-image:linear-gradient(#e8ffe0,#88B04B 65%,#3f6e2a)}
.wilds-dmg-n.other b{font-size:15px;background-image:linear-gradient(#ffffff,#cbd5e1 70%,#94a3b8);filter:drop-shadow(0 0 1px #1F2348) drop-shadow(0 1px 0 #1F2348)}
.wilds-dmg-n.taken b{background-image:linear-gradient(#ffd1d1,#ff4d4d 70%,#b91c1c)}
.wilds-dmg-n.takenOther b{font-size:15px;background-image:linear-gradient(#ffe4e4,#fca5a5 70%,#ef4444)}
@keyframes wilds-dmg-rise{0%{transform:translate(-50%,-100%) translateY(0) scale(.6);opacity:0}15%{transform:translate(-50%,-100%) translateY(-10px) scale(1.08);opacity:1}30%{transform:translate(-50%,-100%) translateY(-14px) scale(1)}80%{transform:translate(-50%,-100%) translateY(-30px);opacity:1}100%{transform:translate(-50%,-100%) translateY(-36px);opacity:0}}
.wilds-pop{position:absolute;left:0;top:0;will-change:transform}
.wilds-pop>div{position:relative;transform:translate(-50%,-100%);animation:wilds-pop ${POP_MS}ms ease-out forwards}
.wilds-pop span{display:block;font-size:34px;line-height:1;filter:drop-shadow(0 3px 0 rgba(31,35,72,.85)) drop-shadow(0 0 6px rgba(0,0,0,.35))}
.wilds-pop em{position:absolute;right:-12px;top:-6px;padding:2px 6px;border-radius:999px;font:900 13px/1 Muli,Mulish,system-ui,sans-serif;font-style:normal;color:#1F2348;background:linear-gradient(#fff3b0,#FFD24A 55%,#E9B213);box-shadow:0 0 0 2px #1F2348,0 2px 6px rgba(0,0,0,.4);white-space:nowrap}
.wilds-pop.note>div{animation-duration:${NOTE_MS}ms}
.wilds-pop.note b{display:block;padding:4px 10px;border-radius:999px;background:rgba(31,35,72,.82);color:#cbd5e1;font:800 12px/1 Muli,Mulish,system-ui,sans-serif;white-space:nowrap}
@keyframes wilds-pop{0%{transform:translate(-50%,-100%) translateY(20px) scale(.3);opacity:0}20%{transform:translate(-50%,-100%) translateY(-8px) scale(1.25);opacity:1}35%{transform:translate(-50%,-100%) translateY(0) scale(1)}80%{transform:translate(-50%,-100%) translateY(-16px);opacity:1}100%{transform:translate(-50%,-100%) translateY(-22px);opacity:0}}
@keyframes wilds-dmg-crit{0%{transform:translate(-50%,-100%) translateY(0) scale(.6);opacity:0}15%{transform:translate(-50%,-100%) translateY(-10px) scale(1.25);opacity:1}30%{transform:translate(-50%,-100%) translateY(-14px) scale(1)}80%{transform:translate(-50%,-100%) translateY(-30px);opacity:1}100%{transform:translate(-50%,-100%) translateY(-36px);opacity:0}}
`;

/**
 * `dx`: sideways offset (jitter for hits, spacing for item pops). `born` may be in the future
 * (a staggered pop): the element is only attached then, so its CSS animation starts on time.
 */
type Live = { el: HTMLElement; at: THREE.Vector3; born: number; life: number; dx: number };

export class DamageNumbers {
  readonly layer: HTMLElement;
  private readonly live: Live[] = [];
  private readonly v = new THREE.Vector3();

  constructor() {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement("style");
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.layer = document.createElement("div");
    this.layer.className = "wilds-dmg";
  }

  /** A number rising from world point (x, y, z). */
  spawn(x: number, y: number, z: number, value: number, tone: NumberTone): void {
    const el = document.createElement("div");
    el.className = `wilds-dmg-n ${tone}`;
    const b = document.createElement("b");
    b.textContent = String(Math.max(0, Math.round(value)));
    if (tone === "crit") b.append(Object.assign(document.createElement("i"), { textContent: "!" }));
    el.append(b);
    this.add(el, x, y, z, 0, LIFE_MS, (Math.random() - 0.5) * 22);
  }

  /** Gathered item: a big icon popping up with a gold "+n" badge. */
  /** `icon`: emoji text, or a node such as a drawn item icon (see itemIcons). */
  pop(x: number, y: number, z: number, icon: string | Node, count: number, delayMs = 0, dx = 0): void {
    const el = document.createElement("div");
    el.className = "wilds-pop";
    const inner = document.createElement("div");
    const ic = document.createElement("span");
    ic.append(icon);
    inner.append(ic, Object.assign(document.createElement("em"), { textContent: `+${count}` }));
    el.append(inner);
    this.add(el, x, y, z, delayMs, POP_MS, dx);
  }

  /** Short grey pill ("Nothing bit"). */
  note(x: number, y: number, z: number, text: string): void {
    const el = document.createElement("div");
    el.className = "wilds-pop note";
    const inner = document.createElement("div");
    inner.append(Object.assign(document.createElement("b"), { textContent: text }));
    el.append(inner);
    this.add(el, x, y, z, 0, NOTE_MS, 0);
  }

  private add(el: HTMLElement, x: number, y: number, z: number, delayMs: number, life: number, dx: number): void {
    el.style.visibility = "hidden";
    this.live.push({ el, at: new THREE.Vector3(x, y, z), born: performance.now() + delayMs, life, dx });
    while (this.live.length > MAX_LIVE) this.live.shift()!.el.remove();
  }

  /** Re-project every live number. `canvas` and the layer's own box are in client pixels. */
  update(nowMs: number, camera: THREE.Camera, canvasRect: () => DOMRect): void {
    if (this.live.length === 0) return;
    const canvas = canvasRect();
    const box = this.layer.getBoundingClientRect();
    for (let i = this.live.length - 1; i >= 0; i--) {
      const n = this.live[i]!;
      if (nowMs < n.born) continue;
      if (nowMs - n.born > n.life) {
        n.el.remove();
        this.live.splice(i, 1);
        continue;
      }
      if (!n.el.isConnected) this.layer.append(n.el);
      this.v.copy(n.at).project(camera);
      const x = canvas.left + ((this.v.x + 1) / 2) * canvas.width - box.left + n.dx;
      const y = canvas.top + ((1 - this.v.y) / 2) * canvas.height - box.top;
      n.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      n.el.style.visibility = "";
    }
  }

  clear(): void {
    for (const n of this.live) n.el.remove();
    this.live.length = 0;
  }
}
