/**
 * Wilds DOM HUD: HP bar, activity chip, right-hand action rail (Eat / Bag / Build),
 * bag sheet, build column, toasts and the knocked-out card. Laid out inside the game
 * canvas so landscape letterboxing never pushes it off screen. Touch first, minimal text.
 */
import type {
  BoardRowWire,
  BoardWire,
  CampZoneWire,
  RankedScoreWire,
  Inventory,
  RankedOutcomeWire,
  SelfWire,
  WildsDefs,
  ZoneWire,
} from "./types.js";

const STYLE_ID = "wilds-hud-style";

const CSS = `
.wilds-hud{position:fixed;inset:0;pointer-events:none;z-index:40;font:500 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#f8fafc}
.wilds-hud *{box-sizing:border-box}
.wilds-top{position:absolute;left:calc(10px + env(safe-area-inset-left,0px));top:calc(var(--wilds-top, 56px) + 6px);display:flex;flex-direction:column;align-items:flex-start;gap:5px;width:min(230px,calc(100% - 110px))}
.wilds-hp{pointer-events:auto;display:flex;align-items:center;gap:6px;width:100%;padding:4px 10px;border-radius:999px;background:rgba(15,23,42,.78);backdrop-filter:blur(6px)}
.wilds-hp-bar{flex:1;height:10px;border-radius:999px;background:rgba(255,255,255,.15);overflow:hidden}
.wilds-hp-fill{height:100%;width:100%;border-radius:999px;background:linear-gradient(90deg,#22c55e,#4ade80);transition:width .2s ease,background .2s}
.wilds-hp-fill.low{background:linear-gradient(90deg,#dc2626,#f87171)}
.wilds-hp-num{text-align:right;font-variant-numeric:tabular-nums;font-size:13px;white-space:nowrap}
.wilds-ping{font-size:11px;opacity:.7;text-align:right;white-space:nowrap}

.wilds-hp.hit{animation:wilds-shake .25s}
@keyframes wilds-shake{0%,100%{transform:none}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.wilds-x{pointer-events:auto;border:0;border-radius:999px;width:32px;height:32px;background:rgba(255,255,255,.14);color:inherit;font-size:16px;cursor:pointer}
.wilds-rail{position:absolute;right:calc(10px + env(safe-area-inset-right,0px));top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:8px}
@media (max-height:500px){.wilds-rail{top:calc(var(--wilds-top, 44px) + 50px);transform:none;gap:6px}.wilds-rail .wilds-btn{width:48px;height:48px;font-size:21px}.wilds-btn small{display:none}}
.wilds-btn{pointer-events:auto;position:relative;width:56px;height:56px;border-radius:18px;border:1px solid rgba(255,255,255,.18);background:rgba(15,23,42,.82);color:#fff;font-size:24px;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.wilds-btn:active{transform:scale(.94)}
.wilds-btn.on{background:#2563eb;border-color:#93c5fd}
.wilds-btn[disabled]{opacity:.45}
.wilds-btn small{position:absolute;bottom:-14px;left:0;right:0;font-size:10px;text-align:center;opacity:.85;text-shadow:0 1px 2px #000}
.wilds-badge{position:absolute;top:-6px;right:-6px;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#f59e0b;color:#111;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}
.wilds-sheet{pointer-events:auto;position:absolute;left:0;right:0;bottom:0;max-height:min(50vh,360px);display:none;flex-direction:column;background:rgba(15,23,42,.96);border-radius:18px 18px 0 0;padding:12px 14px calc(14px + env(safe-area-inset-bottom,0px));box-shadow:0 -8px 30px rgba(0,0,0,.35)}
.wilds-sheet.on{display:flex}
@media (min-width:760px){.wilds-sheet{left:auto;right:84px;bottom:auto;top:50%;transform:translateY(-50%);width:340px;border-radius:18px}}
.wilds-sheet-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.wilds-sheet-head h3{margin:0;font-size:16px}
.wilds-sheet-body{overflow:auto;-webkit-overflow-scrolling:touch}
.wilds-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:6px}
.wilds-cell{position:relative;height:52px;border:0;border-radius:12px;background:rgba(255,255,255,.07);color:inherit;font-size:26px;line-height:52px;text-align:center;padding:0;cursor:pointer;touch-action:manipulation}
.wilds-cell em{position:absolute;right:4px;bottom:2px;font:700 12px/1 system-ui,sans-serif;font-style:normal;font-variant-numeric:tabular-nums;text-shadow:0 1px 2px #000}
.wilds-menu{pointer-events:auto;position:fixed;z-index:70;min-width:150px;padding:6px;border-radius:14px;background:rgba(15,23,42,.97);box-shadow:0 10px 30px rgba(0,0,0,.45);font:500 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#f8fafc}
.wilds-menu b{display:block;padding:6px 10px 4px;font-size:12px;opacity:.7;font-weight:600}
.wilds-menu button{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.wilds-menu button:hover,.wilds-menu button:active{background:rgba(255,255,255,.1)}
.wilds-hurt{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 70px 18px rgba(239,68,68,.85)}
.wilds-hurt.on{animation:wilds-hurt .45s ease-out}
@keyframes wilds-hurt{0%{opacity:1}100%{opacity:0}}
.wilds-item{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;border-radius:12px;background:rgba(255,255,255,.07)}
.wilds-item b{font-size:24px;line-height:1}
.wilds-item span{font-size:12px;opacity:.85;text-align:center}
.wilds-item em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}
.wilds-hint{font-size:13px;opacity:.8;margin:10px 2px 0}
.wilds-row{display:flex;gap:8px;margin-top:10px}
.wilds-pill{pointer-events:auto;flex:1;min-height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:inherit;font:inherit;cursor:pointer}
.wilds-buildbar{pointer-events:auto;position:absolute;right:calc(10px + env(safe-area-inset-right,0px));top:calc(var(--wilds-top, 44px) + 50px);max-height:calc(100% - var(--wilds-top, 44px) - var(--wilds-bottom, 10px) - 60px);display:none;flex-direction:column;align-items:center;gap:4px;padding:4px;border-radius:16px;background:rgba(15,23,42,.88)}
.wilds-buildbar.on{display:flex}
.wilds-hud.building .wilds-rail{display:none}
.wilds-blocks{display:flex;flex-direction:column;gap:4px;overflow-y:auto;min-height:0;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.wilds-blocks::-webkit-scrollbar{display:none}
.wilds-blk{flex:none;width:46px;height:52px;border-radius:12px;border:2px solid transparent;background:rgba(255,255,255,.06);color:inherit;padding:3px 0 0;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;touch-action:manipulation}
.wilds-blk i{width:24px;height:24px;border-radius:6px;box-shadow:inset 0 -5px 0 rgba(0,0,0,.25)}
.wilds-blk span{font-size:9px;line-height:1;white-space:nowrap;letter-spacing:-.02em}
.wilds-blk span .short{color:#fca5a5}
.wilds-blk.armed{border-color:#93c5fd;background:rgba(37,99,235,.4)}
.wilds-blk.poor{opacity:.4}
.wilds-bb{flex:none;width:46px;height:40px;border-radius:12px;border:0;background:rgba(255,255,255,.1);color:inherit;font-size:20px;cursor:pointer;touch-action:manipulation}
.wilds-bb.on{background:#b91c1c}
@media (max-height:500px){.wilds-buildbar{top:auto;max-height:none;bottom:var(--hud-nimiq-pay-bottom-inset, 10px);right:calc(84px + env(safe-area-inset-right,0px));max-width:calc(100% - 320px);flex-direction:row}.wilds-blocks{flex-direction:row;overflow-x:auto;overflow-y:hidden}.wilds-bb{height:52px}}
.wilds-toasts{display:flex;flex-direction:column;align-items:center;gap:6px}
.wilds-toast{padding:7px 12px;border-radius:10px;background:rgba(15,23,42,.88);font-size:13px;animation:wilds-in .18s ease-out;max-width:100%}
.wilds-toast.warn{background:rgba(127,29,29,.92)}
@keyframes wilds-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.wilds-modal{pointer-events:auto;position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);z-index:60;padding:16px}
.wilds-card{width:min(340px,100%);background:#0f172a;color:#f8fafc;border-radius:18px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.5);font:500 14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
.wilds-card h3{margin:0 0 6px;font-size:18px}
.wilds-card p{margin:0 0 12px;opacity:.85}
.wilds-card .wilds-items{margin-bottom:14px}
.wilds-card .wilds-row button{min-height:48px}
.wilds-card .primary{background:#2563eb;border-color:#93c5fd}
.wilds-zone{pointer-events:auto;display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(15,23,42,.7);font-size:12px;white-space:nowrap}
.wilds-zone b{font-weight:700}
.wilds-zone i{font-style:normal;opacity:.7}
.wilds-abilities{pointer-events:auto;display:flex;flex-wrap:wrap;gap:4px;max-width:100%}
.wilds-ab{border:0;min-width:34px;height:30px;padding:0 7px;border-radius:999px;background:rgba(88,28,135,.82);color:#fff;font:600 13px/1 system-ui,sans-serif;display:flex;align-items:center;gap:3px;cursor:pointer;touch-action:manipulation}
.wilds-ab sup{font-size:10px;opacity:.9}
.wilds-ab.new{background:linear-gradient(135deg,#f59e0b,#facc15);color:#1c1917;animation:wilds-glow 1.1s ease-in-out infinite}
@keyframes wilds-glow{0%,100%{box-shadow:0 0 0 0 rgba(250,204,21,.7)}50%{box-shadow:0 0 0 6px rgba(250,204,21,0)}}
.wilds-camp{display:none;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;background:rgba(120,83,20,.82);color:#fef3c7;font:600 12px/1.2 system-ui,sans-serif;white-space:nowrap}
.wilds-camp.on{display:flex}
.wilds-btn .cd{position:absolute;inset:0;border-radius:18px;background:rgba(0,0,0,.55);transform-origin:bottom;pointer-events:none}
.wilds-kicker{font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;margin-bottom:2px}
.wilds-lost{display:flex;flex-wrap:wrap;gap:4px 10px;margin:0 0 14px;font-size:15px;font-variant-numeric:tabular-nums}
.wilds-card .sub{font-size:13px;opacity:.7;margin:0 0 12px}
.wilds-ranked{display:none;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;background:rgba(180,83,9,.88);color:#fff7ed;font:700 12px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.wilds-ranked.on{display:flex}
.wilds-cs{width:min(340px,100%);border-radius:10px;overflow:hidden;background:#1F2348;color:#fff;box-shadow:0 20px 50px rgba(0,0,0,.55);font-family:"Mulish","Muli",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-user-select:none;user-select:none}
.wilds-cs-h{padding:16px 16px 14px;background:radial-gradient(120% 140% at 100% 0%,#260133 0%,#1F2348 60%)}
.wilds-cs-h small{display:block;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.5)}
.wilds-cs-h b{display:block;font-size:20px;font-weight:800;margin-top:2px}
.wilds-cs-h b span{color:#E9B213}
.wilds-cs-b{padding:4px 16px 16px}
.wilds-cs-l{font-size:12px;font-weight:800;color:rgba(255,255,255,.55);margin:12px 0 8px}
.wilds-hexes{display:flex;gap:4px}
.wilds-hex{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:default;touch-action:manipulation}
.wilds-hex i{width:38px;height:34px;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%);background:rgba(255,255,255,.12);display:grid;place-items:center;font-size:13px;font-weight:800;font-style:normal;color:rgba(255,255,255,.4)}
.wilds-hex span{max-width:100%;font-size:10.5px;font-weight:700;color:rgba(255,255,255,.35);text-align:center;line-height:1.15;overflow-wrap:anywhere}
.wilds-hex.open{cursor:pointer}
.wilds-hex.open i{background:linear-gradient(135deg,#0582CA,#265DD7);color:#fff}
.wilds-hex.open span{color:rgba(255,255,255,.8)}
.wilds-hex.open:active i{transform:scale(.92)}
.wilds-hex.here i{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348}
.wilds-hex.here span{color:#fff}
.wilds-cs-lock{margin:8px 0 0;font-size:12px;font-weight:700;color:#EC991C;text-align:center}
.wilds-cs-card{margin-top:14px;padding:12px;border-radius:8px;background:rgba(255,255,255,.07)}
.wilds-score{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:14px;line-height:1.9}
.wilds-score span{font-weight:700;color:rgba(255,255,255,.55)}
.wilds-score b{font-weight:800;font-variant-numeric:tabular-nums;text-align:right}
.wilds-score b.none{color:rgba(255,255,255,.35)}
.wilds-score b em{font-style:normal;color:#E9B213;margin-left:6px}
.wilds-cs-go{display:block;width:100%;height:42px;margin-top:10px;border:0;border-radius:21px;background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348;font:800 14px "Mulish","Muli",system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.wilds-cs-go:active{transform:scale(.98)}
.wilds-cs-row{display:flex;gap:8px;margin-top:10px}
.wilds-cs-ghost{flex:1;height:42px;border-radius:21px;border:2px solid rgba(255,255,255,.2);background:none;color:#fff;font:800 13px "Mulish","Muli",system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.wilds-tabs{display:flex;gap:6px;margin:4px 0 10px}
.wilds-tabs button{flex:1;min-height:36px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:transparent;color:inherit;font:inherit;cursor:pointer}
.wilds-tabs button.on{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.35)}
.wilds-board{width:min(400px,100%);max-height:calc(100vh - 32px);overflow:auto}
.wilds-rows{display:flex;flex-direction:column;gap:3px}
.wilds-rowx{display:grid;grid-template-columns:28px 1fr auto;align-items:center;gap:8px;padding:7px 8px;border-radius:10px;background:rgba(255,255,255,.05);font-size:13px}
.wilds-rowx.me{background:rgba(37,99,235,.35);outline:1px solid rgba(147,197,253,.6)}
.wilds-rowx b{font-variant-numeric:tabular-nums;text-align:center;opacity:.85}
.wilds-rowx span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wilds-rowx span i{display:block;font-style:normal;font-size:11px;opacity:.65}
.wilds-rowx em{font-style:normal;font-variant-numeric:tabular-nums;font-weight:600}
.wilds-gap{text-align:center;opacity:.4;font-size:12px;line-height:1}
.wilds-result{display:flex;align-items:baseline;gap:10px;margin:0 0 12px;padding:10px 12px;border-radius:12px;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.35)}
.wilds-result b{font-size:22px;font-variant-numeric:tabular-nums}
.wilds-result span{font-size:13px;opacity:.85}
.wilds-hud,.wilds-modal,.wilds-menu{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.wilds-top,.wilds-rail{transition:opacity .8s ease}
.wilds-hud.intro .wilds-top,.wilds-hud.intro .wilds-rail{opacity:0}
.wilds-intro{position:absolute;inset:0;pointer-events:none;overflow:hidden;display:none}
.wilds-intro.on{display:block}
.wilds-mist{position:absolute;inset:-20%;background:radial-gradient(ellipse at center,rgba(223,230,255,.6) 0,rgba(223,230,255,.9) 45%,#fff 80%);opacity:0;transform:scale(1.4);transition:opacity 1.1s ease,transform 1.6s ease}
.wilds-intro.mist .wilds-mist{opacity:1;transform:none;transition:none}
.wilds-intro-t{position:absolute;left:0;right:0;top:32%;text-align:center;opacity:0;transform:translateY(8px);transition:opacity .8s ease,transform .8s ease;font-family:Muli,Mulish,system-ui,sans-serif}
.wilds-intro-t small{display:block;font-size:12px;font-weight:800;letter-spacing:.3em;color:#E9B213;text-shadow:0 1px 6px rgba(0,0,0,.7)}
.wilds-intro-t b{display:block;font-size:clamp(30px,8vw,46px);font-weight:800;line-height:1.15;color:var(--zc,#fff);text-shadow:0 2px 14px rgba(0,0,0,.7),0 0 22px var(--zg,transparent)}
.wilds-intro.title .wilds-intro-t{opacity:1;transform:none}
.wilds-pick{pointer-events:auto;position:absolute;left:0;right:0;bottom:calc(var(--wilds-bottom,10px) + 8px);display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 12px;font-family:Muli,Mulish,system-ui,sans-serif;transition:opacity .3s ease,transform .3s ease}
.wilds-pick.out{opacity:0;transform:translateY(14px);pointer-events:none}
.wilds-pick-row{display:flex;gap:14px}
.wilds-phex{position:relative;width:86px;height:98px;border:0;padding:0;background:none;color:#fff;display:grid;place-items:center;cursor:pointer;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45));opacity:0;transform:scale(.4) rotate(-30deg);transition:transform .4s cubic-bezier(.2,1.4,.5,1),opacity .3s;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.wilds-pick.in .wilds-phex{opacity:1;transform:none}
.wilds-pick.in .wilds-phex:nth-child(2){transition-delay:.09s}
.wilds-pick.in .wilds-phex:nth-child(3){transition-delay:.18s}
.wilds-phex svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.wilds-phex polygon{fill:url(#wilds-g-blue);stroke:url(#wilds-g-blue);stroke-width:16;stroke-linejoin:round}
.wilds-phex.sel polygon{fill:url(#wilds-g-gold);stroke:url(#wilds-g-gold)}
.wilds-pick.in .wilds-phex.sel{transform:scale(1.12);transition-delay:0s}
.wilds-phex .ic{position:relative;font-size:32px;line-height:1}
.wilds-phex .st{position:absolute;left:0;right:0;bottom:16px;text-align:center;font-size:11px;font-weight:800}
.wilds-phex.sel .st{color:#1F2348}
.wilds-pick-info{min-width:min(260px,100%);max-width:100%;min-height:52px;padding:8px 14px;border-radius:14px;background:rgba(31,35,72,.94);text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.45);opacity:0;transition:opacity .3s .2s}
.wilds-pick.in .wilds-pick-info{opacity:1}
.wilds-pick-info b{display:block;font-size:15px;font-weight:800}
.wilds-pick-info b em{margin-left:5px;font-style:normal;font-size:12px;color:#E9B213}
.wilds-pick-info span{display:block;font-size:12.5px;opacity:.8}
.wilds-pick-go{height:42px;padding:0 30px;border:0;border-radius:21px;background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348;font:800 14px Muli,Mulish,system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4);touch-action:manipulation;transition:opacity .25s}
.wilds-pick-go:disabled{opacity:.35;cursor:default}
@media (max-width:420px){.wilds-pick-row{gap:8px}.wilds-phex{width:74px;height:84px}.wilds-phex .ic{font-size:28px}.wilds-phex .st{bottom:13px}}
@media (max-height:500px){.wilds-pick{gap:5px}.wilds-phex{width:62px;height:70px}.wilds-phex .ic{font-size:24px}.wilds-phex .st{bottom:10px;font-size:10px}.wilds-pick-info{min-height:0;padding:5px 12px}.wilds-pick-go{height:36px}}
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Stop taps on HUD controls from reaching the game canvas underneath. */
function shield(e: HTMLElement): HTMLElement {
  for (const ev of ["pointerdown", "pointerup", "click", "touchstart", "wheel"]) {
    e.addEventListener(ev, (x) => x.stopPropagation(), { passive: true });
  }
  return e;
}

export function formatCostHtml(cost: Inventory, defs: WildsDefs, have?: Inventory): string {
  return Object.entries(cost)
    .map(([id, n]) => {
      const short = have && (have[id] ?? 0) < (n ?? 0);
      const icon = defs.items[id]?.icon ?? id;
      return `<span class="${short ? "short" : ""}">${n}${icon}</span>`;
    })
    .join(" ");
}

export type WildsHudActions = {
  onArmRecipe(recipe: string | null): void;
  onToggleRemove(on: boolean): void;
  onBuildOpen(open: boolean): void;
  onEat(): void;
  onPickAbility(id: string): void;
  /** Screen rect of the game canvas; the HUD is laid out inside it (landscape letterboxing). */
  frameRect(): DOMRect | null;
};

const INTRO_MS = 3000;

/** Zone title colour (and glow) by zone index: Meadow, Mire, Crystal Hollow, Ember Ridge, Frostfell, Stormcrown. */
const ZONE_TINT: Record<number, [string, string]> = {
  1: ["#9BE36D", "rgba(95,191,58,.55)"],
  2: ["#B5C96A", "rgba(107,122,42,.55)"],
  3: ["#C9A8FF", "rgba(138,92,255,.55)"],
  4: ["#FF9548", "rgba(255,90,0,.55)"],
  5: ["#F2F8FF", "rgba(159,212,255,.65)"],
  6: ["#FFD84A", "rgba(127,140,255,.55)"],
};

const HEX_SVG =
  '<svg viewBox="0 0 86 98" aria-hidden="true"><polygon points="43,9 76,28 76,70 43,89 10,70 10,28"/></svg>';
const HEX_DEFS =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  '<linearGradient id="wilds-g-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0582CA"/><stop offset="1" stop-color="#265DD7"/></linearGradient>' +
  '<linearGradient id="wilds-g-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD24A"/><stop offset="1" stop-color="#E9B213"/></linearGradient>' +
  "</defs></svg>";

/** No browser context menu on Wilds HUD, cards or menus (the canvas has its own handler). */
function blockContextMenu(e: MouseEvent): void {
  const t = e.target;
  if (t instanceof Element && t.closest(".wilds-hud,.wilds-modal,.wilds-menu")) e.preventDefault();
}

export class WildsHud {
  private readonly root: HTMLElement;
  private readonly hp: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpNum: HTMLElement;
  private readonly ping: HTMLElement;
  private readonly hurt: HTMLElement;
  private menu: HTMLElement | null = null;
  private readonly toasts: HTMLElement;
  private readonly bagBtn: HTMLButtonElement;
  private readonly bagBadge: HTMLElement;
  private readonly buildBtn: HTMLButtonElement;
  private readonly eatBtn: HTMLButtonElement;
  private readonly eatBadge: HTMLElement;
  private readonly eatCd: HTMLElement;
  private readonly zoneChip: HTMLElement;
  private readonly campChip: HTMLElement;
  private readonly rankedChip: HTMLElement;
  /** Ranked clock, re-based on each `wildsSelf`. */
  private rankedSince: number | null = null;
  private stoneModal: HTMLElement | null = null;
  private boardModal: HTMLElement | null = null;
  private readonly abilityRow: HTMLElement;
  /** Ability picker (hexagons at the bottom), only while standing in a safe camp. */
  private pick: HTMLElement | null = null;
  private pickKey = "";
  /** Offer just picked: ignore it if a stale update shows it again before the server's reply. */
  private pickedKey = "";
  private inCamp = false;
  /** Zone title card: shown on arrival; the picker waits until it has faded. */
  private readonly intro: HTMLElement;
  private readonly introName: HTMLElement;
  private introTimers: number[] = [];
  private introUntil = 0;
  private eatReadyAt = 0;
  private eatCdMs = 4000;
  private readonly sheet: HTMLElement;
  private readonly sheetTitle: HTMLElement;
  private readonly sheetBody: HTMLElement;
  private readonly buildBar: HTMLElement;
  private readonly blockList: HTMLElement;
  private readonly removeBtn: HTMLButtonElement;
  private panel: "bag" | null = null;
  private buildOpen = false;
  private lastArmed: string | null = null;
  private frameKey = "";
  private self: SelfWire | null = null;
  private defs: WildsDefs | null = null;
  private armed: string | null = null;
  private removeMode = false;
  private raf = 0;
  private mounted = false;

  constructor(private readonly actions: WildsHudActions) {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement("style");
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.root = el("div", "wilds-hud");
    const top = el("div", "wilds-top");
    this.hp = shield(el("div", "wilds-hp"));
    this.hp.append(el("span", undefined, "❤️"));
    const bar = el("div", "wilds-hp-bar");
    this.hpFill = el("div", "wilds-hp-fill");
    bar.append(this.hpFill);
    this.hpNum = el("span", "wilds-hp-num", "100/100");
    this.ping = el("span", "wilds-ping", "");
    this.hp.append(bar, this.hpNum, this.ping);

    this.hurt = el("div", "wilds-hurt");
    this.toasts = el("div", "wilds-toasts");
    this.zoneChip = shield(el("div", "wilds-zone"));
    this.abilityRow = shield(el("div", "wilds-abilities"));
    this.campChip = el("div", "wilds-camp", "🏕️ Safe camp - enemies can't reach you here");
    this.rankedChip = el("div", "wilds-ranked");
    top.append(this.zoneChip, this.rankedChip, this.campChip, this.hp, this.abilityRow, this.toasts);

    const rail = el("div", "wilds-rail");
    this.bagBtn = this.railButton("🎒", "Bag", () => this.togglePanel("bag"));
    this.bagBadge = el("span", "wilds-badge", "0");
    this.bagBtn.append(this.bagBadge);
    this.buildBtn = this.railButton("🔨", "Build", () => (this.buildOpen ? this.exitBuild() : this.openBuild()));
    this.eatBtn = this.railButton("🍽️", "Eat", () => this.actions.onEat());
    this.eatBadge = el("span", "wilds-badge", "0");
    this.eatCd = el("span", "cd");
    this.eatBtn.append(this.eatBadge, this.eatCd);
    rail.append(this.eatBtn, this.bagBtn, this.buildBtn);

    this.sheet = shield(el("div", "wilds-sheet"));
    const head = el("div", "wilds-sheet-head");
    this.sheetTitle = el("h3");
    const close = el("button", "wilds-x", "✕");
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => this.togglePanel(null));
    head.append(this.sheetTitle, close);
    this.sheetBody = el("div", "wilds-sheet-body");
    this.sheet.append(head, this.sheetBody);

    // Build column (replaces the rail while open): close, remove toggle, block swatches with cost.
    this.buildBar = shield(el("div", "wilds-buildbar"));
    this.blockList = el("div", "wilds-blocks");
    this.removeBtn = el("button", "wilds-bb", "🗑️");
    this.removeBtn.setAttribute("aria-label", "Remove my blocks");
    this.removeBtn.addEventListener("click", () => this.setRemoveMode(!this.removeMode));
    const done = el("button", "wilds-bb", "✕");
    done.setAttribute("aria-label", "Done building");
    done.addEventListener("click", () => this.exitBuild());
    this.buildBar.append(done, this.removeBtn, this.blockList);

    this.intro = el("div", "wilds-intro");
    const introText = el("div", "wilds-intro-t");
    this.introName = el("b");
    introText.append(el("small", undefined, "WILDS"), this.introName);
    this.intro.append(el("div", "wilds-mist"), introText);

    this.root.innerHTML = HEX_DEFS;
    this.root.append(this.hurt, top, rail, this.sheet, this.buildBar, this.intro);
  }

  private railButton(icon: string, label: string, onClick: () => void): HTMLButtonElement {
    const b = el("button", "wilds-btn", icon);
    b.setAttribute("aria-label", label);
    b.append(el("small", undefined, label));
    b.addEventListener("click", onClick);
    shield(b);
    return b;
  }

  mount(): void {
    if (this.mounted) return;
    this.mounted = true;
    document.body.appendChild(this.root);
    document.addEventListener("contextmenu", blockContextMenu, true);
    const loop = () => {
      this.tickActivity();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  unmount(): void {
    if (!this.mounted) return;
    this.mounted = false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener("contextmenu", blockContextMenu, true);
    this.root.remove();
    this.panel = null;
    this.armed = null;
    this.removeMode = false;
    this.buildOpen = false;
    this.frameKey = "";
    this.sheet.classList.remove("on");
    this.buildBar.classList.remove("on");
    this.toasts.replaceChildren();
    this.closeMenu();
    this.pick?.remove();
    this.pick = null;
    this.pickKey = "";
    this.inCamp = false;
    for (const t of this.introTimers) clearTimeout(t);
    this.introTimers = [];
    this.introUntil = 0;
    this.intro.className = "wilds-intro";
    this.root.classList.remove("intro");
    this.closeStone();
    this.boardModal?.remove();
    this.boardModal = null;
    this.rankedSince = null;
    this.rankedChip.classList.remove("on");
  }

  /** Extra full-frame layer (damage numbers), kept under the HUD controls and zone title. */
  addLayer(layer: HTMLElement): void {
    if (layer.parentElement !== this.root) this.root.insertBefore(layer, this.hurt.nextSibling);
  }

    setZone(zone: ZoneWire): void {
    this.zoneChip.replaceChildren(
      el("i", undefined, `Zone ${zone.index}/${zone.total}`),
      el("b", undefined, zone.name)
    );
  }

  /** Show or hide the Build button (building is server-gated, currently off). */
  setBuildingEnabled(on: boolean): void {
    this.buildBtn.style.display = on ? "" : "none";
    if (!on && this.buildOpen) this.exitBuild();
  }

  setDefs(defs: WildsDefs): void {
    this.defs = defs;
    this.render();
  }

  setSelf(self: SelfWire): void {
    const prevHp = this.self?.hp ?? self.hp;
    this.self = self;
    const f = Math.max(0, Math.min(1, self.hp / Math.max(1, self.maxHp)));
    this.hpFill.style.width = `${f * 100}%`;
    this.hpFill.classList.toggle("low", f <= 0.3);
    this.hpNum.textContent = `${self.hp}/${self.maxHp}`;
    if (self.hp < prevHp) {
      this.hp.classList.remove("hit");
      void this.hp.offsetWidth;
      this.hp.classList.add("hit");
    }
    let total = 0;
    for (const n of Object.values(self.inv)) total += n ?? 0;
    this.bagBadge.textContent = String(total);
    this.bagBadge.style.display = total > 0 ? "" : "none";
    const food = self.inv.cookedFish ?? 0;
    this.eatBadge.textContent = String(food);
    this.eatBadge.style.display = food > 0 ? "" : "none";
    this.eatBtn.style.display = food > 0 || (self.inv.fish ?? 0) > 0 ? "" : "none";
    this.eatBtn.disabled = food <= 0;
    this.eatReadyAt = performance.now() + self.eatInMs;
    this.rankedSince = self.ranked.active ? performance.now() - self.ranked.elapsedMs : null;
    this.rankedChip.classList.toggle("on", self.ranked.active);
    this.syncPick();
    this.renderAbilities(self);
    this.render();
  }

  /** Standing in the zone's safe camp (shown as a chip under the zone name). */
  setInCamp(on: boolean): void {
    if (on === this.inCamp) return;
    this.inCamp = on;
    this.campChip.classList.toggle("on", on);
    this.syncPick();
  }

  /**
   * Arrival in a zone: mist over the room switch, then the zone name in the zone's colour
   * while the HUD fades in. Ability picks wait until it is done.
   */
  showIntro(zone: ZoneWire): void {
    for (const t of this.introTimers) clearTimeout(t);
    const [color, glow] = ZONE_TINT[zone.index] ?? ["#ffffff", "rgba(255,255,255,.4)"];
    this.intro.style.setProperty("--zc", color);
    this.intro.style.setProperty("--zg", glow);
    this.introName.textContent = zone.name;
    this.intro.className = "wilds-intro on mist";
    this.root.classList.add("intro");
    this.introUntil = performance.now() + INTRO_MS;
    this.syncPick();
    const at = (ms: number, fn: () => void) => this.introTimers.push(window.setTimeout(fn, ms));
    // Two frames with the mist fully up, so the fade starts from the new room, not the old one.
    at(60, () => this.intro.classList.remove("mist"));
    at(400, () => this.intro.classList.add("title"));
    at(2400, () => {
      this.intro.classList.remove("title");
      this.root.classList.remove("intro");
    });
    at(INTRO_MS, () => {
      this.intro.className = "wilds-intro";
      this.syncPick();
    });
  }

  private renderAbilities(self: SelfWire): void {
    const defs = this.defs;
    this.abilityRow.replaceChildren();
    if (!defs) return;
    for (const [id, n] of Object.entries(self.run.abilities)) {
      if (!n) continue;
      const d = defs.abilities[id];
      if (!d) continue;
      const b = el("button", "wilds-ab", d.icon);
      b.setAttribute("aria-label", d.name);
      if (n > 1) b.append(el("sup", undefined, `×${n}`));
      b.addEventListener("click", () => this.toast(`${d.icon} ${d.name}${n > 1 ? ` ×${n}` : ""}: ${d.desc}`));
      this.abilityRow.append(b);
    }
  }

  /**
   * Ability picks are made at a safe camp (players walk back themselves): in camp three
   * hexagons rise from the bottom. Tap one to read it, then Confirm.
   */
  private syncPick(): void {
    const self = this.self;
    const offer = self?.run.offer ?? null;
    const key = offer && self ? `${self.run.offerKind}:${self.run.zone}:${offer.join(",")}` : "";
    const show =
      !!key && key !== this.pickedKey && this.inCamp && this.mounted && !!this.defs && performance.now() >= this.introUntil;
    if (show && this.pick && this.pickKey === key) return;
    if (this.pick) this.dropPick();
    if (show && self && offer) this.buildPick(self, offer, key);
  }

  private dropPick(): void {
    const p = this.pick;
    this.pick = null;
    this.pickKey = "";
    if (!p) return;
    p.classList.add("out");
    setTimeout(() => p.remove(), 320);
  }

  private buildPick(self: SelfWire, offer: string[], key: string): void {
    const defs = this.defs!;
    const wrap = shield(el("div", "wilds-pick"));
    const row = el("div", "wilds-pick-row");
    const info = el("div", "wilds-pick-info");
    const go = el("button", "wilds-pick-go", "Confirm");
    go.disabled = true;
    const hint = () => {
      info.replaceChildren(el("b", undefined, "Pick an ability"), el("span", undefined, "Tap one to read it"));
    };
    hint();
    let chosen: string | null = null;
    const hexes: HTMLButtonElement[] = [];
    for (const id of offer) {
      const d = defs.abilities[id];
      if (!d) continue;
      const have = self.run.abilities[id] ?? 0;
      const stack = d.maxStacks > 1 ? `${have + 1}/${d.maxStacks}` : "";
      const b = el("button", "wilds-phex");
      b.setAttribute("aria-label", d.name);
      b.innerHTML = HEX_SVG;
      b.append(el("span", "ic", d.icon));
      if (stack) b.append(el("span", "st", stack));
      b.addEventListener("click", () => {
        chosen = id;
        for (const h of hexes) h.classList.toggle("sel", h === b);
        const name = el("b", undefined, d.name);
        if (stack) name.append(el("em", undefined, stack));
        info.replaceChildren(name, el("span", undefined, d.desc));
        go.disabled = false;
      });
      hexes.push(b);
      row.append(b);
    }
    go.addEventListener("click", () => {
      if (!chosen) return;
      this.pickedKey = key;
      this.actions.onPickAbility(chosen);
      this.dropPick();
    });
    wrap.append(row, info, go);
    this.root.append(wrap);
    this.pick = wrap;
    this.pickKey = key;
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add("in")));
  }

  setRtt(ms: number): void {
    this.ping.textContent = ms > 0 ? `${Math.round(ms)}ms` : "";
  }

  toast(text: string, tone: "info" | "warn" = "info"): void {
    const t = el("div", `wilds-toast ${tone}`, text);
    this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
    setTimeout(() => t.remove(), tone === "warn" ? 3200 : 2400);
  }

  isArmed(): string | null {
    return this.armed;
  }

  isRemoveMode(): boolean {
    return this.removeMode;
  }

  /** True while the build bar is open (taps on outlined tiles build). */
  isBuilding(): boolean {
    return this.buildOpen;
  }

  /** True if the bag can pay for at least one block. */
  canAffordAny(): boolean {
    return Object.keys(this.defs?.recipes ?? {}).some((id) => this.affordable(id));
  }

  private affordable(id: string): boolean {
    const r = this.defs?.recipes[id];
    if (!r) return false;
    const inv = this.self?.inv ?? {};
    for (const [item, n] of Object.entries(r.cost)) if ((inv[item] ?? 0) < (n ?? 0)) return false;
    return true;
  }

  private openBuild(): void {
    this.panel = null;
    this.buildOpen = true;
    this.removeMode = false;
    const ids = Object.keys(this.defs?.recipes ?? {});
    const pick =
      (this.lastArmed && this.affordable(this.lastArmed) && this.lastArmed) ||
      ids.find((id) => this.affordable(id)) ||
      null;
    this.armed = pick;
    this.actions.onArmRecipe(pick);
    this.actions.onToggleRemove(false);
    this.actions.onBuildOpen(true);
    this.render();
  }

  private exitBuild(): void {
    this.buildOpen = false;
    this.armed = null;
    this.removeMode = false;
    this.actions.onArmRecipe(null);
    this.actions.onToggleRemove(false);
    this.actions.onBuildOpen(false);
    this.render();
  }

  private arm(id: string): void {
    this.armed = id;
    this.lastArmed = id;
    this.removeMode = false;
    this.actions.onToggleRemove(false);
    this.actions.onArmRecipe(id);
    this.render();
  }

  private setRemoveMode(on: boolean): void {
    this.removeMode = on;
    if (on) {
      this.armed = null;
      this.actions.onArmRecipe(null);
    }
    this.actions.onToggleRemove(on);
    this.render();
  }

  private togglePanel(p: "bag" | null): void {
    this.panel = this.panel === p ? null : p;
    if (this.panel && this.buildOpen) this.exitBuild();
    this.render();
  }

  /**
   * Keep the HUD inside the game frame (letterboxed on desktop and landscape phones), below
   * the game's top bar and clear of the avatar button in the bottom-right corner.
   */
  private syncFrame(): void {
    const r = this.actions.frameRect();
    if (!r || r.width <= 0) return;
    const topWrap = document.querySelector(".hud-top-wrap")?.getBoundingClientRect();
    const pm = document.querySelector(".player-menu__trigger-row")?.getBoundingClientRect();
    const top = topWrap && topWrap.height > 0 ? Math.round(topWrap.bottom - r.top) : 56;
    const bottom = pm && pm.height > 0 ? Math.round(r.bottom - pm.top + 8) : 10;
    const key = [r.left, r.top, r.width, r.height, top, bottom].map(Math.round).join(":");
    if (key === this.frameKey) return;
    this.frameKey = key;
    const st = this.root.style;
    st.left = `${Math.round(r.left)}px`;
    st.top = `${Math.round(r.top)}px`;
    st.width = `${Math.round(r.width)}px`;
    st.height = `${Math.round(r.height)}px`;
    st.right = "auto";
    st.bottom = "auto";
    st.setProperty("--wilds-top", `${top}px`);
    st.setProperty("--wilds-bottom", `${bottom}px`);
  }

  private tickActivity(): void {
    this.syncFrame();
    const left = Math.max(0, this.eatReadyAt - performance.now());
    this.eatCd.style.transform = `scaleY(${Math.min(1, left / this.eatCdMs)})`;
    if (this.rankedSince !== null) {
      const text = `🏁 Ranked ${formatClock(performance.now() - this.rankedSince)}`;
      if (this.rankedChip.textContent !== text) this.rankedChip.textContent = text;
    }
  }

  /** Red edge flash when you take damage. */
  flashDamage(): void {
    this.hurt.classList.remove("on");
    void this.hurt.offsetWidth;
    this.hurt.classList.add("on");
  }

  /** Small action menu at a screen point (right-click / long-press on a world object). */
  showMenu(x: number, y: number, title: string, items: Array<{ label: string; run(): void }>): void {
    this.closeMenu();
    const m = shield(el("div", "wilds-menu"));
    m.append(el("b", undefined, title));
    for (const it of items) {
      const b = el("button", undefined, it.label);
      b.type = "button";
      b.addEventListener("click", () => {
        this.closeMenu();
        it.run();
      });
      m.append(b);
    }
    document.body.append(m);
    const r = m.getBoundingClientRect();
    m.style.left = `${Math.max(8, Math.min(x + 6, innerWidth - r.width - 8))}px`;
    m.style.top = `${Math.max(8, Math.min(y + 6, innerHeight - r.height - 8))}px`;
    this.menu = m;
    // Close on the next press anywhere else.
    const away = (e: Event) => {
      if (this.menu && e.target instanceof Node && this.menu.contains(e.target)) return;
      window.removeEventListener("pointerdown", away, true);
      this.closeMenu();
    };
    setTimeout(() => window.addEventListener("pointerdown", away, true), 0);
  }

  closeMenu(): void {
    this.menu?.remove();
    this.menu = null;
  }

  private render(): void {
    const defs = this.defs;
    const inv = this.self?.inv ?? {};
    this.bagBtn.classList.toggle("on", this.panel === "bag");
    this.buildBtn.classList.toggle("on", this.buildOpen);
    this.sheet.classList.toggle("on", this.panel !== null);
    this.buildBar.classList.toggle("on", this.buildOpen);
    this.root.classList.toggle("building", this.buildOpen);
    this.removeBtn.classList.toggle("on", this.removeMode);
    if (defs && this.buildOpen) this.renderBlocks(defs, inv);
    if (!defs || !this.panel) return;
    this.sheetBody.replaceChildren();
    this.sheetTitle.textContent = "Bag";
    const grid = el("div", "wilds-items");
    for (const [id, n] of Object.entries(inv)) {
      if (!n) continue;
      const d = defs.items[id];
      const c = el("button", "wilds-cell", d?.icon ?? "?");
      c.setAttribute("aria-label", d?.name ?? id);
      c.append(el("em", undefined, String(n)));
      c.addEventListener("click", () => this.toast(`${d?.icon ?? ""} ${d?.name ?? id}`));
      grid.append(c);
    }
    this.sheetBody.append(grid.childElementCount === 0 ? el("p", "wilds-hint", "Empty") : grid);
  }

  private renderBlocks(defs: WildsDefs, inv: Inventory): void {
    const scroll = [this.blockList.scrollLeft, this.blockList.scrollTop];
    this.blockList.replaceChildren();
    for (const [id, r] of Object.entries(defs.recipes)) {
      const b = el("button", "wilds-blk");
      b.setAttribute("aria-label", r.name);
      b.title = r.name;
      b.classList.toggle("armed", this.armed === id && !this.removeMode);
      b.classList.toggle("poor", !this.affordable(id));
      const sw = el("i");
      sw.style.background = `#${r.colorRgb.toString(16).padStart(6, "0")}`;
      const cost = el("span");
      cost.innerHTML = formatCostHtml(r.cost, defs, inv);
      b.append(sw, cost);
      b.addEventListener("click", () => {
        if (!this.affordable(id)) {
          this.toast(`${r.name}: ${Object.entries(r.cost).map(([k, n]) => `${n}${defs.items[k]?.icon ?? k}`).join(" ")}`, "warn");
          return;
        }
        this.arm(id);
      });
      this.blockList.append(b);
    }
    this.blockList.scrollLeft = scroll[0]!;
    this.blockList.scrollTop = scroll[1]!;
  }

  /** Summit reached: the first clear, or the end of a ranked run (which comes with its result). */
  showCleared(abilities: number, first: boolean, ranked: RankedOutcomeWire | null): void {
    const card = el("div", "wilds-card");
    card.append(
      el("h3", undefined, "🏔️ Summit reached"),
      el(
        "p",
        "sub",
        first
          ? "The Wilds are cleared. Every zone is open from the camp stones now - keep exploring and getting stronger."
          : `${abilities} abilit${abilities === 1 ? "y" : "ies"} · bag kept`
      )
    );
    if (ranked) card.append(rankedResultBlock(ranked));
    this.showCard(card);
  }

  showKnockedOut(lost: Inventory, defs: WildsDefs | null, ranked: RankedOutcomeWire | null = null): void {
    const card = el("div", "wilds-card");
    card.append(el("h3", undefined, "Knocked out"));
    if (ranked) card.append(rankedResultBlock(ranked));
    const items = Object.entries(lost).filter(([, n]) => (n ?? 0) > 0);
    if (items.length > 0) {
      card.append(el("p", "sub", "Bag left where you fell · 20 min"));
      const row = el("div", "wilds-lost");
      for (const [id, n] of items) row.append(el("span", undefined, `${defs?.items[id]?.icon ?? "?"}${n}`));
      card.append(row);
    }
    this.showCard(card);
  }

  /** A ranked run ended some other way (left the Wilds, or recorded while you were away). */
  showRankedResult(r: RankedOutcomeWire): void {
    const card = el("div", "wilds-card");
    card.append(
      el("div", "wilds-kicker", "Today's ranked run"),
      el("h3", undefined, r.end === "left" ? "You left the Wilds" : "Ranked run over"),
      rankedResultBlock(r)
    );
    this.showCard(card);
  }

  private showCard(card: HTMLElement, onClose?: () => void): HTMLElement {
    const wrap = shield(el("div", "wilds-modal"));
    const row = el("div", "wilds-row");
    const ok = el("button", "wilds-pill primary", "OK");
    ok.addEventListener("click", () => {
      wrap.remove();
      onClose?.();
    });
    row.append(ok);
    card.append(row);
    wrap.append(card);
    wrap.addEventListener("click", (e) => {
      if (e.target === wrap) {
        wrap.remove();
        onClose?.();
      }
    });
    document.body.append(wrap);
    return wrap;
  }

  // ------------------------------------------------------------------ camp stone

  closeStone(): void {
    this.stoneModal?.remove();
    this.stoneModal = null;
  }

  /** Camp stone panel: travel hexes, your ranked score today / yesterday, leaderboard. */
  showCampStone(o: {
    zoneName: string;
    zoneIndex: number;
    self: SelfWire;
    zones: CampZoneWire[];
    today: RankedScoreWire | null;
    yesterday: RankedScoreWire | null;
    onTravel(zone: number): void;
    onRankedStart(): void;
    onBoard(): void;
  }): void {
    this.closeStone();
    const s = o.self;
    const card = el("div", "wilds-cs");
    const head = el("div", "wilds-cs-h");
    const title = el("b", undefined, `${o.zoneName} `);
    title.append(el("span", undefined, "camp"));
    head.append(el("small", undefined, "Camp stone"), title);
    const body = el("div", "wilds-cs-b");

    body.append(el("div", "wilds-cs-l", "Travel to"));
    const hexes = el("div", "wilds-hexes");
    for (const z of o.zones) {
      const b = el("button", `wilds-hex ${z.state}`);
      b.setAttribute("aria-label", z.name);
      b.disabled = z.state !== "open";
      b.append(el("i", undefined, String(z.index)), el("span", undefined, z.name));
      if (z.state === "open") {
        b.addEventListener("click", () => {
          this.closeStone();
          o.onTravel(z.index);
        });
      }
      hexes.append(b);
    }
    body.append(hexes);
    if (s.travel.locked === "grave") body.append(el("p", "wilds-cs-lock", "🎒 Get your bag back to travel"));

    const rc = el("div", "wilds-cs-card");
    const line = (label: string, value: string | null, rank?: number) => {
      const r = el("div", "wilds-score");
      const v = el("b", value ? undefined : "none", value ?? "-");
      if (rank) v.append(el("em", undefined, `#${rank}`));
      r.append(el("span", undefined, label), v);
      return r;
    };
    const fmt = (sc: RankedScoreWire | null) =>
      sc ? `${sc.cleared ? "🏔️ Cleared" : sc.zoneName} · ${formatClock(sc.timeMs)}` : null;
    rc.append(
      s.ranked.active
        ? line("Today", `🏁 ${formatClock(s.ranked.elapsedMs)}`)
        : line("Today", fmt(o.today), o.today?.rank),
      line("Yesterday", fmt(o.yesterday), o.yesterday?.rank)
    );
    if (!s.ranked.active && s.ranked.availableToday && o.zoneIndex === 1) {
      const go = el("button", "wilds-cs-go", "Start ranked run");
      go.addEventListener("click", () => {
        this.closeStone();
        o.onRankedStart();
      });
      rc.append(go);
    }
    body.append(rc);

    const row = el("div", "wilds-cs-row");
    const board = el("button", "wilds-cs-ghost", "Leaderboard");
    board.addEventListener("click", () => {
      this.closeStone();
      o.onBoard();
    });
    const close = el("button", "wilds-cs-ghost", "Close");
    close.addEventListener("click", () => this.closeStone());
    row.append(board, close);
    body.append(row);
    card.append(head, body);

    const wrap = shield(el("div", "wilds-modal"));
    wrap.addEventListener("click", (e) => {
      if (e.target === wrap) this.closeStone();
    });
    wrap.append(card);
    document.body.append(wrap);
    this.stoneModal = wrap;
  }

  showBoard(b: BoardWire): void {
    this.boardModal?.remove();
    const card = el("div", "wilds-card wilds-board");
    card.append(el("h3", undefined, "🏆 Wilds ranked"));
    const tabs = el("div", "wilds-tabs");
    const tToday = el("button", "on", `Today · ${b.day}`);
    const tAll = el("button", undefined, "All time");
    tabs.append(tToday, tAll);
    const body = el("div");
    const render = (which: "today" | "all") => {
      tToday.classList.toggle("on", which === "today");
      tAll.classList.toggle("on", which === "all");
      const list = which === "today" ? b.today : b.allTime;
      const mine = which === "today" ? b.myToday : b.myBest;
      body.replaceChildren();
      if (list.length === 0) {
        body.append(
          el("p", "wilds-note", which === "today" ? "No ranked runs yet today - be the first." : "No ranked runs yet.")
        );
        return;
      }
      const rows = el("div", "wilds-rows");
      for (const r of list) rows.append(boardRow(r, which === "all"));
      if (mine) rows.append(el("div", "wilds-gap", "···"), boardRow(mine, which === "all"));
      body.append(rows);
    };
    tToday.addEventListener("click", () => render("today"));
    tAll.addEventListener("click", () => render("all"));
    render("today");
    card.append(tabs, body);
    this.boardModal = this.showCard(card, () => (this.boardModal = null));
  }

}

export function formatClock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

function depthLabel(r: { cleared: boolean; depth: number; zoneName: string }): string {
  return r.cleared ? "🏔️ Cleared" : `Zone ${r.depth} · ${r.zoneName}`;
}

function rankedResultBlock(r: RankedOutcomeWire): HTMLElement {
  const box = el("div", "wilds-result");
  box.append(el("b", undefined, `#${r.rankToday}`));
  const parts = [depthLabel(r), formatClock(r.timeMs)];
  if (r.personalBest) parts.push("✨ personal best");
  box.append(el("span", undefined, `today · ${parts.join(" · ")}`));
  return box;
}

function boardRow(r: BoardRowWire, showDay: boolean): HTMLElement {
  const row = el("div", `wilds-rowx${r.me ? " me" : ""}`);
  const name = el("span", undefined, r.name);
  name.append(el("i", undefined, showDay ? `${depthLabel(r)} · ${r.day}` : depthLabel(r)));
  row.append(el("b", undefined, String(r.rank)), name, el("em", undefined, formatClock(r.timeMs)));
  return row;
}
