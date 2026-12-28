/** Over every die that was just rolled: who rolled it, the result, and how long it still stands. */
import { t } from "@nspace/i18n";
import type { Game } from "../game/Game.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { DIE_REST_MS, type DieWire } from "./die.js";

const STYLE_ID = "die-sign-style";
/** The ring's radius in its own box of 48. */
const RING = 22;
/** Half the width of a sign, and its height with the tail, in px. */
const HALF = 53;
const TALL = 70;
/** A die this far off the screen still has its sign at the edge; one further away has none. */
const NEAR = 120;

const CSS = `
.die-signs{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}
.die-sign{position:absolute;left:0;top:0;width:0;height:0}
.die-sign[hidden]{display:none}
.die-sign>div{position:absolute;left:0;bottom:8px;transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border-radius:30px;background:rgba(31,35,72,.95);box-shadow:0 4px 14px rgba(0,0,0,.35);transform-origin:50% 100%;animation:die-sign-in .18s ease-out}
.die-sign>div::after{content:"";position:absolute;left:calc(50% + var(--tail,0px));bottom:-4px;width:10px;height:10px;margin-left:-5px;background:#1f2348;transform:rotate(45deg)}
.die-sign button{position:relative;z-index:1;flex:none;width:48px;height:48px;padding:0;border:0;border-radius:50%;background:none;cursor:pointer;pointer-events:auto;touch-action:manipulation}
.die-sign button:disabled{cursor:default}
.die-sign button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.die-sign img{position:absolute;left:7px;top:7px;width:34px;height:34px}
.die-sign svg{position:absolute;inset:0;transform:rotate(-90deg)}
.die-sign circle{fill:none;stroke:rgba(255,255,255,.18);stroke-width:4}
.die-sign circle+circle{stroke:#f5c33b;stroke-linecap:round;stroke-dasharray:1;animation:die-ring ${DIE_REST_MS}ms linear var(--wait) both}
.die-sign b{position:relative;z-index:1;display:grid;place-items:center;width:38px;height:38px;border-radius:9px;background:#fffaf0;color:#1f2348;font:800 27px/1 Muli,Mulish,system-ui,sans-serif}
.die-sign b span{animation:die-result .32s cubic-bezier(.3,1.7,.5,1) var(--wait) both}
@keyframes die-sign-in{from{opacity:0;transform:translateX(-50%) scale(.6)}}
@keyframes die-ring{to{stroke-dashoffset:1;stroke-opacity:.6}}
@keyframes die-result{from{opacity:0;transform:scale(2.2)}}
@media (prefers-reduced-motion:reduce){.die-sign>div,.die-sign b span{animation:none}}
`;

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

export type RolledTile = { x: number; z: number; die?: DieWire };

type Sign = { el: HTMLElement; x: number; z: number; face: number; until: number };

function build(roll: NonNullable<DieWire["roll"]>, face: number, open: (address: string, name: string) => void): HTMLElement {
  const el = document.createElement("div");
  el.className = "die-sign";
  // Until it lies still the ring is full and the result is not there yet; joined later, it is under way.
  el.style.setProperty("--wait", `${Math.round(roll.leftMs - DIE_REST_MS)}ms`);
  const card = document.createElement("div");

  const who = document.createElement("button");
  who.type = "button";
  who.title = roll.displayName;
  who.setAttribute("aria-label", t("dice.rolledBy", { name: roll.displayName, face }));
  who.disabled = roll.address.startsWith("guest:");
  who.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${`<circle cx="24" cy="24" r="${RING}" pathLength="1"/>`.repeat(2)}</svg>`;
  const img = document.createElement("img");
  img.alt = "";
  void identiconDataUrl(roll.address).then((url) => {
    if (url) img.src = url;
  });
  who.append(img);
  who.addEventListener("click", () => open(roll.address, roll.displayName));

  const result = document.createElement("b");
  result.setAttribute("aria-hidden", "true");
  const number = document.createElement("span");
  number.textContent = String(face);
  result.append(number);

  card.append(who, result);
  el.append(card);
  return el;
}

export class DieSigns {
  readonly root = document.createElement("div");
  private readonly signs = new Map<string, Sign>();
  /** Px at the top that the bar with the name and the wallet covers. */
  private covered = 0;

  constructor(
    private readonly game: Pick<Game, "addFrameHook" | "dieCardAnchor" | "dieFaceAt">,
    private readonly openProfile: (address: string, name: string) => void
  ) {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.append(style);
    }
    this.root.className = "die-signs";
    game.addFrameHook(
      () => {
        if (this.signs.size > 0) this.follow();
        return false;
      },
      { afterCamera: true }
    );
  }

  /** Another room: nothing from the last one stays. */
  enterRoom(tiles: readonly RolledTile[]): void {
    for (const key of [...this.signs.keys()]) this.drop(key);
    this.changed(tiles);
  }

  /** Blocks that were added or changed. Call it when the game knows them. */
  changed(tiles: readonly RolledTile[] | undefined): void {
    for (const { x, z, die } of tiles ?? []) {
      if (!die) continue;
      const key = `${x},${z}`;
      this.drop(key);
      if (!die.roll) continue;
      const el = build(die.roll, die.face, this.openProfile);
      el.hidden = true;
      this.root.append(el);
      const bar = document.querySelector(".hud-top-strip")?.getBoundingClientRect().bottom ?? 0;
      this.covered = Math.max(0, bar - this.root.getBoundingClientRect().top);
      this.signs.set(key, { el, x, z, face: die.face, until: performance.now() + die.roll.leftMs });
    }
    this.follow();
  }

  private drop(key: string): void {
    this.signs.get(key)?.el.remove();
    this.signs.delete(key);
  }

  private follow(): void {
    const now = performance.now();
    const { clientWidth: w, clientHeight: h } = this.root;
    for (const [key, { el, x, z, face, until }] of this.signs) {
      if (now >= until || this.game.dieFaceAt(x, z) !== face) {
        this.drop(key);
        continue;
      }
      const p = this.game.dieCardAnchor(x, z);
      const seen = p !== null && p.x > -NEAR && p.x < w + NEAR && p.y > -NEAR && p.y < h + NEAR;
      if (el.hidden === seen) el.hidden = !seen;
      if (!seen) continue;
      // On a phone a die easily rolls to the edge: the sign stays on the screen, its tail points at the die.
      const left = clamp(p.x, HALF + 4, w - HALF - 4);
      el.style.transform = `translate(${left.toFixed(1)}px,${clamp(p.y, this.covered + TALL, h).toFixed(1)}px)`;
      el.style.setProperty("--tail", `${clamp(p.x - left, 24 - HALF, HALF - 24).toFixed(1)}px`);
    }
  }
}
