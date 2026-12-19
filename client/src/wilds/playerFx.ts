/**
 * Screen-space player overlays in the Wilds: the "Level up!" text over a levelling player and
 * the thin HP bar under your own feet. DOM so they stay crisp and the same size at every zoom;
 * re-projected to their world anchor every frame. Looks are picked in fxLab.
 */
import * as THREE from "three";
import type { HpBar, LevelUpText } from "./fxLab.js";

const STYLE_ID = "wilds-pfx-style";
const TEXT_MS = 1900;

const GOLD = "background:linear-gradient(#fff6c8,#FFD24A 55%,#E9B213 80%,#c98a00);-webkit-background-clip:text;background-clip:text;color:transparent";
const EDGE = "filter:drop-shadow(0 0 1px #1F2348) drop-shadow(0 2px 0 #1F2348) drop-shadow(0 0 6px rgba(31,35,72,.7))";
const FONT = "Muli,Mulish,system-ui,sans-serif";

const CSS = `
.wilds-pfx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.wilds-lvt{position:absolute;left:0;top:0;will-change:transform}
.wilds-lvt>div{position:relative;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;white-space:nowrap;animation:wilds-lvt-rise ${TEXT_MS}ms ease-out forwards}
.wilds-lvt .t{font:900 22px/1 ${FONT};letter-spacing:1px;text-transform:uppercase}
.wilds-lvt .l{font:800 13px/1 ${FONT};color:#fff;margin-top:3px;${EDGE}}
@keyframes wilds-lvt-rise{0%{transform:translate(-50%,-100%) translateY(10px) scale(.5);opacity:0}12%{transform:translate(-50%,-100%) translateY(-4px) scale(1.12);opacity:1}22%{transform:translate(-50%,-100%) scale(1)}80%{transform:translate(-50%,-100%) translateY(-22px);opacity:1}100%{transform:translate(-50%,-100%) translateY(-30px);opacity:0}}

/* 1 gold pop */
.wilds-lvt.v1 .t{${GOLD};${EDGE}}

/* 2 banner */
.wilds-lvt.v2>div{flex-direction:row;gap:6px;align-items:center;padding:5px 6px 5px 12px;border-radius:999px;background:linear-gradient(#2c3270,#1F2348);box-shadow:0 0 0 2px #E9B213,0 4px 10px rgba(0,0,0,.45),0 0 16px rgba(233,178,19,.5)}
.wilds-lvt.v2 .t{font-size:15px;${GOLD}}
.wilds-lvt.v2 .l{margin:0;padding:3px 7px;border-radius:999px;background:linear-gradient(#fff3b0,#FFD24A 55%,#E9B213);color:#1F2348;filter:none;font-size:12px}

/* 3 big level */
.wilds-lvt.v3>div{animation-name:wilds-lvt-slam}
.wilds-lvt.v3 .t{order:0;font-size:11px;letter-spacing:4px;color:#fef3c7;${EDGE};animation:wilds-lvt-spread ${TEXT_MS}ms ease-out forwards}
.wilds-lvt.v3 .l{order:1;font:900 34px/1 ${FONT};margin-top:1px;${GOLD};${EDGE}}
@keyframes wilds-lvt-slam{0%{transform:translate(-50%,-100%) scale(2.4);opacity:0}10%{transform:translate(-50%,-100%) scale(.92);opacity:1}18%{transform:translate(-50%,-100%) scale(1.04)}26%{transform:translate(-50%,-100%) scale(1)}80%{transform:translate(-50%,-100%) translateY(-18px);opacity:1}100%{transform:translate(-50%,-100%) translateY(-26px);opacity:0}}
@keyframes wilds-lvt-spread{0%{letter-spacing:0}30%{letter-spacing:4px}100%{letter-spacing:5px}}

/* 4 wave */
.wilds-lvt.v4>div{animation-name:wilds-lvt-hold}
.wilds-lvt.v4 .t span{display:inline-block;${GOLD};${EDGE};animation:wilds-lvt-hop 700ms cubic-bezier(.3,1.6,.5,1) both}
.wilds-lvt.v4 .l{animation:wilds-lvt-fade 500ms 450ms both}
@keyframes wilds-lvt-hop{0%{transform:translateY(14px) scale(.4);opacity:0}60%{transform:translateY(-6px) scale(1.15);opacity:1}100%{transform:none;opacity:1}}
@keyframes wilds-lvt-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes wilds-lvt-hold{0%,75%{transform:translate(-50%,-100%);opacity:1}100%{transform:translate(-50%,-100%) translateY(-16px);opacity:0}}

/* 5 starburst */
.wilds-lvt.v5>div{padding:16px 22px}
.wilds-lvt.v5>div::before{content:"";position:absolute;left:50%;top:50%;width:130px;height:130px;margin:-65px 0 0 -65px;border-radius:50%;z-index:-1;
  background:repeating-conic-gradient(rgba(253,224,71,.55) 0 8deg,transparent 8deg 22deg);
  -webkit-mask:radial-gradient(circle,#000 18%,transparent 68%);mask:radial-gradient(circle,#000 18%,transparent 68%);animation:wilds-lvt-spin ${TEXT_MS}ms linear forwards}
.wilds-lvt.v5 .t{color:#fff;filter:drop-shadow(0 0 1px #1F2348) drop-shadow(0 2px 0 #1F2348) drop-shadow(0 0 8px #FC8702) drop-shadow(0 0 14px #E9B213)}
.wilds-lvt.v5 .l{color:#fde047}
@keyframes wilds-lvt-spin{0%{transform:rotate(0) scale(.3);opacity:0}15%{opacity:1;transform:rotate(30deg) scale(1.1)}100%{transform:rotate(140deg) scale(1);opacity:0}}

/* ---------------- HP bar under your feet */
.wilds-pbar{position:absolute;left:0;top:0;will-change:transform;display:none}
.wilds-pbar.on{display:block}
.wilds-pbar>div{transform:translate(-50%,0) scale(var(--s,1));transform-origin:50% 0;display:flex;align-items:center;gap:4px;white-space:nowrap;font:800 10px/1 ${FONT};color:#e2e8f0;
  text-shadow:0 0 2px #0b1020,0 1px 0 #0b1020,1px 0 0 #0b1020,-1px 0 0 #0b1020}
.wilds-pbar .trk{position:relative;width:46px;height:5px;border-radius:999px;background:rgba(11,16,32,.75);box-shadow:0 0 0 1px rgba(11,16,32,.9);overflow:hidden}
.wilds-pbar .trk i,.wilds-pbar .trk b{position:absolute;left:0;top:0;bottom:0;border-radius:inherit}
.wilds-pbar .trk i{background:#fff;opacity:.55;transition:width .45s .25s ease-out}
.wilds-pbar .trk b{background:var(--c);transition:width .12s ease-out}
.wilds-pbar .cur{color:var(--c)}
.wilds-pbar .max{color:#94a3b8;font-weight:700;font-size:9px}
.wilds-pbar .in,.wilds-pbar .rt{display:none}
.wilds-pbar[data-t="ok"]{--c:#4ade80}
.wilds-pbar[data-t="mid"]{--c:#facc15}
.wilds-pbar[data-t="low"]{--c:#f87171}
.wilds-pbar[data-t="low"] .trk{animation:wilds-pbar-low .8s ease-in-out infinite alternate}
@keyframes wilds-pbar-low{from{box-shadow:0 0 0 1px rgba(11,16,32,.9)}to{box-shadow:0 0 0 1px #ef4444,0 0 6px #ef4444}}

/* 1 split: 76 [====] 100 */
/* 2 left: 76 [=====] */
.wilds-pbar.v2 .max{display:none}
.wilds-pbar.v2 .trk{width:50px;height:4px}
/* 3 inside: [ 76 / 100 ] */
.wilds-pbar.v3 .cur,.wilds-pbar.v3 .max{display:none}
.wilds-pbar.v3 .trk{width:58px;height:11px;border-radius:4px}
.wilds-pbar.v3 .trk b,.wilds-pbar.v3 .trk i{border-radius:0}
.wilds-pbar.v3 .in{display:block;position:absolute;inset:0;text-align:center;font-size:9px;line-height:11px;color:#fff}
/* 4 right: [====] 76/100 */
.wilds-pbar.v4 .cur,.wilds-pbar.v4 .max{display:none}
.wilds-pbar.v4 .rt{display:block}
.wilds-pbar.v4 .rt em{font-style:normal;color:var(--c)}
.wilds-pbar.v4 .rt small{font-size:8px;color:#94a3b8}
.wilds-pbar.v4 .trk{height:4px}
/* 6 bar only: no numbers, width follows the identicon (set inline) */
.wilds-pbar.v6 .cur,.wilds-pbar.v6 .max{display:none}
.wilds-pbar.v6 .trk{height:4px}
/* 5 segments: 76 [|||||] max */
.wilds-pbar.v5 .trk{width:54px;height:6px;border-radius:2px}
.wilds-pbar.v5 .trk b,.wilds-pbar.v5 .trk i{border-radius:0}
.wilds-pbar.v5 .trk::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(var(--seg) - 1px),rgba(11,16,32,.9) calc(var(--seg) - 1px) var(--seg))}
.wilds-pbar.v5 .cur{font-size:11px}
.wilds-pbar.v5 .max{align-self:flex-start;font-size:8px}
`;

type Live = { el: HTMLElement; at: THREE.Vector3; born: number };

export class PlayerFx {
  readonly layer: HTMLElement;
  private readonly texts: Live[] = [];
  private readonly bar: HTMLElement;
  private readonly barInner: HTMLElement;
  private readonly cur: HTMLElement;
  private readonly max: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly lag: HTMLElement;
  private readonly inside: HTMLElement;
  private readonly right: HTMLElement;
  private barKey = "";
  private readonly trk: HTMLElement;
  private sizeKey = "";
  private readonly v2 = new THREE.Vector3();
  private readonly v = new THREE.Vector3();

  constructor() {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement("style");
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.layer = document.createElement("div");
    this.layer.className = "wilds-pfx";
    const el = (tag: string, cls: string) => Object.assign(document.createElement(tag), { className: cls });
    this.bar = el("div", "wilds-pbar");
    this.barInner = el("div", "");
    this.cur = el("span", "cur");
    this.max = el("span", "max");
    const trk = el("div", "trk");
    this.trk = trk;
    this.lag = el("i", "");
    this.fill = el("b", "");
    this.inside = el("span", "in");
    this.right = el("span", "rt");
    trk.append(this.lag, this.fill, this.inside);
    this.barInner.append(this.cur, trk, this.max, this.right);
    this.bar.append(this.barInner);
    this.layer.append(this.bar);
  }

  /** "Level up!" + "Lv N" rising from world point (x, y, z). */
  levelUp(x: number, y: number, z: number, title: string, level: string, variant: LevelUpText): void {
    const root = document.createElement("div");
    root.className = `wilds-lvt v${variant}`;
    root.style.visibility = "hidden";
    const inner = document.createElement("div");
    const t = document.createElement("span");
    t.className = "t";
    if (variant === 4) {
      [...title].forEach((ch, i) => {
        const s = document.createElement("span");
        s.textContent = ch === " " ? " " : ch;
        s.style.animationDelay = `${i * 45}ms`;
        t.append(s);
      });
    } else t.textContent = title;
    const l = Object.assign(document.createElement("span"), { className: "l", textContent: level });
    inner.append(t, l);
    root.append(inner);
    this.layer.append(root);
    this.texts.push({ el: root, at: new THREE.Vector3(x, y, z), born: performance.now() });
    while (this.texts.length > 6) this.texts.shift()!.el.remove();
  }

  /** Own HP bar: `at` is your feet (null hides it); variant 0 hides it too. */
  setBar(at: THREE.Vector3 | null, hp: number, maxHp: number, variant: HpBar): void {
    this.barAt = variant === 0 ? null : at;
    if (!this.barAt) return;
    const m = Math.max(1, Math.round(maxHp));
    const h = Math.max(0, Math.min(m, Math.round(hp)));
    const key = `${variant}|${h}|${m}`;
    if (key === this.barKey) return;
    if (!this.barKey.startsWith(`${variant}|`)) this.sizeKey = "";
    this.barKey = key;
    const f = h / m;
    this.bar.className = `wilds-pbar on v${variant}`;
    this.bar.dataset.t = f > 0.5 ? "ok" : f > 0.25 ? "mid" : "low";
    const pct = `${(f * 100).toFixed(1)}%`;
    this.fill.style.width = pct;
    this.lag.style.width = pct;
    this.cur.textContent = String(h);
    this.max.textContent = String(m);
    this.inside.textContent = `${h} / ${m}`;
    this.right.replaceChildren(
      Object.assign(document.createElement("em"), { textContent: String(h) }),
      Object.assign(document.createElement("small"), { textContent: `/${m}` })
    );
    // One notch per 10 HP (wider steps for big pools so it never turns to mush).
    const step = m > 300 ? 50 : m > 150 ? 25 : 10;
    this.bar.style.setProperty("--seg", `${(54 * step) / m}px`);
  }

  private barAt: THREE.Vector3 | null = null;
  private barCam: THREE.Camera | null = null;

  /**
   * Keep the bar in proportion to the avatar when zooming out: "bar only" is ~1.3x the
   * identicon wide; the numbered bars shrink (with their text) down to half size.
   */
  private sizeBar(canvas: DOMRect): void {
    const cam = this.barCam;
    if (!cam || !this.barAt) return;
    // Screen-right is (1, 0, -1) for the (18, 18, 18) camera; identicon is ~0.8 world wide.
    this.v.copy(this.barAt).project(cam);
    this.v2.set(this.barAt.x + 0.5657, this.barAt.y, this.barAt.z - 0.5657).project(cam);
    const idPx = (Math.hypot(this.v2.x - this.v.x, (this.v2.y - this.v.y) * (canvas.height / canvas.width)) * canvas.width) / 2;
    const v6 = this.bar.classList.contains("v6");
    const w = v6 ? Math.round(Math.max(12, Math.min(46, idPx * 1.3))) : 0;
    const s = v6 ? 1 : Math.max(0.5, Math.min(1, (idPx * 2) / 50));
    const key = `${w}|${s.toFixed(2)}`;
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    this.trk.style.width = v6 ? `${w}px` : "";
    this.trk.style.height = v6 ? (w < 22 ? "3px" : "") : "";
    this.bar.style.setProperty("--s", s.toFixed(2));
  }

  update(nowMs: number, camera: THREE.Camera, canvasRect: () => DOMRect): void {
    this.barCam = camera;
    const hasBar = !!this.barAt;
    this.bar.classList.toggle("on", hasBar);
    if (!hasBar && this.texts.length === 0) return;
    const canvas = canvasRect();
    const box = this.layer.getBoundingClientRect();
    const place = (el: HTMLElement, at: THREE.Vector3, dy: number) => {
      this.v.copy(at).project(camera);
      const x = canvas.left + ((this.v.x + 1) / 2) * canvas.width - box.left;
      const y = canvas.top + ((1 - this.v.y) / 2) * canvas.height - box.top + dy;
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    };
    if (this.barAt) {
      place(this.bar, this.barAt, 6);
      this.sizeBar(canvas);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const n = this.texts[i]!;
      if (nowMs - n.born > TEXT_MS) {
        n.el.remove();
        this.texts.splice(i, 1);
        continue;
      }
      place(n.el, n.at, 0);
      n.el.style.visibility = "";
    }
  }

  clear(): void {
    for (const n of this.texts) n.el.remove();
    this.texts.length = 0;
    this.barAt = null;
    this.barKey = "";
    this.bar.classList.remove("on");
  }
}
