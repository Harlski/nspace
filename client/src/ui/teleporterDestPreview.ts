import { Game } from "../game/Game.js";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

/** Same-room bidirectional pair sentinel (matches build dock / server pair configure). */
export const TELEPORTER_PAIR_ROOM_VALUE = "__THIS_ROOM_PAIR__";

export type TeleporterDestinationPickerRoom = {
  id: string;
  displayName: string;
};

export type TeleporterDestinationPickerResult =
  | { ok: true; roomId: string; x: number; z: number }
  | { ok: false; reason: "cancelled" | "load_failed" | "unauthorized" };

export type OpenTeleporterDestinationPickerOpts = {
  rooms: TeleporterDestinationPickerRoom[];
  hubRoomId: string;
  currentRoomId: string;
  initialRoomId: string;
  initialX: number;
  initialZ: number;
  /** The teleporter itself: the view of its own room opens there. */
  source?: { x: number; z: number };
  /** When true, room select is locked to the linked-pair "This room" option. */
  lockToPairOnly: boolean;
  token: string;
  apiBase?: string;
};

/** @deprecated Use {@link OpenTeleporterDestinationPickerOpts} */
export type TeleporterDestPreviewResult = TeleporterDestinationPickerResult;

/** @deprecated Use {@link OpenTeleporterDestinationPickerOpts} */
export type TeleporterDestPreviewOpts = {
  roomId: string;
  displayName: string;
  token: string;
  initialX: number;
  initialZ: number;
  apiBase?: string;
};

let activeCleanup: (() => void) | null = null;

export function closeTeleporterDestPreview(): void {
  activeCleanup?.();
  activeCleanup = null;
}

export async function openTeleporterDestinationPicker(
  opts: OpenTeleporterDestinationPickerOpts
): Promise<TeleporterDestinationPickerResult> {
  closeTeleporterDestPreview();

  return new Promise((resolve) => {
    void runTeleporterDestinationPicker(opts, resolve);
  });
}

/** @deprecated Use {@link openTeleporterDestinationPicker} */
export async function openTeleporterDestPreview(
  opts: TeleporterDestPreviewOpts
): Promise<TeleporterDestPreviewResult> {
  return openTeleporterDestinationPicker({
    rooms: [{ id: opts.roomId, displayName: opts.displayName }],
    hubRoomId: "",
    currentRoomId: opts.roomId,
    initialRoomId: opts.roomId,
    initialX: opts.initialX,
    initialZ: opts.initialZ,
    lockToPairOnly: false,
    token: opts.token,
    apiBase: opts.apiBase,
  });
}

function normalizeId(id: string): string {
  return id.trim().toLowerCase();
}

function layoutRoomId(selectedRoomId: string, currentRoomId: string): string | null {
  const sel = selectedRoomId.trim();
  if (!sel || sel === TELEPORTER_PAIR_ROOM_VALUE) {
    return normalizeId(currentRoomId);
  }
  return normalizeId(sel);
}

function isHubSelection(selectedRoomId: string, hubRoomId: string): boolean {
  return Boolean(hubRoomId) && normalizeId(selectedRoomId) === normalizeId(hubRoomId);
}

async function runTeleporterDestinationPicker(
  opts: OpenTeleporterDestinationPickerOpts,
  resolve: (result: TeleporterDestinationPickerResult) => void
): Promise<void> {
  const base = (opts.apiBase ?? "").replace(/\/$/, "");
  const currentRoomId = normalizeId(opts.currentRoomId);

  const cancel = (): void => finish({ ok: false, reason: "cancelled" });
  const w = gameWindow({ parent: document.body, id: "teleporter-destination", className: "teleporter-window", onClose: cancel });
  const dlg = w.panel;
  w.head.title.textContent = "Set destination";
  w.body.innerHTML = `
    <select id="tp-dest-room-select" class="gw__input" aria-label="Destination room"></select>
    <p class="gw__text teleporter-window__coords" aria-live="polite"></p>
    <p class="gw__text teleporter-window__hub-note" hidden>Players land where everybody enters the Hub. There is no tile to choose.</p>
    <div class="teleporter-window__map">
      <div class="teleporter-window__host"></div>
      <p class="teleporter-window__status" hidden></p>
    </div>`;
  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = "gw__btn gw__btn--primary";
  confirmBtn.textContent = "Confirm";
  confirmBtn.disabled = true;
  w.foot.append(confirmBtn);
  windowOpened("teleporter", cancel);
  w.root.hidden = false;

  const roomSelect = dlg.querySelector(
    "#tp-dest-room-select"
  ) as HTMLSelectElement;
  const coordsEl = dlg.querySelector(
    ".teleporter-window__coords"
  ) as HTMLElement;
  const hubNoteEl = dlg.querySelector(
    ".teleporter-window__hub-note"
  ) as HTMLElement;
  const statusEl = dlg.querySelector(
    ".teleporter-window__status"
  ) as HTMLElement;
  const canvasWrap = dlg.querySelector(
    ".teleporter-window__map"
  ) as HTMLElement;
  const hostEl = dlg.querySelector(
    ".teleporter-window__host"
  ) as HTMLElement;
  roomSelect.replaceChildren();
  if (opts.lockToPairOnly) {
    const pairOpt = document.createElement("option");
    pairOpt.value = TELEPORTER_PAIR_ROOM_VALUE;
    pairOpt.textContent = "This room";
    roomSelect.appendChild(pairOpt);
    roomSelect.disabled = true;
  } else {
    const pairOpt = document.createElement("option");
    pairOpt.value = TELEPORTER_PAIR_ROOM_VALUE;
    pairOpt.textContent = "This room (linked pair)";
    roomSelect.appendChild(pairOpt);
    const seen = new Set<string>();
    for (const row of opts.rooms) {
      const rid = normalizeId(row.id);
      if (!rid || seen.has(rid)) continue;
      seen.add(rid);
      const o = document.createElement("option");
      o.value = rid;
      o.textContent = row.displayName;
      roomSelect.appendChild(o);
    }
  }

  let selectedRoomId = opts.initialRoomId.trim() || TELEPORTER_PAIR_ROOM_VALUE;
  if (opts.lockToPairOnly) {
    selectedRoomId = TELEPORTER_PAIR_ROOM_VALUE;
  } else {
    const match = [...roomSelect.options].find(
      (op) =>
        op.value === selectedRoomId ||
        normalizeId(op.value) === normalizeId(selectedRoomId)
    );
    roomSelect.value = match?.value ?? TELEPORTER_PAIR_ROOM_VALUE;
    selectedRoomId = roomSelect.value;
  }

  let pickedX = Math.floor(opts.initialX);
  let pickedZ = Math.floor(opts.initialZ);
  let hasPick =
    !isHubSelection(selectedRoomId, opts.hubRoomId) &&
    Number.isFinite(opts.initialX) &&
    Number.isFinite(opts.initialZ);

  let game: Game | null = null;
  let raf = 0;
  let disposed = false;
  let loadGen = 0;
  let pointerHandler: ((ev: PointerEvent) => void) | null = null;

  const syncCoords = (): void => {
    if (isHubSelection(selectedRoomId, opts.hubRoomId)) {
      coordsEl.textContent = "";
      confirmBtn.disabled = false;
      return;
    }
    coordsEl.textContent = hasPick
      ? `Players land on (${pickedX}, ${pickedZ}). Tap another tile to change it.`
      : "Tap the tile where players land.";
    confirmBtn.disabled = !hasPick;
  };

  const detachPointer = (): void => {
    if (pointerHandler) {
      hostEl.removeEventListener("pointerdown", pointerHandler);
      pointerHandler = null;
    }
  };

  const stopPreviewLoop = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const disposePreviewGame = (): void => {
    detachPointer();
    stopPreviewLoop();
    game?.dispose();
    game = null;
    hostEl.replaceChildren();
  };

  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    windowClosed("teleporter");
    disposePreviewGame();
    w.root.hidden = true;
    w.pages.destroy();
    w.root.remove();
    if (activeCleanup === cleanup) activeCleanup = null;
  };

  activeCleanup = cleanup;

  const finish = (result: TeleporterDestinationPickerResult): void => {
    cleanup();
    resolve(result);
  };

  confirmBtn.addEventListener("click", () => {
    if (isHubSelection(selectedRoomId, opts.hubRoomId)) {
      finish({ ok: true, roomId: opts.hubRoomId, x: 0, z: 0 });
      return;
    }
    if (!hasPick) return;
    finish({
      ok: true,
      roomId: selectedRoomId,
      x: pickedX,
      z: pickedZ,
    });
  });

  const loadLayoutForSelection = async (): Promise<void> => {
    const gen = ++loadGen;
    syncCoords();

    if (isHubSelection(selectedRoomId, opts.hubRoomId)) {
      disposePreviewGame();
      canvasWrap.hidden = true;
      hubNoteEl.hidden = false;
      statusEl.hidden = true;
      return;
    }

    canvasWrap.hidden = false;
    hubNoteEl.hidden = true;

    const rid = layoutRoomId(selectedRoomId, opts.currentRoomId);
    if (!rid) {
      disposePreviewGame();
      canvasWrap.hidden = false;
      statusEl.hidden = false;
      statusEl.textContent = "Choose a destination room.";
      return;
    }

    disposePreviewGame();
    statusEl.hidden = false;
    statusEl.textContent = "Loading room…";

    const layoutUrl = `${base}/api/rooms/${encodeURIComponent(rid)}/layout`;
    let snapshot: Awaited<ReturnType<typeof fetchLayout>>;
    try {
      snapshot = await fetchLayout(layoutUrl, opts.token);
    } catch {
      if (gen !== loadGen || disposed) return;
      statusEl.textContent = "Could not load room layout.";
      return;
    }

    if (gen !== loadGen || disposed) return;

    if (snapshot.kind === "unauthorized") {
      statusEl.textContent = "Not authorized to preview this room.";
      return;
    }
    if (snapshot.kind === "error") {
      statusEl.textContent = "Could not load room layout.";
      return;
    }

    try {
      statusEl.hidden = true;
      game = new Game(hostEl);
      game.applyRoomLayoutSnapshot(snapshot.data, {
        focus: rid === normalizeId(opts.currentRoomId) ? opts.source : undefined,
      });
      if (hasPick) {
        game.setPreviewLandingHintHighlight({ x: pickedX, z: pickedZ });
      }
    } catch (err) {
      if (gen !== loadGen || disposed) return;
      statusEl.hidden = false;
      statusEl.textContent =
        err instanceof Error ? err.message : "Could not open room preview.";
      return;
    }

    pointerHandler = (ev: PointerEvent): void => {
      if (!game || ev.button !== 0) return;
      const tile = game.pickWalkableFloorAtScreen(ev.clientX, ev.clientY);
      if (!tile) return;
      pickedX = tile.x;
      pickedZ = tile.z;
      hasPick = true;
      game.setPreviewLandingHintHighlight({ x: pickedX, z: pickedZ });
      syncCoords();
    };
    hostEl.addEventListener("pointerdown", pointerHandler);

    let last = performance.now();
    const loop = (now: number): void => {
      if (disposed || !game || gen !== loadGen) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      game.tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    syncCoords();
  };

  roomSelect.addEventListener("change", () => {
    selectedRoomId = roomSelect.value;
    if (isHubSelection(selectedRoomId, opts.hubRoomId)) {
      hasPick = false;
    } else if (selectedRoomId === TELEPORTER_PAIR_ROOM_VALUE) {
      pickedX = Math.floor(opts.initialX);
      pickedZ = Math.floor(opts.initialZ);
      hasPick =
        Number.isFinite(opts.initialX) && Number.isFinite(opts.initialZ);
    } else {
      hasPick = false;
    }
    void loadLayoutForSelection();
  });

  await loadLayoutForSelection();
}

async function fetchLayout(
  url: string,
  token: string
): Promise<
  | { kind: "ok"; data: Parameters<Game["applyRoomLayoutSnapshot"]>[0] }
  | { kind: "unauthorized" }
  | { kind: "error" }
> {
  const r = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (r.status === 401 || r.status === 403) return { kind: "unauthorized" };
  if (!r.ok) return { kind: "error" };
  const data = (await r.json()) as Parameters<Game["applyRoomLayoutSnapshot"]>[0];
  return { kind: "ok", data };
}
