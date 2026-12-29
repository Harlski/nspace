/**
 * In-world UI for object prefab save (drag bbox) and place (stamp catalog).
 */
import type { DesignWire } from "../net/ws.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

export type PrefabBbox = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export type PrefabCaptureStats = {
  footprintW: number;
  footprintD: number;
  tileCount: number;
  previewDataUrl: string | null;
};

export type PrefabPublishPayload = {
  bbox: PrefabBbox;
  name: string;
  description: string;
  visibility: "private" | "public";
  priceNim: string;
};

export type PrefabAuthoringMode = "save" | "place";

export type ObjectPrefabAuthoringUi = {
  setPrefabToolActive: (active: boolean) => void;
  setAllowPublish: (allow: boolean) => void;
  setMode: (mode: PrefabAuthoringMode) => void;
  getMode: () => PrefabAuthoringMode;
  onModeChange: (cb: (mode: PrefabAuthoringMode) => void) => void;
  setSaveModeActive: (active: boolean) => void;
  isSaveModeActive: () => boolean;
  setPlaceModeActive: (active: boolean) => void;
  isPlaceModeActive: () => boolean;
  setPlaceableDesigns: (designs: DesignWire[]) => void;
  getPlaceableDesigns: () => readonly DesignWire[];
  selectDesign: (designId: string | null) => void;
  getSelectedDesign: () => DesignWire | null;
  getSelectedDesignId: () => string | null;
  getAllowPublish: () => boolean;
  onDesignChange: (cb: (design: DesignWire | null) => void) => void;
  onCatalogChange: (cb: (() => void) | null) => void;
  updateStats: (stats: PrefabCaptureStats | null) => void;
  /** Size of what is marked for saving, or empty. */
  getStats: () => string;
  /** Live capture thumbnail in the build preview satellite (above the dock). */
  bindSavePreviewHost: (host: HTMLElement, img: HTMLImageElement) => void;
  onSaveCapturePreviewChange: (cb: (() => void) | null) => void;
  openPublishModal: (
    bbox: PrefabBbox,
    previewDataUrl: string | null,
    onSubmit: (payload: PrefabPublishPayload) => void
  ) => void;
  closePublishModal: () => void;
  onPublishModalClose: (cb: (() => void) | null) => void;
  setPublishBusy: (busy: boolean) => void;
  showPublishError: (message: string) => void;
  setMobilePresetSize: (size: 3 | 4 | 6) => void;
  getMobilePresetSize: () => 3 | 4 | 6;
};

export function createObjectPrefabAuthoringUi(parent: HTMLElement): ObjectPrefabAuthoringUi {
  let prefabToolActive = false;
  let allowPublish = false;
  let mode: PrefabAuthoringMode = "place";
  let mobilePresetSize: 3 | 4 | 6 = 3;
  let pendingSubmit: ((payload: PrefabPublishPayload) => void) | null = null;
  let pendingBbox: PrefabBbox | null = null;
  let placeableDesigns: DesignWire[] = [];
  let selectedDesignId: string | null = null;
  let modeChangeCb: ((mode: PrefabAuthoringMode) => void) | null = null;
  let designChangeCb: ((design: DesignWire | null) => void) | null = null;
  let catalogChangeCb: (() => void) | null = null;
  let publishModalCloseCb: (() => void) | null = null;
  let saveCapturePreviewChangeCb: (() => void) | null = null;
  let statsText = "";
  let savePreviewHost: HTMLElement | null = null;
  let savePreviewImg: HTMLImageElement | null = null;

  function selectedDesign(): DesignWire | null {
    if (!selectedDesignId) return null;
    return placeableDesigns.find((d) => d.id === selectedDesignId) ?? null;
  }

  function syncModeChrome(): void {
    if (!allowPublish && mode === "save") {
      mode = "place";
    }
  }

  function emitMode(): void {
    syncModeChrome();
    modeChangeCb?.(mode);
    catalogChangeCb?.();
  }

  function emitDesign(): void {
    designChangeCb?.(selectedDesign());
  }

  function keepSelectedDesign(): void {
    if (!placeableDesigns.some((d) => d.id === selectedDesignId)) {
      selectedDesignId = placeableDesigns[0]?.id ?? null;
    }
    emitDesign();
    if (placeableDesigns.length > 0) catalogChangeCb?.();
  }

  const w = gameWindow({ parent, id: "prefab-save", className: "prefab-save", onClose: closePublishModal });
  w.head.title.textContent = "Save prefab";
  const dialog = w.panel;
  w.body.innerHTML = `
    <div class="prefab-save__top">
      <div class="prefab-save__preview" data-prefab-publish-preview>
        <img data-prefab-publish-preview-img alt="" width="88" height="88" decoding="async" draggable="false" />
        <p data-prefab-publish-preview-empty hidden>No blocks</p>
      </div>
      <div class="prefab-save__fields">
        <input type="text" class="gw__input" data-prefab-name maxlength="12" placeholder="Name" aria-label="Name" autocomplete="off" />
        <div class="gw__tabs prefab-save__vis" role="group" aria-label="Who can place it">
          <button type="button" class="gw__tab" data-prefab-vis="private">Private</button>
          <button type="button" class="gw__tab" data-prefab-vis="public">Public</button>
        </div>
      </div>
    </div>
    <textarea class="gw__input" data-prefab-desc maxlength="256" rows="2" placeholder="Description (optional)" aria-label="Description"></textarea>
    <p class="gw__note gw__note--error" data-prefab-error role="status" hidden></p>
  `;
  const publishBtn = document.createElement("button");
  publishBtn.type = "button";
  publishBtn.className = "gw__btn gw__btn--primary";
  publishBtn.textContent = "Save";
  w.foot.append(publishBtn);

  const nameInput = dialog.querySelector(
    "[data-prefab-name]"
  ) as HTMLInputElement;
  const descInput = dialog.querySelector(
    "[data-prefab-desc]"
  ) as HTMLTextAreaElement;
  const visPrivateBtn = dialog.querySelector(
    '[data-prefab-vis="private"]'
  ) as HTMLButtonElement;
  const visPublicBtn = dialog.querySelector(
    '[data-prefab-vis="public"]'
  ) as HTMLButtonElement;
  let publishVisibility: "private" | "public" = "private";

  function syncPublishVisibilityUi(): void {
    const priv = publishVisibility === "private";
    visPrivateBtn.setAttribute("aria-pressed", String(priv));
    visPublicBtn.setAttribute("aria-pressed", String(!priv));
  }

  function setPublishVisibility(next: "private" | "public"): void {
    publishVisibility = next;
    syncPublishVisibilityUi();
  }

  visPrivateBtn.addEventListener("click", (e) => {
    e.preventDefault();
    setPublishVisibility("private");
  });
  visPublicBtn.addEventListener("click", (e) => {
    e.preventDefault();
    setPublishVisibility("public");
  });

  const errEl = dialog.querySelector(
    "[data-prefab-error]"
  ) as HTMLParagraphElement;
  const publishPreviewWrap = dialog.querySelector(
    "[data-prefab-publish-preview]"
  ) as HTMLDivElement;
  const publishPreviewImg = dialog.querySelector(
    "[data-prefab-publish-preview-img]"
  ) as HTMLImageElement;
  const publishPreviewEmpty = dialog.querySelector(
    "[data-prefab-publish-preview-empty]"
  ) as HTMLParagraphElement;

  function setCapturePreview(
    previewDataUrl: string | null,
    opts?: { inModal?: boolean }
  ): void {
    const inModal = opts?.inModal ?? false;
    if (inModal) {
      publishPreviewWrap.hidden = false;
      if (previewDataUrl) {
        publishPreviewImg.src = previewDataUrl;
        publishPreviewImg.hidden = false;
        publishPreviewEmpty.hidden = true;
      } else {
        publishPreviewImg.removeAttribute("src");
        publishPreviewImg.hidden = true;
        publishPreviewEmpty.hidden = false;
      }
      return;
    }
    if (savePreviewHost && savePreviewImg) {
      if (previewDataUrl) {
        savePreviewImg.src = previewDataUrl;
        savePreviewHost.hidden = false;
      } else {
        savePreviewImg.removeAttribute("src");
        savePreviewHost.hidden = true;
      }
    }
    if (!inModal) {
      saveCapturePreviewChangeCb?.();
    }
  }

  function closePublishModal(): void {
    windowClosed("prefab-save");
    w.root.hidden = true;
    pendingSubmit = null;
    pendingBbox = null;
    errEl.hidden = true;
    publishBtn.disabled = false;
    publishPreviewWrap.hidden = true;
    publishPreviewImg.removeAttribute("src");
    publishModalCloseCb?.();
  }

  publishBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (!pendingSubmit || !pendingBbox) return;
    const name = nameInput.value.trim();
    if (!name) {
      errEl.textContent = "Name is required.";
      errEl.hidden = false;
      return;
    }
    if (name.length > 12) {
      errEl.textContent = "Name must be 12 characters or fewer.";
      errEl.hidden = false;
      return;
    }
    errEl.hidden = true;
    pendingSubmit({
      bbox: pendingBbox,
      name,
      description: descInput.value.trim(),
      visibility: publishVisibility,
      priceNim: "0",
    });
  });

  syncModeChrome();

  return {
    setPrefabToolActive(active: boolean) {
      prefabToolActive = active;
      if (!active) closePublishModal();
    },
    setAllowPublish(allow: boolean) {
      allowPublish = allow;
      if (allow && mode === "save") {
        /* keep */
      } else if (!allow && mode === "save") {
        mode = "place";
      }
      syncModeChrome();
    },
    setMode(next: PrefabAuthoringMode) {
      if (next === "save" && !allowPublish) {
        mode = "place";
      } else {
        mode = next;
      }
      emitMode();
    },
    getMode: () => mode,
    onModeChange(cb) {
      modeChangeCb = cb;
    },
    setSaveModeActive(active: boolean) {
      if (active) this.setMode("save");
      else if (mode === "save") this.setMode("place");
    },
    isSaveModeActive: () => prefabToolActive && mode === "save",
    setPlaceModeActive(active: boolean) {
      if (active) this.setMode("place");
      else if (mode === "place" && allowPublish) this.setMode("save");
    },
    isPlaceModeActive: () => prefabToolActive && mode === "place",
    setPlaceableDesigns(designs: DesignWire[]) {
      placeableDesigns = designs.filter((d) => d.kind === "object");
      keepSelectedDesign();
    },
    getPlaceableDesigns: () => placeableDesigns,
    selectDesign(designId: string | null) {
      if (designId && !placeableDesigns.some((d) => d.id === designId)) {
        return;
      }
      if (placeableDesigns.length === 0) {
        selectedDesignId = null;
      } else {
        selectedDesignId = designId ?? placeableDesigns[0]!.id;
      }
      emitDesign();
      catalogChangeCb?.();
    },
    getSelectedDesign: selectedDesign,
    getSelectedDesignId: () => selectedDesignId,
    getAllowPublish: () => allowPublish,
    onDesignChange(cb) {
      designChangeCb = cb;
    },
    onCatalogChange(cb) {
      catalogChangeCb = cb;
    },
    bindSavePreviewHost(host, img) {
      savePreviewHost = host;
      savePreviewImg = img;
    },
    onSaveCapturePreviewChange(cb) {
      saveCapturePreviewChangeCb = cb;
    },
    getStats: () => statsText,
    updateStats(stats: PrefabCaptureStats | null) {
      statsText = stats ? `${stats.footprintW}×${stats.footprintD} · ${stats.tileCount} tiles` : "";
      if (!stats) {
        setCapturePreview(null);
        return;
      }
      setCapturePreview(stats.previewDataUrl);
    },
    openPublishModal(bbox, previewDataUrl, onSubmit) {
      pendingBbox = bbox;
      pendingSubmit = onSubmit;
      nameInput.value = "";
      descInput.value = "";
      setPublishVisibility("private");
      errEl.hidden = true;
      setCapturePreview(previewDataUrl, { inModal: true });
      windowOpened("prefab-save", closePublishModal);
      w.root.hidden = false;
      w.pages.first();
    },
    closePublishModal,
    onPublishModalClose(cb) {
      publishModalCloseCb = cb;
    },
    setPublishBusy(busy: boolean) {
      publishBtn.disabled = busy;
      publishBtn.textContent = busy ? "Saving…" : "Save";
    },
    showPublishError(message: string) {
      errEl.textContent = message;
      errEl.hidden = false;
      publishBtn.disabled = false;
      publishBtn.textContent = "Save";
    },
    setMobilePresetSize(size: 3 | 4 | 6) {
      mobilePresetSize = size;
    },
    getMobilePresetSize: () => mobilePresetSize,
  };
}

export function nimToLunaString(nim: string): string {
  const trimmed = nim.trim();
  if (!trimmed || trimmed === "0") return "0";
  const parts = trimmed.split(".");
  const whole = parts[0] ?? "0";
  const frac = (parts[1] ?? "").padEnd(4, "0").slice(0, 4);
  const luna = BigInt(whole) * 100000n + BigInt(frac || "0");
  return luna.toString();
}
