const STYLE_ID = "gold-room-style";

const CSS = `
.gold-bar{display:flex;align-items:center;width:max-content;pointer-events:auto;border-radius:23px;background:rgba(31,35,72,.95);color:#fff;font:700 15px/1.25 Muli,Mulish,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.33);-webkit-user-select:none;user-select:none;--ring:#f5c33b;--rest:rgba(255,255,255,.18);--hole:#1f2348}
.gold-bar[hidden],.gold-bar [hidden]{display:none}
.gold-bar.in{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348;--ring:#1f2348;--rest:rgba(31,35,72,.2);--hole:#f1bb2b}
.gold-bar button{min-height:46px;padding:0;border:0;border-radius:23px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;touch-action:manipulation}
.gold-bar .main{flex:1;display:flex;align-items:center;gap:10px;min-width:0;padding:3px 16px 3px 3px}
.gold-bar .main:disabled{cursor:default}
.gold-bar .ring{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle closest-side,var(--hole) 85%,transparent 89%),conic-gradient(var(--ring) var(--left,360deg),var(--rest) 0)}
.gold-bar .ring svg{width:22px;height:22px}
.gold-bar .main span{min-width:0;font-variant-numeric:tabular-nums}
.gold-bar b,.gold-bar small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gold-bar b{font-weight:800}
.gold-bar small{font-size:12px;font-weight:600;opacity:.8}
.gold-bar.in small{opacity:1}
.gold-bar .x{flex:none;width:40px;margin-left:-12px;text-align:center;font-size:14px;opacity:.65}
.gold-bar .x:hover,.gold-bar .x:focus-visible{opacity:1}
.gold-bar.small .main{padding:3px}
.gold-bar button:focus-visible{outline:2px solid #fff;outline-offset:2px}
@media (max-width:760px),(max-height:500px){.gold-bar{font-size:14px}.gold-bar .main{gap:8px;padding-right:12px}.gold-bar .x{width:40px}}

.gold-sign{position:absolute;z-index:1;left:0;top:0;width:0;height:0;pointer-events:none}
.gold-sign[hidden]{display:none}
.gold-sign>div{position:absolute;left:0;bottom:12px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;width:max-content;max-width:280px;box-sizing:border-box;padding:8px 16px 9px 10px;border-radius:12px;background:#1f2348;color:#fff;font:600 13px/1.25 Muli,Mulish,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4);transform-origin:50% 100%;animation:gold-sign-in .3s ease-out}
.gold-sign>div::after{content:"";position:absolute;left:50%;bottom:-5px;width:12px;height:12px;margin-left:-6px;background:#1f2348;transform:rotate(45deg)}
.gold-sign svg{flex:none;width:36px;height:36px}
.gold-sign p{min-width:0;margin:0}
.gold-sign small,.gold-sign b,.gold-sign span{display:block}
.gold-sign small{color:#f5c33b;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.gold-sign b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:18px;font-weight:800}
.gold-sign span{font-variant-numeric:tabular-nums}
.gold-sign.stream>div{zoom:1.6}
@keyframes gold-sign-in{from{opacity:0;transform:translateX(-50%) scale(.7)}}
@media (prefers-reduced-motion:reduce){.gold-sign>div{animation:none}}

.gold-gift.gold-gift{--gw-panel:560px}
.gold-gift [hidden]{display:none!important}
.gold-gift.is-map .gw__panel{height:min(440px,100%)}
html.nspace-mobile-portrait .gold-gift.is-map .gw__panel{height:calc(var(--gw-height)*.5)}
html.nspace-mobile-landscape .gold-gift.is-map .gw__panel,html.nspace-keyboard .gold-gift.is-map .gw__panel{height:100%}
.gold-gift.is-map .gw__body{display:flex;flex-direction:column}
.gold-q{flex:none;width:44px;height:44px;padding:0;border:0;border-radius:10px;background:none;color:#c3cde0;font:inherit;font-size:17px;font-weight:800;cursor:pointer;touch-action:manipulation}
.gold-q:hover{background:rgba(148,163,184,.16);color:#fff}
.gold-find{display:flex;flex:none;gap:8px;padding:0 16px 8px}
html.nspace-mobile-landscape .gold-find{padding:0 12px 6px}
.gold-find select{flex:none;width:auto;max-width:45%}
.gold-hits button{display:flex;align-items:center;gap:10px;box-sizing:border-box;width:100%;min-height:44px;padding:6px 10px;border:0;border-radius:8px;background:rgba(148,163,184,.1);color:inherit;font:inherit;font-size:15px;text-align:left;cursor:pointer;touch-action:manipulation}
.gold-hits button+button{margin-top:4px}
.gold-hits button:hover{background:rgba(148,163,184,.2)}
.gold-hits i{flex:none;width:14px;height:14px;border-radius:4px}
.gold-hits span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gold-hits small{flex:none;font-size:13px;opacity:.75}
.gold-map{position:relative;flex:1 1 0;min-height:80px;overflow:hidden;border-radius:12px;background:#0e1126}
.gold-map svg{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.gold-map path{vector-effect:non-scaling-stroke;stroke-width:1.5}
.gold-map path[data-id]{cursor:pointer}
.gold-map path[data-id]:hover{filter:brightness(1.25)}
.gold-map path.no{opacity:.35}
.gold-map path.on{fill:#e9b213;stroke:#fff;stroke-width:3;opacity:1}
.gold-label{position:absolute;transform:translate(-50%,-50%);max-width:70%;overflow:hidden;text-overflow:ellipsis;padding:3px 12px;border-radius:14px;background:#1F2348;font-size:14px;font-weight:800;white-space:nowrap;pointer-events:none}
.gold-zoom{position:absolute;right:8px;bottom:8px;display:flex;flex-direction:column;gap:6px}
.gold-zoom button{width:44px;height:44px;padding:0;border:0;border-radius:22px;background:rgba(31,35,72,.92);color:#fff;font:700 20px/1 inherit;cursor:pointer;touch-action:manipulation}
.gold-spot{display:flex;flex:1 1 0;align-items:center;justify-content:space-between;gap:12px;min-width:0;min-height:40px;line-height:1.3}
.gold-spot div{min-width:0}
.gold-spot b,.gold-spot span{display:block;overflow:hidden;text-overflow:ellipsis}
.gold-spot b{font-size:16px;font-weight:700;white-space:nowrap}
.gold-spot span{color:#b6c1d4;font-size:13px}
.gold-spot em{flex:none;font-style:normal;font-size:13px;color:#FFC43D;text-align:right}
.gw__foot .gold-spot em{display:none}
.gold-times{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}
.gold-times button{min-height:52px;padding:6px 4px;border:2px solid transparent;border-radius:10px;background:rgba(148,163,184,.14);color:inherit;font:inherit;font-size:14px;line-height:1.25;cursor:pointer;touch-action:manipulation}
.gold-times b{display:block;font-size:16px;font-weight:700}
.gold-times button[aria-checked=true]{border-color:#E9B213;background:rgba(233,178,19,.2)}
.gold-go.gold-go{border-color:transparent;background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348}
.gold-go:hover:enabled{filter:brightness(1.08)}
.gold-pay{flex:1 1 200px;min-height:44px}
.gold-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}
.gold-nums div{min-width:0;padding:10px 6px;border-radius:10px;background:rgba(148,163,184,.12);font-size:13px;line-height:1.3}
.gold-nums b{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;font-size:18px;font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
html.nspace-mobile-landscape .gold-nums b{font-size:15px}
.gold-nums+.gw__text{margin-top:10px}
.gold-allow{display:flex;flex:none;align-items:center;gap:10px;min-height:40px;font-size:14px;cursor:pointer}
.gold-allow input{width:20px;height:20px;margin:0;accent-color:#E9B213}
.gold-say{padding:0 16px;color:#FFC43D}
.gold-say:empty{display:none}
.gold-test{width:max-content;margin:0 auto 8px;padding:2px 10px;border-radius:8px;background:#7a3dff;font-size:12px}
`;

export function addGoldStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.append(s);
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function button(text: string, run: () => void, cls = ""): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
}

/** 4:07, and 1 h 12 min once it is long. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function nim(luna: number): string {
  const n = luna / 100_000;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: n < 100 ? 1 : 0 })} NIM`;
}
