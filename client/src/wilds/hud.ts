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
import { wt, zoneName } from "./i18n.js";
import { TELEGRAM_URL } from "../socialLinks.js";
import telegramIconUrl from "../assets/social/telegram.svg?url";
import { itemIconHtml, itemIconNode } from "./itemIcons.js";

const STYLE_ID = "wilds-hud-style";

const CSS = `
.wilds-hud{position:fixed;inset:0;pointer-events:none;z-index:40;font:500 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#f8fafc}
.wilds-hud *{box-sizing:border-box}
.wilds-top{position:absolute;left:calc(10px + env(safe-area-inset-left,0px));top:calc(var(--wilds-top, 56px) + 6px);display:flex;flex-direction:column;align-items:flex-start;gap:5px;width:min(230px,calc(100% - 110px))}

.wilds-hp.hit{animation:wilds-shake .25s}
@keyframes wilds-shake{0%,100%{transform:none}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.wilds-x{pointer-events:auto;border:0;border-radius:999px;width:32px;height:32px;background:rgba(255,255,255,.14);color:inherit;font-size:16px;cursor:pointer}
.wilds-sheet.on{display:flex}
.wilds-sheet-body{overflow:auto;-webkit-overflow-scrolling:touch}
.wilds-hurt{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 70px 18px rgba(239,68,68,.85)}
.wilds-hurt.on{animation:wilds-hurt .45s ease-out}
@keyframes wilds-hurt{0%{opacity:1}100%{opacity:0}}
.wilds-item{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;border-radius:12px;background:rgba(255,255,255,.07)}
.wilds-item b{font-size:24px;line-height:1}
.wilds-item span{font-size:12px;opacity:.85;text-align:center}
.wilds-item em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}
.wilds-hint{font-size:13px;opacity:.8;margin:10px 2px 0}
.wilds-row{display:flex;gap:8px;margin-top:10px}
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
@keyframes wilds-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.wilds-abilities{pointer-events:auto;display:flex;flex-wrap:wrap;gap:4px;max-width:100%}
@keyframes wilds-glow{0%,100%{box-shadow:0 0 0 0 rgba(250,204,21,.7)}50%{box-shadow:0 0 0 6px rgba(250,204,21,0)}}
.wilds-cs-h b{display:block;font-size:20px;font-weight:800;margin-top:2px}
.wilds-cs-h b span{color:#E9B213}
.wilds-cs-b{padding:4px 16px 16px}
.wilds-cs-l{font-size:12px;font-weight:800;color:rgba(255,255,255,.55);margin:12px 0 8px}
.wilds-hexes{display:flex;gap:4px}
.wilds-hex{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:default;touch-action:manipulation}
.wilds-hex i{width:38px;height:34px;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%);background:rgba(255,255,255,.12);display:grid;place-items:center;font-size:13px;font-weight:800;font-style:normal;color:rgba(255,255,255,.4)}
.wilds-hex span{max-width:calc(100% + 8px);margin:0 -4px;font-size:10px;font-weight:700;letter-spacing:-.01em;color:rgba(255,255,255,.35);text-align:center;line-height:1.15;hyphens:auto;overflow-wrap:anywhere}
.wilds-hex.open{cursor:pointer}
.wilds-hex.open i{background:linear-gradient(135deg,#0582CA,#265DD7);color:#fff}
.wilds-hex.open span{color:rgba(255,255,255,.8)}
.wilds-hex.open:active i{transform:scale(.92)}
.wilds-hex.here i{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348}
.wilds-hex.here span{color:#fff}
.wilds-cs-lock{margin:8px 0 0;font-size:12px;font-weight:700;color:#EC991C;text-align:center}
.wilds-score{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:14px;line-height:1.9}
.wilds-score span{font-weight:700;color:rgba(255,255,255,.55)}
.wilds-score b{font-weight:800;font-variant-numeric:tabular-nums;text-align:right}
.wilds-score b.none{color:rgba(255,255,255,.35)}
.wilds-score b em{font-style:normal;color:#E9B213;margin-left:6px}
.wilds-cs-go{display:block;width:100%;height:42px;margin-top:10px;border:0;border-radius:21px;background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348;font:800 14px "Mulish","Muli",system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.wilds-cs-go:active{transform:scale(.98)}
.wilds-cs-row{display:flex;gap:8px;margin-top:10px}
.wilds-rows{display:flex;flex-direction:column;gap:3px}
.wilds-rowx b{font-variant-numeric:tabular-nums;text-align:center;opacity:.85}
.wilds-rowx span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wilds-rowx span i{display:block;font-style:normal;font-size:11px;opacity:.65}
.wilds-rowx em{font-style:normal;font-variant-numeric:tabular-nums;font-weight:600}
.wilds-gap{text-align:center;opacity:.4;font-size:12px;line-height:1}
.wilds-hud,.wilds-modal,.wilds-menu{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.wilds-top,.wilds-rail{transition:opacity .8s ease}
.wilds-hud.intro .wilds-top,.wilds-hud.intro .wilds-rail{opacity:0}
/* Covers the play area below the game's top bar, a few px past the frame edges so no seam shows. */
.wilds-intro{position:absolute;inset:calc(var(--wilds-top,0px) - 1px) -3px -3px -3px;pointer-events:none;overflow:hidden;display:none}
.wilds-intro.on{display:block}
.wilds-cover{position:absolute;inset:0;background:#05060d;opacity:0;transition:opacity .9s ease}
.wilds-intro.cover .wilds-cover{opacity:1;transition:none}
.wilds-intro.s-mist .wilds-cover{inset:-20%;background:radial-gradient(ellipse at center,rgba(223,230,255,.85) 0,#eef1ff 45%,#fff 80%);transition:opacity 1.3s ease,transform 1.6s ease}
.wilds-intro.s-mist:not(.cover) .wilds-cover{transform:scale(1.4)}
.wilds-intro.s-iris .wilds-cover{opacity:1;transition:none;-webkit-mask:radial-gradient(circle at var(--ix,50%) var(--iy,50%),transparent var(--ir,0px),#000 calc(var(--ir,0px) + 3px));mask:radial-gradient(circle at var(--ix,50%) var(--iy,50%),transparent var(--ir,0px),#000 calc(var(--ir,0px) + 3px))}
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
/* ---- HUD: hex frame (zone / camp / ranked chips, HP, abilities, rail) ---- */
.wilds-top{font-family:Muli,Mulish,system-ui,sans-serif}
.wilds-hexbox{position:relative;isolation:isolate}
.wilds-hexbox::before,.wilds-hexbox::after{content:"";position:absolute;z-index:-1;clip-path:polygon(9px 0,calc(100% - 9px) 0,100% 50%,calc(100% - 9px) 100%,9px 100%,0 50%)}
.wilds-hexbox::before{inset:0;background:var(--hb-edge,#E9B213)}
.wilds-hexbox::after{inset:1.5px;background:var(--hb-fill,#1F2348)}
.wilds-zone{pointer-events:auto;display:flex;align-items:center;gap:6px;padding:5px 15px;font:900 11.5px/1.2 Muli,Mulish,system-ui,sans-serif;white-space:nowrap}
.wilds-zone i{font-style:normal;color:#E9B213}
.wilds-zone b{font-weight:900}
.wilds-camp{display:none;align-items:center;gap:5px;padding:5px 15px;font:900 11.5px/1.2 Muli,Mulish,system-ui,sans-serif;white-space:nowrap;color:#d9f5c0;--hb-edge:#88B04B;--hb-fill:#1d3a2a}
.wilds-camp.on{display:flex}
.wilds-ranked{display:none;align-items:center;gap:5px;padding:5px 15px;font:900 11.5px/1.2 Muli,Mulish,system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;color:#ffe2c4;--hb-edge:#FC8702;--hb-fill:#3a1d10}
.wilds-ranked.on{display:flex}
.wilds-hp{pointer-events:auto;display:flex;align-items:center;gap:7px;width:100%;padding:5px 16px;font:900 12px/1 Muli,Mulish,system-ui,sans-serif}
.wilds-hp-bar{flex:1;display:flex;gap:2px;height:13px;padding:2px;background:#10153a;border-radius:2px}
.wilds-hp-bar i{position:relative;flex:1;background:#232a55;overflow:hidden}
.wilds-hp-bar i b{position:absolute;left:0;top:0;bottom:0;width:100%;background:#4ade80;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25);transition:width .2s ease}
.wilds-hp-bar.low i b{background:#ef4444}
/* Level + XP strip under the HP bar; "+n" floats up from its right end on each gain. */
.wilds-xp{pointer-events:auto;position:relative;display:flex;align-items:center;gap:7px;width:100%;padding:3px 16px;font:900 11px/1 Muli,Mulish,system-ui,sans-serif;--hb-edge:#8a6cff;--hb-fill:#1b1840}
.wilds-xp-lv{white-space:nowrap;color:#d9ccff;font-variant-numeric:tabular-nums}
.wilds-xp-bar{flex:1;height:6px;padding:1px;background:#10153a;border-radius:2px;overflow:hidden}
.wilds-xp-bar b{display:block;height:100%;width:0;background:linear-gradient(90deg,#8a6cff,#c9b6ff);transition:width .35s ease}
.wilds-xp.full .wilds-xp-bar b{background:linear-gradient(90deg,#E9B213,#ffe58a)}
.wilds-xp.pop .wilds-xp-bar b{filter:brightness(1.6)}
.wilds-xp-gain{position:absolute;left:100%;margin-left:6px;top:1px;font:900 12px/1 Muli,Mulish,system-ui,sans-serif;color:#e4d9ff;text-shadow:0 1px 3px #000;white-space:nowrap;pointer-events:none;animation:wilds-xp-up 1.1s ease-out forwards}
.wilds-xp-gain.low{color:#9ca3af}
@keyframes wilds-xp-up{0%{transform:translateY(4px);opacity:0}15%{transform:translateY(-4px);opacity:1}75%{opacity:1}100%{transform:translateY(-16px);opacity:0}}
.wilds-hp-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.wilds-ping{font-size:10px;opacity:.6;text-align:right;white-space:nowrap}
.wilds-ab{position:relative;isolation:isolate;border:0;padding:0;width:30px;height:34px;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:linear-gradient(#FFD24A,#c98a00);color:#fff;font:15px/1 system-ui,sans-serif;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
.wilds-ab::after{content:"";position:absolute;inset:1.5px;z-index:-1;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:linear-gradient(#2d3375,#1F2348)}
.wilds-ab sup{position:absolute;left:0;right:0;bottom:3px;text-align:center;font:900 8.5px/1 Muli,Mulish,system-ui,sans-serif;color:#E9B213}
.wilds-ab.new::after{background:linear-gradient(135deg,#f59e0b,#facc15)}
.wilds-ab.new{animation:wilds-glow 1.1s ease-in-out infinite}
.wilds-rail{position:absolute;right:calc(10px + env(safe-area-inset-right,0px));top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:22px}
.wilds-btn{pointer-events:auto;position:relative;isolation:isolate;width:58px;height:64px;border:0;padding:0;background:none;color:#fff;font-size:24px;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.wilds-btn::before,.wilds-btn::after{content:"";position:absolute;z-index:-1;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
.wilds-btn::before{inset:0;background:linear-gradient(#FFD24A,#c98a00)}
.wilds-btn::after{inset:3px;background:linear-gradient(#2a3070,#1F2348)}
.wilds-btn.on::after{background:linear-gradient(#E9B213,#c98a00)}
.wilds-btn:active{transform:scale(.94)}
.wilds-btn[disabled]{opacity:.45}
.wilds-btn small{position:absolute;bottom:-15px;left:-6px;right:-6px;font:900 10px/1 Muli,Mulish,system-ui,sans-serif;text-align:center;color:#fff;text-shadow:0 1px 2px #000,0 0 4px #000}
.wilds-btn .cd{position:absolute;inset:3px;z-index:0;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:rgba(0,0,0,.55);transform-origin:bottom;pointer-events:none}
.wilds-badge{position:absolute;z-index:1;top:-4px;right:-6px;min-width:22px;height:20px;padding:0 6px;border-radius:999px;background:#E9B213;color:#1F2348;border:2px solid #1F2348;font:900 11px/1 Muli,Mulish,system-ui,sans-serif;display:flex;align-items:center;justify-content:center}
@media (max-height:500px){.wilds-rail{top:calc(var(--wilds-top, 44px) + 50px);transform:none;gap:6px}.wilds-rail .wilds-btn{width:46px;height:52px;font-size:20px}.wilds-btn small{display:none}}

/* ---- Bag: voxel blocks ---- */
.wilds-sheet{pointer-events:auto;position:absolute;left:0;right:0;bottom:0;max-height:min(50vh,360px);display:none;flex-direction:column;padding:12px 14px calc(14px + env(safe-area-inset-bottom,0px));background:#2b3570;border:3px solid #10153a;border-bottom:0;border-radius:8px 8px 0 0;box-shadow:inset 0 4px 0 rgba(255,255,255,.14),0 -6px 0 rgba(0,0,0,.25);font-family:Muli,Mulish,system-ui,sans-serif}
@media (min-width:760px){.wilds-sheet{left:auto;right:84px;bottom:auto;top:50%;transform:translateY(-50%);width:340px;border-bottom:3px solid #10153a;border-radius:6px;box-shadow:inset 0 4px 0 rgba(255,255,255,.14),inset 0 -6px 0 rgba(0,0,0,.3),0 8px 0 rgba(0,0,0,.35)}}
.wilds-sheet-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.wilds-sheet-head h3{margin:0;font:900 16px/1 Muli,Mulish,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.5px;text-shadow:0 2px 0 #10153a}
.wilds-sheet .wilds-x{width:30px;height:30px;border-radius:4px;background:#ef4444;border:2px solid #10153a;box-shadow:inset 0 -3px 0 rgba(0,0,0,.3);font:900 13px/1 Muli,Mulish,system-ui,sans-serif}
.wilds-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:6px}
.wilds-cell{position:relative;height:52px;border-radius:4px;background:#1d2552;border:2px solid #10153a;box-shadow:inset 0 3px 0 rgba(0,0,0,.35);color:inherit;font-size:26px;line-height:48px;text-align:center;padding:0;cursor:pointer;touch-action:manipulation}
.wilds-cell.sel{background:#FFD24A}
.wilds-cell em{position:absolute;right:4px;bottom:2px;font:900 12px/1 Muli,Mulish,system-ui,sans-serif;font-style:normal;font-variant-numeric:tabular-nums;color:#fff;text-shadow:0 1px 0 #000,0 -1px 0 #000,1px 0 0 #000,-1px 0 0 #000}
.wilds-bag-foot{margin-top:10px;padding:7px 10px;background:#1d2552;border:2px solid #10153a;border-radius:4px;font:800 12.5px/1.2 Muli,Mulish,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wilds-bag-foot b{color:#FFD24A}

/* ---- Right-click menu: Nimiq glass ---- */
.wilds-menu{pointer-events:auto;position:fixed;z-index:70;min-width:180px;padding:6px;border-radius:16px;background:rgba(31,35,72,.78);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.4);font:800 14px/1.3 Muli,Mulish,system-ui,sans-serif;color:#fff}
.wilds-menu b{display:block;padding:6px 10px 4px;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#E9B213}
.wilds-menu button{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;min-height:42px;padding:0 12px;border:0;border-radius:12px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;white-space:nowrap}
.wilds-menu button small{font-size:12px;font-weight:700;opacity:.7}
.wilds-menu button:hover,.wilds-menu button:active{background:rgba(255,255,255,.1)}

/* ---- Notices: minimal, one line ---- */
.wilds-toasts{display:flex;flex-direction:column;align-items:flex-start;gap:5px;width:max-content;max-width:calc(100vw - 20px);pointer-events:none}
.wilds-toast{padding:6px 14px;border-radius:999px;background:rgba(8,10,22,.72);font:700 12.5px/1.3 Muli,Mulish,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;animation:wilds-in .18s ease-out}
.wilds-toast.warn{color:#ffb38a}
.wilds-toast.long{white-space:normal;max-width:min(300px,calc(100vw - 20px));border-radius:14px}

/* ---- Cards: Nimiq glass (leaderboard, summit, ranked result); voxel (knocked out) ---- */
.wilds-modal{pointer-events:auto;position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(5,8,20,.5);z-index:60;padding:16px}
.wilds-card{width:min(360px,100%);background:rgba(31,35,72,.8);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:18px;box-shadow:0 14px 40px rgba(0,0,0,.45);color:#fff;font:600 14px/1.4 Muli,Mulish,system-ui,sans-serif}
.wilds-card h3{margin:0 0 6px;font:900 19px/1.2 Muli,Mulish,system-ui,sans-serif}
.wilds-card p{margin:0 0 12px;opacity:.85}
.wilds-card .sub{font-size:13px;opacity:.75;margin:0 0 12px}
.wilds-card .wilds-items{margin-bottom:14px}
.wilds-kicker{font:800 10.5px/1.2 Muli,Mulish,system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#E9B213;margin-bottom:3px}
.wilds-pill{pointer-events:auto;flex:1;min-height:44px;border-radius:22px;border:0;background:rgba(255,255,255,.1);color:inherit;font:800 14px Muli,Mulish,system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.wilds-card .primary{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348}
.wilds-summit{text-align:center}
.wilds-summit .peak{font-size:42px;line-height:1;margin:6px 0 8px}
.wilds-thanks{margin:0 0 4px;padding:12px 14px;border-radius:14px;background:rgba(0,0,0,.22)}
.wilds-thanks strong{display:block;font:900 15px/1.3 Muli,Mulish,system-ui,sans-serif;margin-bottom:4px}
.wilds-thanks p{margin:0 0 10px;font-size:13px;opacity:.85}
.wilds-tg{pointer-events:auto;display:flex;align-items:center;justify-content:center;gap:8px;min-height:40px;border-radius:20px;background:rgba(255,255,255,.12);color:#fff;font:800 13.5px Muli,Mulish,system-ui,sans-serif;text-decoration:none;touch-action:manipulation}
.wilds-tg:hover{filter:brightness(1.08)}
.wilds-tg img{width:22px;height:22px}
.wilds-result{display:flex;align-items:center;justify-content:center;gap:14px;margin:0 0 12px;padding:10px 14px;border-radius:14px;background:rgba(0,0,0,.22);text-align:left}
.wilds-result b{font:900 38px/1 Muli,Mulish,system-ui,sans-serif;font-variant-numeric:tabular-nums;background:linear-gradient(#fff6c8,#E9B213);-webkit-background-clip:text;background-clip:text;color:transparent}
.wilds-result span{font-size:12.5px;line-height:1.5;opacity:.9}
.wilds-result span strong{display:block;font-weight:900}
.wilds-tabs{display:flex;gap:0;margin:6px 0 10px;padding:3px;border-radius:12px;background:rgba(0,0,0,.25)}
.wilds-tabs button{flex:1;min-height:32px;border-radius:10px;border:0;background:transparent;color:inherit;font:800 12.5px Muli,Mulish,system-ui,sans-serif;opacity:.7;cursor:pointer}
.wilds-tabs button.on{background:rgba(255,255,255,.12);opacity:1}
.wilds-board{width:min(400px,100%);max-height:calc(100vh - 32px);overflow:auto}
.wilds-rowx{display:grid;grid-template-columns:28px 1fr auto;align-items:center;gap:8px;padding:7px 10px;border-radius:12px;background:rgba(255,255,255,.05);font-size:13px}
.wilds-rowx.me{background:rgba(233,178,19,.16);box-shadow:inset 0 0 0 1px rgba(233,178,19,.5)}
.wilds-rowx.top b{color:#E9B213}
.wilds-card.voxel{background:#2b3570;backdrop-filter:none;-webkit-backdrop-filter:none;border:3px solid #10153a;border-radius:6px;box-shadow:inset 0 4px 0 rgba(255,255,255,.14),inset 0 -6px 0 rgba(0,0,0,.3),0 8px 0 rgba(0,0,0,.35);text-align:center}
.wilds-card.voxel h3{text-transform:uppercase;letter-spacing:.5px;text-shadow:0 2px 0 #10153a}
.wilds-card.voxel .primary{background:#4ade80;color:#0b3d1a;border:3px solid #10153a;border-radius:5px;box-shadow:inset 0 3px 0 rgba(255,255,255,.25),inset 0 -5px 0 rgba(0,0,0,.25);text-transform:uppercase;font-weight:900}
.wilds-card.voxel .wilds-result{background:#1d2552;border:2px solid #10153a;border-radius:4px}
.wilds-lost{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:0 0 14px}
.wilds-lost span{position:relative;width:52px;height:52px;border-radius:4px;background:#1d2552;border:2px solid #10153a;box-shadow:inset 0 3px 0 rgba(0,0,0,.35);font-size:24px;line-height:48px;text-align:center}
.wilds-lost span em{position:absolute;right:4px;bottom:2px;font:900 12px/1 Muli,Mulish,system-ui,sans-serif;font-style:normal;color:#fff;text-shadow:0 1px 0 #000,0 -1px 0 #000,1px 0 0 #000,-1px 0 0 #000}

/* ---- Camp stone: Nimiq glass ---- */
.wilds-cs{width:min(360px,100%);border-radius:20px;overflow:hidden;background:rgba(31,35,72,.8);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.14);color:#fff;box-shadow:0 14px 40px rgba(0,0,0,.45);font-family:Muli,Mulish,system-ui,sans-serif;-webkit-user-select:none;user-select:none}
.wilds-cs-h{padding:16px 16px 6px}
.wilds-cs-h small{display:block;font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#E9B213}
.wilds-cs-card{margin-top:14px;padding:10px 12px;border-radius:14px;background:rgba(0,0,0,.22)}
.wilds-cs-ghost{flex:1;height:42px;border-radius:21px;border:0;background:rgba(255,255,255,.1);color:#fff;font:800 13px Muli,Mulish,system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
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
/** End of the Wilds: thank the player and ask for ideas in the community Telegram. */
function thanksBlock(): HTMLElement {
  const box = el("div", "wilds-thanks");
  const tg = el("a", "wilds-tg");
  tg.href = TELEGRAM_URL;
  tg.target = "_blank";
  tg.rel = "noopener noreferrer";
  const icon = el("img");
  icon.src = telegramIconUrl;
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  tg.append(icon, wt("summit.telegram"));
  box.append(el("strong", undefined, wt("summit.thanksTitle")), el("p", undefined, wt("summit.thanksBody")), tg);
  return box;
}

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
      return `<span class="${short ? "short" : ""}">${n}${itemIconHtml(id, defs)}</span>`;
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

/**
 * How arriving in a Wilds room looks (see `coverForLoad` / `reveal`). Pick one to compare with
 * `?wildsEntry=title|ready|mist|iris` (remembered in localStorage).
 */
export type WildsEntryStyle = "title" | "ready" | "mist" | "iris";
export const WILDS_ENTRY_STYLES: readonly WildsEntryStyle[] = ["title", "ready", "mist", "iris"];
export const DEFAULT_WILDS_ENTRY_STYLE: WildsEntryStyle = "title";
/** Blocks in the voxel HP bar. */
const HP_SEGMENTS = 10;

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
  private readonly hpBar: HTMLElement;
  private readonly xp: HTMLElement;
  private readonly xpLv: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly hpSegs: HTMLElement[];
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
  private readonly sheetClose: HTMLElement;
  private readonly doneBtn: HTMLElement;
  private readonly introKicker: HTMLElement;
  private zone: ZoneWire | null = null;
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
  private coverStyle: WildsEntryStyle | null = null;
  private coverAt = 0;
  private eatReadyAt = 0;
  private eatCdMs = 4000;
  private readonly sheet: HTMLElement;
  private readonly sheetTitle: HTMLElement;
  private readonly sheetBody: HTMLElement;
  private readonly buildBar: HTMLElement;
  private readonly blockList: HTMLElement;
  private readonly removeBtn: HTMLButtonElement;
  private panel: "bag" | null = null;
  /** Item picked in the bag (named in its footer). */
  private bagSel: string | null = null;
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
    this.hp = shield(el("div", "wilds-hp wilds-hexbox"));
    this.hp.append(el("span", undefined, "❤️"));
    // Segmented (voxel) bar: each block fills its share of the HP.
    const bar = el("div", "wilds-hp-bar");
    this.hpBar = bar;
    this.hpSegs = Array.from({ length: HP_SEGMENTS }, () => {
      const seg = el("i");
      const fill = el("b");
      seg.append(fill);
      bar.append(seg);
      return fill;
    });
    this.hpNum = el("span", "wilds-hp-num", "100/100");
    this.ping = el("span", "wilds-ping", "");
    this.hp.append(bar, this.hpNum, this.ping);

    this.xp = shield(el("div", "wilds-xp wilds-hexbox"));
    this.xpLv = el("span", "wilds-xp-lv", "Lv 1");
    const xpBar = el("div", "wilds-xp-bar");
    this.xpFill = el("b");
    xpBar.append(this.xpFill);
    this.xp.append(this.xpLv, xpBar);

    this.hurt = el("div", "wilds-hurt");
    this.toasts = el("div", "wilds-toasts");
    this.zoneChip = shield(el("div", "wilds-zone wilds-hexbox"));
    this.abilityRow = shield(el("div", "wilds-abilities"));
    this.campChip = el("div", "wilds-camp wilds-hexbox");
    this.rankedChip = el("div", "wilds-ranked wilds-hexbox");
    top.append(this.zoneChip, this.rankedChip, this.campChip, this.hp, this.xp, this.abilityRow, this.toasts);

    const rail = el("div", "wilds-rail");
    this.bagBtn = this.railButton("🎒", () => this.togglePanel("bag"));
    this.bagBadge = el("span", "wilds-badge", "0");
    this.bagBtn.append(this.bagBadge);
    this.buildBtn = this.railButton("🔨", () => (this.buildOpen ? this.exitBuild() : this.openBuild()));
    this.eatBtn = this.railButton("🍽️", () => this.actions.onEat());
    this.eatBadge = el("span", "wilds-badge", "0");
    this.eatCd = el("span", "cd");
    this.eatBtn.append(this.eatBadge, this.eatCd);
    rail.append(this.eatBtn, this.bagBtn, this.buildBtn);

    this.sheet = shield(el("div", "wilds-sheet"));
    const head = el("div", "wilds-sheet-head");
    this.sheetTitle = el("h3");
    const close = el("button", "wilds-x", "✕");
    this.sheetClose = close;
    close.addEventListener("click", () => this.togglePanel(null));
    head.append(this.sheetTitle, close);
    this.sheetBody = el("div", "wilds-sheet-body");
    this.sheet.append(head, this.sheetBody);

    // Build column (replaces the rail while open): close, remove toggle, block swatches with cost.
    this.buildBar = shield(el("div", "wilds-buildbar"));
    this.blockList = el("div", "wilds-blocks");
    this.removeBtn = el("button", "wilds-bb", "🗑️");
    this.removeBtn.addEventListener("click", () => this.setRemoveMode(!this.removeMode));
    const done = el("button", "wilds-bb", "✕");
    this.doneBtn = done;
    done.addEventListener("click", () => this.exitBuild());
    this.buildBar.append(done, this.removeBtn, this.blockList);

    this.intro = el("div", "wilds-intro");
    const introText = el("div", "wilds-intro-t");
    this.introName = el("b");
    this.introKicker = el("small");
    introText.append(this.introKicker, this.introName);
    this.intro.append(el("div", "wilds-cover"), introText);

    this.root.innerHTML = HEX_DEFS;
    this.root.append(this.hurt, top, rail, this.sheet, this.buildBar, this.intro);
    this.relabel();
  }

  /** Fixed labels in the player's language (again after a language switch). */
  relabel(): void {
    const rail: Array<[HTMLElement, string]> = [
      [this.eatBtn, wt("hud.eat")],
      [this.bagBtn, wt("hud.bag")],
      [this.buildBtn, wt("hud.build")],
    ];
    for (const [b, label] of rail) {
      b.setAttribute("aria-label", label);
      const small = b.querySelector("small");
      if (small) small.textContent = label;
    }
    this.campChip.textContent = `🏕️ ${wt("hud.safeCamp")}`;
    this.sheetClose.setAttribute("aria-label", wt("hud.close"));
    this.removeBtn.setAttribute("aria-label", wt("hud.removeBlocks"));
    this.doneBtn.setAttribute("aria-label", wt("hud.doneBuilding"));
    this.introKicker.textContent = wt("hud.introKicker");
    if (this.zone) this.setZone(this.zone);
    if (this.self) this.renderAbilities(this.self);
    this.pickKey = "";
    this.syncPick();
    this.render();
  }

  private railButton(icon: string, onClick: () => void): HTMLButtonElement {
    const b = el("button", "wilds-btn", icon);
    b.append(el("small"));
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
    this.coverStyle = null;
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
    this.zone = zone;
    this.zoneChip.replaceChildren(
      el("i", undefined, wt("hud.zoneOf", { index: zone.index, total: zone.total })),
      el("b", undefined, zoneName(zone.index, zone.name))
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
    this.hpSegs.forEach((seg, k) => {
      seg.style.width = `${Math.max(0, Math.min(1, f * HP_SEGMENTS - k)) * 100}%`;
    });
    this.hpBar.classList.toggle("low", f <= 0.3);
    this.hpNum.textContent = `${self.hp}/${self.maxHp}`;
    // Level and progress to the next one. At the cap the bar stays full and gold; the cap itself
    // is never shown.
    const capped = self.run.xpNext <= 0;
    this.xpLv.textContent = wt("hud.level", { level: self.run.level }, `Lv ${self.run.level}`);
    this.xpFill.style.width = `${capped ? 100 : Math.max(0, Math.min(1, self.run.xp / self.run.xpNext)) * 100}%`;
    this.xp.classList.toggle("full", capped);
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
   * Arrival in a Wilds room, step 1 (on the room `welcome`, before any Wilds content exists):
   * an opaque cover over the game frame, under the global loading screen, so the room is never
   * seen empty. `reveal` lifts it once the zone's trees, rocks and enemies are drawn.
   * The look is one of {@link WildsEntryStyle}.
   */
  coverForLoad(zoneIndex: number, style: WildsEntryStyle): void {
    this.clearIntroTimers();
    this.coverStyle = style;
    this.coverAt = performance.now();
    const [color, glow] = ZONE_TINT[zoneIndex] ?? ["#ffffff", "rgba(255,255,255,.4)"];
    this.intro.style.setProperty("--zc", color);
    this.intro.style.setProperty("--zg", glow);
    this.introName.textContent = zoneName(zoneIndex, "");
    this.intro.style.removeProperty("--ir");
    this.intro.className = `wilds-intro on cover s-${style}`;
    this.root.classList.add("intro");
    this.introUntil = Infinity;
    this.syncPick();
    // Title-first looks show the zone name while the room loads behind the cover.
    if (style === "title" || style === "mist") this.at(style === "title" ? 300 : 150, () => this.intro.classList.add("title"));
  }

  /** True between `coverForLoad` and `reveal`. */
  isCovered(): boolean {
    return this.coverStyle !== null;
  }

  /**
   * Step 2: the zone is drawn behind the cover. `iris` is the player's position in the game
   * frame (px), where the iris look opens from.
   */
  reveal(iris: { x: number; y: number } | null): void {
    const style = this.coverStyle;
    if (!style) return;
    this.coverStyle = null;
    // Title-first: give the name a moment on its own before the room comes up.
    const minTitle = style === "title" ? 1400 : style === "mist" ? 900 : 0;
    const wait = Math.max(0, this.coverAt + minTitle - performance.now());
    this.at(wait, () => this.runReveal(style, iris));
  }

  private runReveal(style: WildsEntryStyle, iris: { x: number; y: number } | null): void {
    const t: Record<WildsEntryStyle, { title: [number, number] | null; hud: number; end: number }> = {
      // black + name -> room fades in -> name out -> HUD
      title: { title: null, hud: 1300, end: 2100 },
      // black until ready -> room fades in -> HUD with the name
      ready: { title: [700, 2300], hud: 700, end: 2900 },
      // name in the mist while loading -> mist clears -> HUD
      mist: { title: null, hud: 1100, end: 2000 },
      // black until ready -> circle opens from the player -> name + HUD
      iris: { title: [350, 2100], hud: 1000, end: 2600 },
    };
    const tl = t[style];
    if (style === "iris") this.openIris(iris, 950);
    else this.intro.classList.remove("cover");
    if (tl.title) {
      const [on, off] = tl.title;
      this.at(on, () => this.intro.classList.add("title"));
      this.at(off, () => this.intro.classList.remove("title"));
    } else {
      this.at(tl.hud - 300, () => this.intro.classList.remove("title"));
    }
    this.at(tl.hud, () => this.root.classList.remove("intro"));
    this.introUntil = performance.now() + tl.end;
    this.at(tl.end, () => {
      this.intro.className = "wilds-intro";
      this.intro.style.removeProperty("--ir");
      this.syncPick();
    });
  }

  private openIris(at: { x: number; y: number } | null, ms: number): void {
    // `at` is in client px; the iris is centred in the cover's own box.
    const box = this.intro.getBoundingClientRect();
    const w = box.width || window.innerWidth;
    const h = box.height || window.innerHeight;
    const x = at ? at.x - box.left : w / 2;
    const y = at ? at.y - box.top : h / 2;
    this.intro.style.setProperty("--ix", `${Math.round(x)}px`);
    this.intro.style.setProperty("--iy", `${Math.round(y)}px`);
    const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 4;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      // Small pop to show where you are, then ease out to the corners.
      const e = k < 0.18 ? (k / 0.18) * 0.07 : 0.07 + 0.93 * (1 - Math.pow(1 - (k - 0.18) / 0.82, 3));
      this.intro.style.setProperty("--ir", `${(e * far).toFixed(1)}px`);
      if (k < 1 && this.intro.classList.contains("s-iris")) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private at(ms: number, fn: () => void): void {
    this.introTimers.push(window.setTimeout(fn, ms));
  }

  private clearIntroTimers(): void {
    for (const t of this.introTimers) clearTimeout(t);
    this.introTimers = [];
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
      b.addEventListener("click", () => this.toast(`${d.icon} ${d.name}${n > 1 ? ` ×${n}` : ""}: ${d.desc}`, "info", true));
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
    const go = el("button", "wilds-pick-go", wt("pick.confirm"));
    go.disabled = true;
    const hint = () => {
      info.replaceChildren(el("b", undefined, wt("pick.title")), el("span", undefined, wt("pick.hint")));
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

  /** "+n" floating up from the XP bar; grey when this zone gives reduced experience. */
  xpGained(amount: number, reduced: boolean): void {
    const g = el("span", `wilds-xp-gain${reduced ? " low" : ""}`, `+${amount}`);
    this.xp.append(g);
    while (this.xp.querySelectorAll(".wilds-xp-gain").length > 3) this.xp.querySelector(".wilds-xp-gain")?.remove();
    setTimeout(() => g.remove(), 1150);
    this.xp.classList.add("pop");
    setTimeout(() => this.xp.classList.remove("pop"), 250);
  }

  setRtt(ms: number): void {
    this.ping.textContent = ms > 0 ? `${Math.round(ms)}ms` : "";
  }

  /** One-line notice; `long` lets a description wrap (ability details). `icon`: an item icon node (see itemIcons) before the text. */
  toast(text: string, tone: "info" | "warn" = "info", long = false, icon?: Node): void {
    const t = el("div", `wilds-toast ${tone}${long ? " long" : ""}`, text);
    if (icon) t.prepend(icon, text ? " " : "");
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

  /** True once the zone-entry intro has finished. */
  introDone(): boolean {
    return performance.now() >= this.introUntil;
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
      const text = `🏁 ${wt("hud.ranked", { clock: formatClock(performance.now() - this.rankedSince) })}`;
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
      // "Attune · 4 Iron, 2 Crystal": action on the left, detail on the right.
      const [main, ...rest] = it.label.split(" · ");
      const b = el("button", undefined, main);
      if (rest.length > 0) b.append(el("small", undefined, rest.join(" · ")));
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
    this.sheetTitle.textContent = wt("bag.title");
    const grid = el("div", "wilds-items");
    const foot = el("div", "wilds-bag-foot");
    const sel = this.bagSel && (inv[this.bagSel] ?? 0) > 0 ? this.bagSel : null;
    const describe = (id: string | null) => {
      const d = id ? defs.items[id] : null;
      if (!id || !d) foot.replaceChildren(document.createTextNode(wt("bag.tapItem")));
      else {
        const name = el("b");
        name.append(itemIconNode(id, defs), ` ${d.name}`);
        foot.replaceChildren(name, document.createTextNode(` · ${inv[id] ?? 0}`));
      }
    };
    for (const [id, n] of Object.entries(inv)) {
      if (!n) continue;
      const d = defs.items[id];
      const c = el("button", `wilds-cell${id === sel ? " sel" : ""}`);
      c.setAttribute("aria-label", d?.name ?? id);
      c.append(d ? itemIconNode(id, defs) : "?", el("em", undefined, String(n)));
      c.addEventListener("click", () => {
        this.bagSel = id;
        for (const x of grid.children) x.classList.toggle("sel", x === c);
        describe(id);
      });
      grid.append(c);
    }
    describe(sel);
    if (grid.childElementCount === 0) this.sheetBody.append(el("p", "wilds-hint", wt("bag.empty")));
    else this.sheetBody.append(grid, foot);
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
          const t = el("span", undefined, `${r.name}: `);
          t.insertAdjacentHTML("beforeend", formatCostHtml(r.cost, defs));
          this.toast("", "warn", false, t);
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
    const card = el("div", "wilds-card wilds-summit");
    card.append(
      el("div", "wilds-kicker", wt("summit.kicker")),
      el("h3", undefined, wt("summit.title")),
      el("div", "peak", "🏔️"),
      el("p", "sub", first ? wt("summit.first") : wt("summit.again", { count: abilities }))
    );
    if (ranked) card.append(rankedResultBlock(ranked));
    card.append(thanksBlock());
    this.showCard(card, undefined, wt("summit.keepExploring"));
  }

  showKnockedOut(lost: Inventory, defs: WildsDefs | null, ranked: RankedOutcomeWire | null = null): void {
    const card = el("div", "wilds-card voxel");
    card.append(el("h3", undefined, wt("ko.title")));
    if (ranked) card.append(rankedResultBlock(ranked));
    const items = Object.entries(lost).filter(([, n]) => (n ?? 0) > 0);
    if (items.length > 0) {
      card.append(el("p", "sub", wt("ko.bagStays", { minutes: 20 })));
      const row = el("div", "wilds-lost");
      for (const [id, n] of items) {
        const slot = el("span");
        slot.append(defs?.items[id] ? itemIconNode(id, defs) : "?");
        slot.title = defs?.items[id]?.name ?? id;
        slot.append(el("em", undefined, String(n)));
        row.append(slot);
      }
      card.append(row);
    }
    // Only OK closes it: a stray tap beside the card must not hide what you lost.
    this.showCard(card, undefined, wt("hud.ok"), false);
  }

  /** A ranked run ended some other way (left the Wilds, or recorded while you were away). */
  showRankedResult(r: RankedOutcomeWire): void {
    const card = el("div", "wilds-card");
    card.append(
      el("div", "wilds-kicker", wt("ranked.today")),
      el("h3", undefined, wt(r.end === "left" ? "ranked.left" : "ranked.over")),
      rankedResultBlock(r)
    );
    this.showCard(card);
  }

  /** `tapOutside`: a tap on the dimmed backdrop closes the card too. */
  private showCard(card: HTMLElement, onClose?: () => void, okLabel = wt("hud.ok"), tapOutside = true): HTMLElement {
    const wrap = shield(el("div", "wilds-modal"));
    const row = el("div", "wilds-row");
    const ok = el("button", "wilds-pill primary", okLabel);
    ok.addEventListener("click", () => {
      wrap.remove();
      onClose?.();
    });
    row.append(ok);
    card.append(row);
    wrap.append(card);
    wrap.addEventListener("click", (e) => {
      if (tapOutside && e.target === wrap) {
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
    const title = el("b", undefined, wt("stone.campOf", { zone: zoneName(o.zoneIndex, o.zoneName) }));
    head.append(el("small", undefined, wt("stone.title")), title);
    const body = el("div", "wilds-cs-b");

    body.append(el("div", "wilds-cs-l", wt("stone.travelTo")));
    const hexes = el("div", "wilds-hexes");
    for (const z of o.zones) {
      const b = el("button", `wilds-hex ${z.state}`);
      const name = zoneName(z.index, z.name);
      b.setAttribute("aria-label", name);
      b.disabled = z.state !== "open";
      b.append(el("i", undefined, String(z.index)), el("span", undefined, name));
      if (z.state === "open") {
        b.addEventListener("click", () => {
          this.closeStone();
          o.onTravel(z.index);
        });
      }
      hexes.append(b);
    }
    body.append(hexes);
    if (s.travel.locked === "grave") body.append(el("p", "wilds-cs-lock", `🎒 ${wt("stone.bagLock")}`));

    const rc = el("div", "wilds-cs-card");
    const line = (label: string, value: string | null, rank?: number) => {
      const r = el("div", "wilds-score");
      const v = el("b", value ? undefined : "none", value ?? "-");
      if (rank) v.append(el("em", undefined, `#${rank}`));
      r.append(el("span", undefined, label), v);
      return r;
    };
    const fmt = (sc: RankedScoreWire | null) =>
      sc ? `${sc.cleared ? `🏔️ ${wt("depth.cleared")}` : zoneName(sc.depth, sc.zoneName)} · ${formatClock(sc.timeMs)}` : null;
    rc.append(
      s.ranked.active
        ? line(wt("stone.today"), `🏁 ${formatClock(s.ranked.elapsedMs)}`)
        : line(wt("stone.today"), fmt(o.today), o.today?.rank),
      line(wt("stone.yesterday"), fmt(o.yesterday), o.yesterday?.rank)
    );
    if (!s.ranked.active && s.ranked.availableToday && o.zoneIndex === 1) {
      const go = el("button", "wilds-cs-go", wt("stone.startRanked"));
      go.addEventListener("click", () => {
        this.closeStone();
        o.onRankedStart();
      });
      rc.append(go);
    }
    body.append(rc);

    const row = el("div", "wilds-cs-row");
    const board = el("button", "wilds-cs-ghost", wt("board.title"));
    board.addEventListener("click", () => {
      this.closeStone();
      o.onBoard();
    });
    const close = el("button", "wilds-cs-ghost", wt("hud.close"));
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
    card.append(el("div", "wilds-kicker", wt("board.kicker")), el("h3", undefined, `🏆 ${wt("board.title")}`));
    const tabs = el("div", "wilds-tabs");
    const tToday = el("button", "on", wt("board.todayTab", { day: b.day }));
    const tAll = el("button", undefined, wt("board.allTime"));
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
          el("p", "wilds-note", wt(which === "today" ? "board.emptyToday" : "board.emptyAll"))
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
  return r.cleared
    ? `🏔️ ${wt("depth.cleared")}`
    : `${wt("depth.zone", { depth: r.depth })} · ${zoneName(r.depth, r.zoneName)}`;
}

function rankedResultBlock(r: RankedOutcomeWire): HTMLElement {
  const box = el("div", "wilds-result");
  box.append(el("b", undefined, `#${r.rankToday}`));
  const info = el("span");
  info.append(el("strong", undefined, wt("ranked.today")), document.createTextNode(`${depthLabel(r)} · ${formatClock(r.timeMs)}`));
  if (r.personalBest) info.append(el("br"), document.createTextNode(`✨ ${wt("ranked.personalBest")}`));
  box.append(info);
  return box;
}

function boardRow(r: BoardRowWire, showDay: boolean): HTMLElement {
  const row = el("div", `wilds-rowx${r.me ? " me" : ""}${r.rank <= 3 ? " top" : ""}`);
  const name = el("span", undefined, r.name);
  name.append(el("i", undefined, showDay ? `${depthLabel(r)} · ${r.day}` : depthLabel(r)));
  row.append(el("b", undefined, String(r.rank)), name, el("em", undefined, formatClock(r.timeMs)));
  return row;
}
