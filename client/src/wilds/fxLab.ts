/**
 * Wilds look variants under test: level-up animation, level-up text and the player HP bar.
 * Picked with `?wildsLvFx=1..5`, `?wildsLvText=1..5`, `?wildsHpBar=0..6`, `?wildsEnemyHp=0..5` (remembered in
 * localStorage) or from the dev picker panel.
 */
import { LEVEL_UP_FX, type LevelUpFx } from "./scene.js";

export const LEVEL_UP_TEXTS = [1, 2, 3, 4, 5] as const;
export type LevelUpText = (typeof LEVEL_UP_TEXTS)[number];
/** 0 = off (the old "hp/max" tag over your head while fighting). */
export const HP_BARS = [0, 1, 2, 3, 4, 5, 6] as const;
export type HpBar = (typeof HP_BARS)[number];

/** Number over the fought enemy's HP bar; 0 = bar only. */
export const ENEMY_HP_STYLES = [0, 1, 2, 3, 4, 5] as const;
export type EnemyHpStyle = (typeof ENEMY_HP_STYLES)[number];
export const ENEMY_HP_NAMES: Record<EnemyHpStyle, string> = {
  0: "Off (bar only)",
  1: "76/100 pill",
  2: "76 coloured",
  3: "76% coloured",
  4: "76 / 100 outlined",
  5: "\u2665 76",
};

export const LEVEL_UP_FX_NAMES: Record<LevelUpFx, string> = { 1: "Pillar", 2: "Burst", 3: "Spiral", 4: "Nova", 5: "Halo" };
export const LEVEL_UP_TEXT_NAMES: Record<LevelUpText, string> = { 1: "Gold pop", 2: "Banner", 3: "Big level", 4: "Wave", 5: "Starburst" };
export const HP_BAR_NAMES: Record<HpBar, string> = { 0: "Off", 1: "Split", 2: "Left", 3: "Inside", 4: "Right", 5: "Segments", 6: "Bar only" };

export type FxLabState = { lvFx: LevelUpFx; lvText: LevelUpText; hpBar: HpBar; enemyHp: EnemyHpStyle };

const KEYS = { lvFx: "wildsLvFx", lvText: "wildsLvText", hpBar: "wildsHpBar", enemyHp: "wildsEnemyHp" } as const;
const OPTIONS = { lvFx: LEVEL_UP_FX, lvText: LEVEL_UP_TEXTS, hpBar: HP_BARS, enemyHp: ENEMY_HP_STYLES } as const;
const DEFAULTS: FxLabState = { lvFx: 5, lvText: 5, hpBar: 6, enemyHp: 4 };

function read<K extends keyof FxLabState>(k: K): FxLabState[K] {
  const ok = (v: string | null) => v !== null && (OPTIONS[k] as readonly number[]).includes(Number(v));
  try {
    const q = new URLSearchParams(location.search).get(KEYS[k]);
    if (ok(q)) {
      localStorage.setItem(`nspace_${KEYS[k]}`, q!);
      return Number(q) as FxLabState[K];
    }
    const saved = localStorage.getItem(`nspace_${KEYS[k]}`);
    if (ok(saved)) return Number(saved) as FxLabState[K];
  } catch {
    /* storage optional */
  }
  return DEFAULTS[k];
}

export const fxLab: FxLabState = { lvFx: read("lvFx"), lvText: read("lvText"), hpBar: read("hpBar"), enemyHp: read("enemyHp") };

export function setFxLab<K extends keyof FxLabState>(k: K, v: FxLabState[K]): void {
  fxLab[k] = v;
  try {
    localStorage.setItem(`nspace_${KEYS[k]}`, String(v));
  } catch {
    /* storage optional */
  }
}

/** The picker shows in dev builds, or anywhere with `?wildsLab=1`. */
export function fxLabPanelEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return new URLSearchParams(location.search).get("wildsLab") === "1";
  } catch {
    return false;
  }
}

const PANEL_CSS = `
.wilds-lab{position:absolute;right:10px;top:50%;transform:translateY(-50%);pointer-events:auto;z-index:5;font:600 12px/1.3 system-ui,sans-serif;color:#f8fafc}
.wilds-lab>button.tog{border:0;border-radius:999px;padding:6px 10px;background:rgba(31,35,72,.85);color:#fde047;font:800 11px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 0 0 1px rgba(253,224,71,.4)}
.wilds-lab .box{margin-top:6px;display:none;flex-direction:column;gap:6px;padding:10px;border-radius:12px;background:rgba(15,23,42,.92);box-shadow:0 4px 16px rgba(0,0,0,.4);min-width:170px}
.wilds-lab.open .box{display:flex}
.wilds-lab label{display:flex;flex-direction:column;gap:2px;color:#94a3b8;font-size:10px;text-transform:uppercase;letter-spacing:.4px}
.wilds-lab select{font:600 13px system-ui,sans-serif;padding:4px 6px;border-radius:6px;border:1px solid #334155;background:#1e293b;color:#f8fafc}
.wilds-lab .box button{border:0;border-radius:8px;padding:7px 8px;background:#E9B213;color:#1F2348;font:800 12px/1 system-ui,sans-serif;cursor:pointer}
.wilds-lab .box button.alt{background:#334155;color:#f8fafc}
`;

/** Dev picker: three dropdowns plus preview buttons. */
export function makeFxLabPanel(actions: { previewLevelUp(): void; cycleHp(): string }): HTMLElement {
  const root = document.createElement("div");
  root.className = "wilds-lab";
  const st = document.createElement("style");
  st.textContent = PANEL_CSS;
  const tog = Object.assign(document.createElement("button"), { className: "tog", textContent: "FX LAB" });
  tog.onclick = () => root.classList.toggle("open");
  const box = document.createElement("div");
  box.className = "box";
  const select = <K extends keyof FxLabState>(k: K, title: string, names: Record<number, string>) => {
    const label = document.createElement("label");
    label.textContent = title;
    const sel = document.createElement("select");
    for (const v of OPTIONS[k]) sel.append(new Option(`${v} · ${names[v]}`, String(v), false, v === fxLab[k]));
    sel.onchange = () => setFxLab(k, Number(sel.value) as FxLabState[K]);
    label.append(sel);
    return label;
  };
  const preview = Object.assign(document.createElement("button"), { textContent: "▶ Preview level up" });
  preview.onclick = () => actions.previewLevelUp();
  const hp = Object.assign(document.createElement("button"), { className: "alt", textContent: "HP: real" });
  hp.onclick = () => (hp.textContent = `HP: ${actions.cycleHp()}`);
  box.append(
    select("lvFx", "Level-up animation", LEVEL_UP_FX_NAMES),
    select("lvText", "Level-up text", LEVEL_UP_TEXT_NAMES),
    preview,
    select("hpBar", "HP bar", HP_BAR_NAMES),
    hp,
    select("enemyHp", "Enemy HP number", ENEMY_HP_NAMES)
  );
  root.append(st, tog, box);
  for (const ev of ["pointerdown", "pointerup", "click", "wheel", "touchstart"]) root.addEventListener(ev, (e) => e.stopPropagation());
  return root;
}
