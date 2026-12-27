import type { Game, InspectorPreviewLayoutProfileId } from "../game/Game.js";
import type { MineTier } from "../miningFx/tiers.js";
import { mountEffectsAdminControl } from "./effectsAdminControl.js";
import { mountHolidayAdminControl } from "../holiday/adminControl.js";
import { mountMembershipAdminControl } from "../membership/adminControl.js";
import type { MembershipController } from "../membership/controller.js";
import type { RoomBots } from "../net/ws.js";

const DEV_ENABLED = import.meta.env.VITE_ADMIN_ENABLED === "true";

type TabId = "layout" | "fog" | "camera" | "avatar" | "watch" | "bots" | "holiday" | "effects" | "membership";

export function installAdminOverlay(
  hudRoot: HTMLElement,
  game: Game,
  opts: {
    enabled?: boolean;
    /** Real allowlist admin (not merely VITE_ADMIN_ENABLED). Gates Movement Watch. */
    allowMovementWatch?: boolean;
    onMovementWatchChange?: (enabled: boolean) => void;
    /** Admin Invisibility toggle (same allowlist gate as Movement Watch). */
    onAdminInvisibleChange?: (enabled: boolean) => void;
    /** Initial Admin Invisibility checkbox (localStorage / session). */
    adminInvisibleInitial?: boolean;
    /** Ask about the bots in the current room, or limit them to `count`. Answered through `setBots`. */
    onBots?: (count?: number) => void;
    /** Game session token for `/api/admin/settings`. */
    getAuthToken?: () => string | null;
    /** Play a mining burst on this admin, only on their screen. */
    onPreviewMine?: (tier: MineTier) => void;
    /** Membership tab: its window, banners and rehearsed payments. */
    membership?: MembershipController["debug"];
    /** Open or clear a Mining Challenge on this admin's own wallet. */
    onMiningChallengeSelf?: (action: "open" | "clear") => void;
    /** Re-run build-dock thumbnail strip after inspector preview layout tweaks. */
    onInspectorPreviewLayoutChange?: () => void;
  }
): {
  destroy: () => void;
  setMiningChallengeNotice: (text: string) => void;
  setBots: (bots: RoomBots) => void;
} {
  const enabled = Boolean(opts.enabled) || DEV_ENABLED;
  if (!enabled) {
    return {
      destroy: () => {},
      setMiningChallengeNotice: () => {},
      setBots: () => {},
    };
  }

  const frame = hudRoot.querySelector(".game-frame");
  if (!frame) {
    return {
      destroy: () => {},
      setMiningChallengeNotice: () => {},
      setBots: () => {},
    };
  }

  const wrap = document.createElement("div");
  wrap.className = "admin-overlay-wrap";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "admin-overlay-toggle";
  toggle.textContent = "Admin";
  toggle.title = "Toggle admin tools (also `)";

  const panel = document.createElement("div");
  panel.className = "admin-overlay-panel";
  panel.hidden = true;

  panel.innerHTML = `
    <div class="admin-overlay-title">Admin</div>
    <div class="admin-overlay-tabs" role="tablist">
      <button type="button" class="admin-overlay-tab admin-overlay-tab--active" data-tab="layout" role="tab" aria-selected="true">Layout</button>
      <button type="button" class="admin-overlay-tab" data-tab="fog" role="tab" aria-selected="false">Fog</button>
      <button type="button" class="admin-overlay-tab" data-tab="camera" role="tab" aria-selected="false">Camera</button>
      <button type="button" class="admin-overlay-tab" data-tab="avatar" role="tab" aria-selected="false">Avatar</button>
      <button type="button" class="admin-overlay-tab" data-tab="watch" role="tab" aria-selected="false" id="admin-tab-watch" hidden>Watch</button>
      <button type="button" class="admin-overlay-tab" data-tab="bots" role="tab" aria-selected="false" id="admin-tab-bots" hidden>Bots</button>
      <button type="button" class="admin-overlay-tab" data-tab="holiday" role="tab" aria-selected="false" id="admin-tab-holiday" hidden>Holiday</button>
      <button type="button" class="admin-overlay-tab" data-tab="effects" role="tab" aria-selected="false" id="admin-tab-effects" hidden>Effects</button>
      <button type="button" class="admin-overlay-tab" data-tab="membership" role="tab" aria-selected="false" id="admin-tab-membership" hidden>Membership</button>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="layout">
      <p class="admin-overlay-hint">Floor tile overlap - scale on shared 1×1 quads to hide subpixel blue seams. Persists locally.</p>
      <label class="admin-overlay-field"><span>Tile quad scale</span>
        <input type="range" class="admin-overlay-range" id="floor-tile-quad" min="1" max="1.12" step="0.001" value="1.01" />
        <span class="admin-overlay-range-val" id="floor-tile-quad-val">1.010</span>
      </label>
      <p class="admin-overlay-hint">Block mesh scale - only rendering (footprint / stacking unchanged). Try nudging if blocks sit on extra floor and you see edge flicker.</p>
      <label class="admin-overlay-field"><span>Block visual scale</span>
        <input type="range" class="admin-overlay-range" id="block-visual-scale" min="0.86" max="1.06" step="0.001" value="1" />
        <span class="admin-overlay-range-val" id="block-visual-scale-val">1.000</span>
      </label>
      <p class="admin-overlay-hint">Build HUD 3D previews (placement strip, dock thumbnails). Does not change world block scale above. Persists locally per profile.</p>
      <label class="admin-overlay-field"><span>Preview profile</span>
        <select class="admin-overlay-input" id="inspector-preview-profile">
          <option value="default">Default (blocks, gates, signposts, terrain…)</option>
          <option value="billboard">Billboard</option>
          <option value="teleporter">Teleporter</option>
        </select>
      </label>
      <label class="admin-overlay-field"><span>Preview display scale</span>
        <input type="range" class="admin-overlay-range" id="inspector-preview-scale" min="0.35" max="2.5" step="0.01" value="1" />
        <span class="admin-overlay-range-val" id="inspector-preview-scale-val">1.00</span>
      </label>
      <label class="admin-overlay-field"><span>Preview pan X (world)</span>
        <input type="range" class="admin-overlay-range" id="inspector-preview-pan-x" min="-1.5" max="1.5" step="0.01" value="0" />
        <span class="admin-overlay-range-val" id="inspector-preview-pan-x-val">0.00</span>
      </label>
      <label class="admin-overlay-field"><span>Preview pan Y → world Z</span>
        <input type="range" class="admin-overlay-range" id="inspector-preview-pan-z" min="-1.5" max="1.5" step="0.01" value="0" />
        <span class="admin-overlay-range-val" id="inspector-preview-pan-z-val">0.00</span>
      </label>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="fog" hidden>
      <p class="admin-overlay-hint">Fog uses horizontal distance on the ground from your avatar. Disabled = render like before fog of war.</p>
      <label class="admin-overlay-field admin-overlay-check"><input type="checkbox" id="fog-enabled" />
        <span>Enable fog of war</span>
      </label>
      <label class="admin-overlay-field"><span>Inner radius (full clarity, world units)</span>
        <input type="number" class="admin-overlay-input" id="fog-inner" min="0" max="400" step="0.5" />
      </label>
      <label class="admin-overlay-field"><span>Outer radius (full fog edge)</span>
        <input type="number" class="admin-overlay-input" id="fog-outer" min="0.5" max="400" step="0.5" />
      </label>
      <button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" id="fog-apply">Apply fog</button>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="camera" hidden>
      <p class="admin-overlay-hint">Scroll wheel zoom is clamped to min/max frustum.</p>
      <label class="admin-overlay-field"><span>Min frustum</span>
        <input type="number" class="admin-overlay-input" id="admin-zmin" min="1" step="0.5" />
      </label>
      <label class="admin-overlay-field"><span>Max frustum</span>
        <input type="number" class="admin-overlay-input" id="admin-zmax" min="1" step="0.5" />
      </label>
      <button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" id="admin-zoom-apply">Apply zoom limits</button>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="avatar" hidden>
      <p class="admin-overlay-hint">Rotate and scale the identicon sphere (degrees XYZ, uniform scale). Values persist in this browser.</p>
      <label class="admin-overlay-field"><span>Sphere scale</span>
        <input type="range" class="admin-overlay-range" id="avatar-scale" min="0.25" max="3" step="0.05" value="1" />
        <span class="admin-overlay-range-val" id="avatar-scale-val">1.00×</span>
      </label>
      <label class="admin-overlay-field"><span>Rotate X</span>
        <input type="range" class="admin-overlay-range" id="avatar-rx" min="-360" max="360" step="1" value="0" />
        <span class="admin-overlay-range-val" id="avatar-rx-val">0°</span>
      </label>
      <label class="admin-overlay-field"><span>Rotate Y</span>
        <input type="range" class="admin-overlay-range" id="avatar-ry" min="-360" max="360" step="1" value="0" />
        <span class="admin-overlay-range-val" id="avatar-ry-val">0°</span>
      </label>
      <label class="admin-overlay-field"><span>Rotate Z</span>
        <input type="range" class="admin-overlay-range" id="avatar-rz" min="-360" max="360" step="1" value="0" />
        <span class="admin-overlay-range-val" id="avatar-rz-val">0°</span>
      </label>
      <button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" id="avatar-reset">Reset orientation &amp; scale</button>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="watch" hidden>
      <p class="admin-overlay-hint">Movement Watch shows players' click destinations, Click Intervals, and authoritative paths (admin-only side channel). Rejected clicks linger ~5s with a reason. Click Interval is the seconds since that player's previous marker.</p>
      <label class="admin-overlay-field admin-overlay-check"><input type="checkbox" id="movement-watch-enabled" />
        <span>Enable Movement Watch</span>
      </label>
      <p class="admin-overlay-hint">Admin Invisibility omits you from non-admin presence (no join announce, avatar, or movement). Other admins still see you translucent. World edits stay available. Chat still appears in the log without a speech bubble.</p>
      <label class="admin-overlay-field admin-overlay-check"><input type="checkbox" id="admin-invisible-enabled" />
        <span>Admin Invisibility</span>
      </label>
      <p class="admin-overlay-hint">Mining Challenge is off for players until enabled. Self-check opens the captcha on this account only and does not become a mining restriction if you leave it.</p>
      <label class="admin-overlay-field admin-overlay-check"><input type="checkbox" id="mining-challenge-enabled" />
        <span>Enable Mining Challenge for players</span>
      </label>
      <label class="admin-overlay-field admin-overlay-check"><input type="checkbox" id="mining-self-check" />
        <span>Allow admin self-check</span>
      </label>
      <div style="display:flex; gap:6px; margin-bottom:8px;">
        <button type="button" class="admin-overlay-btn" id="mining-self-open">Run mining check on me</button>
        <button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" id="mining-self-clear">Clear my check</button>
      </div>
      <p class="admin-overlay-hint" id="mining-self-status"></p>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="bots" hidden>
      <label class="admin-overlay-field"><span>Bots in this room</span>
        <input type="range" class="admin-overlay-range" id="bots-count" min="0" max="0" step="1" value="0" disabled />
        <span class="admin-overlay-range-val" id="bots-count-val"></span>
      </label>
      <p class="admin-overlay-hint">For testing. Changes the room for everyone, until the server restarts. Bots leave at once and come back one by one. On Land, the ones not here are building in their own rooms.</p>
    </div>
    <div class="admin-overlay-tab-panel" data-panel="holiday" id="admin-holiday-panel" hidden></div>
    <div class="admin-overlay-tab-panel" data-panel="effects" id="admin-effects-panel" hidden></div>
    <div class="admin-overlay-tab-panel" data-panel="membership" id="admin-membership-panel" hidden></div>
    <div class="admin-overlay-status" id="admin-status"></div>
  `;

  wrap.appendChild(toggle);
  wrap.appendChild(panel);
  frame.appendChild(wrap);

  const $ = <T extends HTMLElement>(id: string): T => panel.querySelector(`#${id}`) as T;

  const zmin = $("admin-zmin") as HTMLInputElement;
  const zmax = $("admin-zmax") as HTMLInputElement;
  const fogEnabled = $("fog-enabled") as HTMLInputElement;
  const fogInner = $("fog-inner") as HTMLInputElement;
  const fogOuter = $("fog-outer") as HTMLInputElement;
  const statusEl = $("admin-status") as HTMLDivElement;

  const tabButtons = panel.querySelectorAll<HTMLButtonElement>(".admin-overlay-tab");
  const tabPanels = panel.querySelectorAll<HTMLElement>(".admin-overlay-tab-panel");

  const watchTabBtn = $("admin-tab-watch") as HTMLButtonElement;
  const movementWatchEnabled = $("movement-watch-enabled") as HTMLInputElement;
  const adminInvisibleEnabled = $("admin-invisible-enabled") as HTMLInputElement;
  const allowMovementWatch = opts.allowMovementWatch === true;
  watchTabBtn.hidden = !allowMovementWatch;
  let reportMiningChallengeNotice = (_text: string): void => {};
  if (allowMovementWatch) {
    $("admin-tab-holiday").hidden = false;
    $("admin-tab-bots").hidden = false;
    mountHolidayAdminControl($("admin-holiday-panel"), () => opts.getAuthToken?.() ?? null);
    $("admin-tab-effects").hidden = false;
    mountEffectsAdminControl($("admin-effects-panel"), {
      getAuthToken: () => opts.getAuthToken?.() ?? null,
      onPreviewMine: (tier) => opts.onPreviewMine?.(tier),
    });
    if (opts.membership) {
      $("admin-tab-membership").hidden = false;
      mountMembershipAdminControl($("admin-membership-panel"), {
        getAuthToken: () => opts.getAuthToken?.() ?? null,
        membership: opts.membership,
        // On a phone the panel would cover what it opens.
        makeRoom: () => {
          if (frame.clientWidth < 900) panel.hidden = true;
        },
      });
    }
    let pref = false;
    try {
      pref = localStorage.getItem("NSPACE_MOVEMENT_WATCH") === "1";
    } catch {
      pref = false;
    }
    movementWatchEnabled.checked = pref;
    if (pref) opts.onMovementWatchChange?.(true);
    movementWatchEnabled.addEventListener("change", () => {
      const on = movementWatchEnabled.checked;
      try {
        if (on) localStorage.setItem("NSPACE_MOVEMENT_WATCH", "1");
        else localStorage.removeItem("NSPACE_MOVEMENT_WATCH");
      } catch {
        /* ignore */
      }
      opts.onMovementWatchChange?.(on);
    });

    let invPref = opts.adminInvisibleInitial === true;
    if (opts.adminInvisibleInitial === undefined) {
      try {
        invPref = localStorage.getItem("NSPACE_ADMIN_INVISIBLE") === "1";
      } catch {
        invPref = false;
      }
    }
    adminInvisibleEnabled.checked = invPref;
    if (invPref) opts.onAdminInvisibleChange?.(true);
    adminInvisibleEnabled.addEventListener("change", () => {
      const on = adminInvisibleEnabled.checked;
      try {
        if (on) localStorage.setItem("NSPACE_ADMIN_INVISIBLE", "1");
        else localStorage.removeItem("NSPACE_ADMIN_INVISIBLE");
      } catch {
        /* ignore */
      }
      opts.onAdminInvisibleChange?.(on);
    });

    const miningEnabled = $("mining-challenge-enabled") as HTMLInputElement;
    const miningSelf = $("mining-self-check") as HTMLInputElement;
    const miningStatus = $("mining-self-status") as HTMLElement;
    const setMiningNotice = (text: string): void => {
      miningStatus.textContent = text;
    };
    const loadMiningSettings = async (): Promise<void> => {
      const token = opts.getAuthToken?.() ?? null;
      if (!token) return;
      try {
        const r = await fetch("/api/admin/settings", {
          headers: { authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!r.ok) return;
        const j = (await r.json()) as {
          miningChallengeEnabled?: boolean;
          miningChallengeAdminSelfCheck?: boolean;
        };
        miningEnabled.checked = j.miningChallengeEnabled === true;
        miningSelf.checked = j.miningChallengeAdminSelfCheck !== false;
      } catch {
        /* leave the checkboxes as they are */
      }
    };
    const saveMiningSettings = async (): Promise<void> => {
      const token = opts.getAuthToken?.() ?? null;
      if (!token) {
        setMiningNotice("Sign in again to change this.");
        return;
      }
      setMiningNotice("Saving…");
      try {
        const r = await fetch("/api/admin/settings", {
          method: "PUT",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            miningChallengeEnabled: miningEnabled.checked,
            miningChallengeAdminSelfCheck: miningSelf.checked,
          }),
        });
        setMiningNotice(r.ok ? "Saved." : "Could not save.");
      } catch {
        setMiningNotice("Could not save.");
      }
    };
    miningEnabled.addEventListener("change", () => {
      void saveMiningSettings();
    });
    miningSelf.addEventListener("change", () => {
      void saveMiningSettings();
    });
    $("mining-self-open").addEventListener("click", () => {
      setMiningNotice("Opening a check on this account…");
      opts.onMiningChallengeSelf?.("open");
    });
    $("mining-self-clear").addEventListener("click", () => {
      setMiningNotice("Clearing…");
      opts.onMiningChallengeSelf?.("clear");
    });
    void loadMiningSettings();
    reportMiningChallengeNotice = setMiningNotice;
  }

  const botsPanel = panel.querySelector<HTMLElement>('[data-panel="bots"]')!;
  const botsCount = $("bots-count") as HTMLInputElement;
  const botsCountVal = $("bots-count-val");
  /** Moving the slider: answers from the server must not pull it back. */
  let botsDragging = false;
  let botsHere = 0;
  const showBots = (): void => {
    botsCountVal.textContent = botsCount.disabled
      ? "This room has no bots"
      : `${botsCount.value} of ${botsCount.max} · ${botsHere} here now`;
  };
  const setBots = (bots: RoomBots): void => {
    botsHere = bots.here;
    if (!botsDragging) {
      botsCount.disabled = bots.total === 0;
      botsCount.max = String(bots.total);
      botsCount.value = String(bots.count);
    }
    showBots();
  };
  botsCount.addEventListener("input", () => {
    botsDragging = true;
    showBots();
  });
  botsCount.addEventListener("change", () => {
    botsDragging = false;
    opts.onBots?.(Number(botsCount.value));
  });
  const botsTimer = window.setInterval(() => {
    if (!panel.hidden && !botsPanel.hidden) opts.onBots?.();
  }, 1000);

  const syncZoomFields = (): void => {
    const b = game.getZoomBounds();
    zmin.value = String(b.min);
    zmax.value = String(b.max);
  };

  const syncFogFields = (): void => {
    fogEnabled.checked = game.getFogOfWarEnabled();
    const r = game.getFogOfWarRadii();
    fogInner.value = String(r.inner);
    fogOuter.value = String(r.outer);
  };

  const avatarScale = $("avatar-scale") as HTMLInputElement;
  const avatarScaleVal = $("avatar-scale-val") as HTMLSpanElement;
  const avatarRx = $("avatar-rx") as HTMLInputElement;
  const avatarRy = $("avatar-ry") as HTMLInputElement;
  const avatarRz = $("avatar-rz") as HTMLInputElement;
  const avatarRxVal = $("avatar-rx-val") as HTMLSpanElement;
  const avatarRyVal = $("avatar-ry-val") as HTMLSpanElement;
  const avatarRzVal = $("avatar-rz-val") as HTMLSpanElement;

  const floorTileQuad = $("floor-tile-quad") as HTMLInputElement;
  const floorTileQuadVal = $("floor-tile-quad-val") as HTMLSpanElement;
  const blockVisualScale = $("block-visual-scale") as HTMLInputElement;
  const blockVisualScaleVal = $("block-visual-scale-val") as HTMLSpanElement;
  const inspectorPreviewProfile = $(
    "inspector-preview-profile"
  ) as HTMLSelectElement;
  const inspectorPreviewScale = $("inspector-preview-scale") as HTMLInputElement;
  const inspectorPreviewScaleVal = $(
    "inspector-preview-scale-val"
  ) as HTMLSpanElement;
  const inspectorPreviewPanX = $("inspector-preview-pan-x") as HTMLInputElement;
  const inspectorPreviewPanXVal = $(
    "inspector-preview-pan-x-val"
  ) as HTMLSpanElement;
  const inspectorPreviewPanZ = $("inspector-preview-pan-z") as HTMLInputElement;
  const inspectorPreviewPanZVal = $(
    "inspector-preview-pan-z-val"
  ) as HTMLSpanElement;

  const syncFloorTileFields = (): void => {
    const s = game.getFloorTileQuadSize();
    floorTileQuad.value = String(s);
    floorTileQuadVal.textContent = s.toFixed(3);
  };

  const syncBlockVisualFields = (): void => {
    const s = game.getBlockVisualScale();
    blockVisualScale.value = String(s);
    blockVisualScaleVal.textContent = s.toFixed(3);
  };

  const notifyInspectorPreviewLayout = (): void => {
    opts.onInspectorPreviewLayoutChange?.();
  };

  const inspectorPreviewProfileId = (): InspectorPreviewLayoutProfileId => {
    const v = inspectorPreviewProfile.value;
    if (v === "billboard" || v === "teleporter" || v === "default") return v;
    return "default";
  };

  const syncInspectorPreviewFields = (): void => {
    const row = game.getInspectorPreviewLayout(inspectorPreviewProfileId());
    inspectorPreviewScale.value = String(row.scale);
    inspectorPreviewScaleVal.textContent = row.scale.toFixed(2);
    inspectorPreviewPanX.value = String(row.panX);
    inspectorPreviewPanZ.value = String(row.panZ);
    inspectorPreviewPanXVal.textContent = row.panX.toFixed(2);
    inspectorPreviewPanZVal.textContent = row.panZ.toFixed(2);
  };

  const syncAvatarFields = (): void => {
    const sc = game.getIdenticonScale();
    avatarScale.value = String(sc);
    avatarScaleVal.textContent = `${sc.toFixed(2)}×`;
    const r = game.getIdenticonRotationDegrees();
    avatarRx.value = String(Math.round(r.x));
    avatarRy.value = String(Math.round(r.y));
    avatarRz.value = String(Math.round(r.z));
    avatarRxVal.textContent = `${avatarRx.value}°`;
    avatarRyVal.textContent = `${avatarRy.value}°`;
    avatarRzVal.textContent = `${avatarRz.value}°`;
  };

  const applyAvatarFromSliders = (): void => {
    game.setIdenticonRotationDegrees(
      Number(avatarRx.value),
      Number(avatarRy.value),
      Number(avatarRz.value)
    );
    const r = game.getIdenticonRotationDegrees();
    avatarRx.value = String(Math.round(r.x));
    avatarRy.value = String(Math.round(r.y));
    avatarRz.value = String(Math.round(r.z));
    avatarRxVal.textContent = `${avatarRx.value}°`;
    avatarRyVal.textContent = `${avatarRy.value}°`;
    avatarRzVal.textContent = `${avatarRz.value}°`;
  };

  const setTab = (id: TabId): void => {
    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === id;
      btn.classList.toggle("admin-overlay-tab--active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    tabPanels.forEach((p) => {
      p.hidden = p.dataset.panel !== id;
    });
    if (id === "avatar") syncAvatarFields();
    if (id === "bots") opts.onBots?.();
    if (id === "layout") {
      syncFloorTileFields();
      syncBlockVisualFields();
      syncInspectorPreviewFields();
    }
  };

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.tab as TabId | undefined;
      if (id) setTab(id);
    });
  });

  const setStatus = (s: string, err = false): void => {
    statusEl.textContent = s;
    statusEl.classList.toggle("admin-overlay-status--err", err);
  };

  const openPanel = (): void => {
    syncZoomFields();
    syncFogFields();
    syncAvatarFields();
    syncFloorTileFields();
    syncBlockVisualFields();
    syncInspectorPreviewFields();
    setTab("layout");
    setStatus(`Frustum: ${game.getZoomFrustumSize().toFixed(1)} · Fog: ${game.getFogOfWarEnabled() ? "on" : "off"}`);
  };

  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) openPanel();
  });

  $("admin-zoom-apply").addEventListener("click", () => {
    const lo = Number(zmin.value);
    const hi = Number(zmax.value);
    game.setZoomBounds(lo, hi);
    syncZoomFields();
    setStatus(`Zoom limits applied. Frustum: ${game.getZoomFrustumSize().toFixed(1)}`);
  });

  $("fog-apply").addEventListener("click", () => {
    game.setFogOfWarEnabled(fogEnabled.checked);
    const inner = Number(fogInner.value);
    const outer = Number(fogOuter.value);
    game.setFogOfWarRadii(inner, outer);
    syncFogFields();
    const r = game.getFogOfWarRadii();
    setStatus(
      `Fog ${game.getFogOfWarEnabled() ? "on" : "off"} · inner ${r.inner.toFixed(1)} · outer ${r.outer.toFixed(1)}`
    );
  });

  const onAvatarInput = (): void => {
    applyAvatarFromSliders();
    const r = game.getIdenticonRotationDegrees();
    const sc = game.getIdenticonScale();
    setStatus(
      `Identicon scale ${sc.toFixed(2)}× · rotation X ${r.x.toFixed(0)}° · Y ${r.y.toFixed(0)}° · Z ${r.z.toFixed(0)}°`
    );
  };
  avatarRx.addEventListener("input", onAvatarInput);
  avatarRy.addEventListener("input", onAvatarInput);
  avatarRz.addEventListener("input", onAvatarInput);

  const onAvatarScaleInput = (): void => {
    game.setIdenticonScale(Number(avatarScale.value));
    avatarScaleVal.textContent = `${game.getIdenticonScale().toFixed(2)}×`;
    const r = game.getIdenticonRotationDegrees();
    const sc = game.getIdenticonScale();
    setStatus(
      `Identicon scale ${sc.toFixed(2)}× · rotation X ${r.x.toFixed(0)}° · Y ${r.y.toFixed(0)}° · Z ${r.z.toFixed(0)}°`
    );
  };
  avatarScale.addEventListener("input", onAvatarScaleInput);

  $("avatar-reset").addEventListener("click", () => {
    game.setIdenticonRotationDegrees(0, 0, 0);
    game.setIdenticonScale(1);
    syncAvatarFields();
    setStatus("Identicon orientation and scale reset");
  });

  const onFloorTileQuadInput = (): void => {
    game.setFloorTileQuadSize(Number(floorTileQuad.value));
    const s = game.getFloorTileQuadSize();
    floorTileQuad.value = String(s);
    floorTileQuadVal.textContent = s.toFixed(3);
    setStatus(`Floor tile quad scale ${s.toFixed(3)} (persists locally)`);
  };
  floorTileQuad.addEventListener("input", onFloorTileQuadInput);

  const onBlockVisualScaleInput = (): void => {
    game.setBlockVisualScale(Number(blockVisualScale.value));
    const s = game.getBlockVisualScale();
    blockVisualScale.value = String(s);
    blockVisualScaleVal.textContent = s.toFixed(3);
    setStatus(`Block visual scale ${s.toFixed(3)} (persists locally)`);
  };
  blockVisualScale.addEventListener("input", onBlockVisualScaleInput);

  const onInspectorPreviewScaleInput = (): void => {
    const id = inspectorPreviewProfileId();
    game.setInspectorPreviewLayout(id, {
      scale: Number(inspectorPreviewScale.value),
    });
    syncInspectorPreviewFields();
    const row = game.getInspectorPreviewLayout(id);
    setStatus(
      `Inspector [${id}] scale ${row.scale.toFixed(2)} (persists locally)`
    );
    notifyInspectorPreviewLayout();
  };
  inspectorPreviewScale.addEventListener("input", onInspectorPreviewScaleInput);

  const onInspectorPreviewPanInput = (): void => {
    const id = inspectorPreviewProfileId();
    game.setInspectorPreviewLayout(id, {
      panX: Number(inspectorPreviewPanX.value),
      panZ: Number(inspectorPreviewPanZ.value),
    });
    syncInspectorPreviewFields();
    const row = game.getInspectorPreviewLayout(id);
    setStatus(
      `Inspector [${id}] pan X ${row.panX.toFixed(2)} · Z ${row.panZ.toFixed(2)} (world)`
    );
    notifyInspectorPreviewLayout();
  };
  inspectorPreviewPanX.addEventListener("input", onInspectorPreviewPanInput);
  inspectorPreviewPanZ.addEventListener("input", onInspectorPreviewPanInput);
  inspectorPreviewProfile.addEventListener("change", () => {
    syncInspectorPreviewFields();
  });

  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== "`" || e.repeat) return;
    const t = document.activeElement;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) openPanel();
  };
  window.addEventListener("keydown", onKey);

  return {
    setMiningChallengeNotice(text: string) {
      reportMiningChallengeNotice(text);
    },
    setBots,
    destroy() {
      window.clearInterval(botsTimer);
      window.removeEventListener("keydown", onKey);
      wrap.remove();
    },
  };
}
