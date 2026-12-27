const STYLE_ID = "gold-room-style";

const CSS = `
.gold-bar{position:absolute;z-index:41;left:50%;top:var(--gold-top,64px);transform:translateX(-50%);display:flex;align-items:center;width:max-content;max-width:min(320px,calc(100% - 330px));border-radius:23px;background:rgba(31,35,72,.95);color:#fff;font:700 15px/1.25 Muli,Mulish,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.33);-webkit-user-select:none;user-select:none;--ring:#f5c33b;--rest:rgba(255,255,255,.18);--hole:#1f2348}
.gold-bar.behind{visibility:hidden}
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
.gold-bar button:focus-visible,.gold-win :focus-visible{outline:2px solid #fff;outline-offset:2px}
@media (max-width:760px){.gold-bar{left:10px;transform:none;top:calc(var(--gold-top,64px) + var(--gold-under,46px));max-width:calc(100% - 170px);font-size:14px}.gold-bar .main{gap:8px;padding-right:12px}.gold-bar .x{width:32px}.gold-bar.in small{white-space:normal}}
@media (max-height:500px){.gold-bar{top:auto;bottom:10px;left:50%;right:auto;transform:translateX(-50%);max-width:46%}}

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

.gold-shade{position:fixed;inset:0;z-index:12000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(8,10,24,.66)}
.gold-win{display:flex;flex-direction:column;gap:12px;width:min(720px,100%);max-height:100%;overflow:auto;padding:18px;border-radius:18px;background:#1b1f42;color:#fff;font:600 15px/1.4 Mulish,Muli,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.5)}
.gold-win *{box-sizing:border-box}
.gold-win [hidden]{display:none!important}
.gold-win button,.gold-win input{font:inherit;color:inherit}
.gold-win button{cursor:pointer;touch-action:manipulation}
.gold-head{position:relative;display:flex;align-items:center;gap:10px}
.gold-head h2{margin:0;font-size:20px;font-weight:800;line-height:1.2}
.gold-head .x{margin-left:auto;width:40px;height:40px;border:0;border-radius:20px;background:rgba(255,255,255,.12);font-size:18px}
.gold-q{flex:none;width:28px;height:28px;padding:0;border:0;border-radius:14px;background:rgba(255,255,255,.14);font-weight:800;font-size:14px}
.gold-q[aria-expanded=true]{background:#fff;color:#1F2348}
.gold-help{padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.1);font-size:14px}
.gold-help p{margin:0 0 8px}.gold-help p:last-child{margin:0}
.gold-find{position:relative;display:flex;gap:8px}
.gold-in{width:100%;min-width:0;height:46px;padding:0 14px;border:0;border-radius:12px;background:rgba(255,255,255,.12);font-size:16px!important;font-weight:700!important}
.gold-in::placeholder{color:rgba(255,255,255,.6)}
.gold-find select{flex:none;max-width:45%;height:46px;padding:0 10px;border:0;border-radius:12px;background:#2f3560;color:#fff;font:inherit}
.gold-hits{position:absolute;z-index:3;left:0;right:0;top:50px;max-height:260px;overflow:auto;border-radius:12px;background:#2f3560;box-shadow:0 12px 30px rgba(0,0,0,.5)}
.gold-hits button{display:flex;align-items:center;gap:10px;width:100%;min-height:46px;padding:6px 14px;border:0;background:none;text-align:left}
.gold-hits button:hover,.gold-hits button:focus-visible{background:rgba(255,255,255,.12)}
.gold-hits i{flex:none;width:14px;height:14px;border-radius:4px}
.gold-hits span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gold-hits small{flex:none;font-size:13px;opacity:.75}
.gold-hits p{margin:0;padding:14px}
.gold-map{position:relative;flex:none;height:min(340px,38vh);min-height:150px;overflow:hidden;border-radius:12px;background:#0e1126}
.gold-map svg{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.gold-map path{vector-effect:non-scaling-stroke;stroke-width:1.5}
.gold-map path[data-id]{cursor:pointer}
.gold-map path[data-id]:hover{filter:brightness(1.25)}
.gold-map path.no{opacity:.35}
.gold-map path.on{fill:#e9b213;stroke:#fff;stroke-width:3;opacity:1}
.gold-label{position:absolute;transform:translate(-50%,-50%);max-width:70%;overflow:hidden;text-overflow:ellipsis;padding:3px 12px;border-radius:14px;background:#1F2348;font-size:14px;font-weight:800;white-space:nowrap;pointer-events:none}
.gold-zoom{position:absolute;right:8px;bottom:8px;display:flex;flex-direction:column;gap:6px}
.gold-zoom button{width:38px;height:38px;border:0;border-radius:19px;background:rgba(31,35,72,.92);font-size:20px;line-height:1}
.gold-spot{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px}
.gold-spot b{display:block;font-size:17px;font-weight:800;line-height:1.25}
.gold-spot span{opacity:.8;font-size:14px}
.gold-spot em{flex:none;font-style:normal;font-size:14px;color:#FFC43D;text-align:right}
.gold-times{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.gold-times button{min-height:58px;padding:8px 4px;border:2px solid transparent;border-radius:12px;background:rgba(255,255,255,.12);line-height:1.25}
.gold-times b{display:block;font-size:17px;font-weight:800}
.gold-times button[aria-checked=true]{border-color:#E9B213;background:rgba(233,178,19,.2)}
.gold-row{display:flex;flex-wrap:wrap;gap:8px}
.gold-row>*{flex:1 1 200px}
.gold-btn{min-height:48px;padding:0 18px;border:0;border-radius:24px;background:rgba(255,255,255,.14);font-weight:800!important}
.gold-btn.go{background:linear-gradient(135deg,#E9B213,#EC991C);color:#1F2348!important}
.gold-btn:disabled{opacity:.45;cursor:default}
.gold-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}
.gold-nums div{padding:12px 6px;border-radius:12px;background:rgba(255,255,255,.1);font-size:14px;line-height:1.3}
.gold-nums b{display:block;font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}
.gold-allow{display:flex;align-items:center;gap:10px;min-height:40px;font-size:14px;cursor:pointer}
.gold-allow input{width:20px;height:20px;accent-color:#E9B213}
.gold-say{min-height:0;text-align:center;font-size:14px;color:#FFC43D}
.gold-say:empty{display:none}
.gold-test{align-self:center;padding:2px 10px;border-radius:8px;background:#7a3dff;font-size:12px}
@media (max-width:520px){.gold-shade{padding:0;align-items:flex-end}.gold-win{padding:14px 12px calc(14px + env(safe-area-inset-bottom,0px));border-radius:18px 18px 0 0}.gold-map{height:32vh}}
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
