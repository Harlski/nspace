import { ROOM_SIDE_MAX_TILES, ROOM_SIDE_MIN_TILES } from "../game/roomLayouts.js";
import { mountRoomCreatePreview } from "./roomCreatePreview.js";

const PRESETS = [
  { label: "Cozy", side: 10 },
  { label: "Standard", side: 16 },
  { label: "Large", side: 40 },
  { label: "Huge", side: ROOM_SIDE_MAX_TILES },
] as const;
const DEFAULT_SIDE = 16;

export type RoomCreateRequest = {
  displayName: string;
  width: number;
  height: number;
  official: boolean;
  /** Official rooms: players can buy the land around it. */
  land: boolean;
};

export type RoomCreateForm = {
  root: HTMLElement;
  open(opts: { canCreateOfficial: boolean }): void;
  close(): void;
  isOpen(): boolean;
  setAvatar(url: string): void;
  /** Creation was refused: show why and let the player try again. */
  fail(message: string): void;
  dispose(): void;
};

export function clampRoomSide(n: number): number {
  if (!Number.isFinite(n)) return ROOM_SIDE_MIN_TILES;
  return Math.max(ROOM_SIDE_MIN_TILES, Math.min(ROOM_SIDE_MAX_TILES, Math.floor(n)));
}

export function mountRoomCreateForm(opts: {
  parent: HTMLElement;
  closeIconHtml: string;
  minBuildsForPublic: number;
  /** Return false when the request could not be sent. */
  onSubmit(request: RoomCreateRequest): boolean;
  onClose(): void;
}): RoomCreateForm {
  const root = document.createElement("div");
  root.className = "rooms-modal rooms-create-modal";
  root.hidden = true;
  root.setAttribute("role", "presentation");
  const sideField = (id: "w" | "h", label: string): string => `
    <div class="room-create__side">
      <label class="room-create__label" for="rooms-create-${id}">${label}</label>
      <input class="room-create__range" id="rooms-create-${id}-range" type="range" min="${ROOM_SIDE_MIN_TILES}" max="${ROOM_SIDE_MAX_TILES}" aria-label="${label} in tiles" />
      <input class="rooms-modal__input room-create__number" id="rooms-create-${id}" type="number" inputmode="numeric" min="${ROOM_SIDE_MIN_TILES}" max="${ROOM_SIDE_MAX_TILES}" />
    </div>`;
  root.innerHTML = `
    <div class="rooms-modal__dialog room-create" role="dialog" aria-modal="true" aria-labelledby="rooms-create-modal-title">
      <button type="button" class="rooms-modal__close" aria-label="Close">${opts.closeIconHtml}</button>
      <div class="room-create__preview">
        <canvas class="room-create__canvas" aria-hidden="true"></canvas>
        <p class="room-create__stat"></p>
      </div>
      <form class="room-create__form" novalidate>
        <h2 class="rooms-modal__title" id="rooms-create-modal-title">Create a room</h2>
        <div>
          <label class="room-create__label" for="rooms-create-name">Name</label>
          <input class="rooms-modal__input room-create__name" id="rooms-create-name" type="text" maxlength="48" autocomplete="off" placeholder="Your room name" />
        </div>
        <div class="room-create__size">
          <div class="room-create__presets" role="group" aria-label="Room size">
            ${PRESETS.map(
              (p) =>
                `<button type="button" class="room-create__preset" data-side="${p.side}">${p.label}<span>${p.side}×${p.side}</span></button>`
            ).join("")}
          </div>
          ${sideField("w", "Width")}
          ${sideField("h", "Height")}
        </div>
        <label class="rooms-modal__check room-create__official" hidden>
          <input type="checkbox" id="rooms-create-official" />
          <span>Official room (not counted in your limit)</span>
        </label>
        <label class="rooms-modal__check room-create__official room-create__land" hidden>
          <input type="checkbox" id="rooms-create-land" />
          <span>Sell land around it</span>
        </label>
        <p class="room-create__note"></p>
        <p class="rooms-modal__hint room-create__status" role="status" hidden></p>
        <button type="submit" class="rooms-modal__btn room-create__submit">Create &amp; enter</button>
      </form>
    </div>`;
  opts.parent.appendChild(root);

  const $ = <T extends Element>(sel: string): T => root.querySelector(sel) as T;
  const form = $<HTMLFormElement>("form");
  const nameInput = $<HTMLInputElement>("#rooms-create-name");
  const officialRow = $<HTMLElement>(".room-create__official");
  const officialInput = $<HTMLInputElement>("#rooms-create-official");
  const landRow = $<HTMLElement>(".room-create__land");
  const landInput = $<HTMLInputElement>("#rooms-create-land");
  const note = $<HTMLElement>(".room-create__note");
  const status = $<HTMLElement>(".room-create__status");
  const submit = $<HTMLButtonElement>(".room-create__submit");
  const stat = $<HTMLElement>(".room-create__stat");
  const presets = [...root.querySelectorAll<HTMLButtonElement>(".room-create__preset")];
  const preview = mountRoomCreatePreview($<HTMLCanvasElement>("canvas"));
  const size = { w: DEFAULT_SIDE, h: DEFAULT_SIDE };

  const sides = (["w", "h"] as const).map((axis) => ({
    axis,
    number: $<HTMLInputElement>(`#rooms-create-${axis}`),
    range: $<HTMLInputElement>(`#rooms-create-${axis}-range`),
  }));

  /** `typing` keeps the half-typed text in that number field ("1" on the way to "100"). */
  function syncSize(typing?: HTMLInputElement): void {
    for (const s of sides) {
      s.range.value = String(size[s.axis]);
      if (s.number !== typing) s.number.value = String(size[s.axis]);
    }
    for (const p of presets) {
      const side = Number(p.dataset.side);
      p.setAttribute("aria-pressed", String(size.w === side && size.h === side));
    }
    stat.textContent = `${size.w} × ${size.h} · ${(size.w * size.h).toLocaleString("en-US")} tiles`;
    preview.setSize(size.w, size.h);
  }

  function syncNote(): void {
    landRow.hidden = officialRow.hidden || !officialInput.checked;
    if (landRow.hidden) landInput.checked = false;
    if (landInput.checked) {
      note.textContent = "Players buy the land outside the walls. Starts private. Who can enter follows the Land setting in admin Settings.";
      return;
    }
    note.textContent = officialInput.checked
      ? `You can add floor later, up to ${ROOM_SIDE_MAX_TILES}×${ROOM_SIDE_MAX_TILES}. Starts private; make it public any time from Edit.`
      : `You can add floor later, up to ${ROOM_SIDE_MAX_TILES}×${ROOM_SIDE_MAX_TILES}. Starts private; build ${opts.minBuildsForPublic} things to make it public from Edit.`;
  }

  function showStatus(message: string, kind: "error" | "busy"): void {
    status.textContent = message;
    status.hidden = message === "";
    status.classList.toggle("room-create__status--busy", kind === "busy");
  }

  for (const s of sides) {
    s.range.addEventListener("input", () => {
      size[s.axis] = clampRoomSide(Number(s.range.value));
      syncSize();
    });
    s.number.addEventListener("input", () => {
      size[s.axis] = clampRoomSide(Number(s.number.value));
      syncSize(s.number);
    });
    s.number.addEventListener("change", () => syncSize());
  }
  for (const p of presets) {
    p.addEventListener("click", () => {
      size.w = size.h = Number(p.dataset.side);
      syncSize();
    });
  }
  officialInput.addEventListener("change", syncNote);
  landInput.addEventListener("change", syncNote);
  $<HTMLButtonElement>(".rooms-modal__close").addEventListener("click", () => opts.onClose());
  root.addEventListener("click", (e) => {
    if (e.target === root) opts.onClose();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    syncSize();
    const displayName = nameInput.value.trim();
    if (!displayName) {
      showStatus("Enter a room name.", "error");
      nameInput.focus();
      return;
    }
    const sent = opts.onSubmit({
      displayName,
      width: size.w,
      height: size.h,
      official: !officialRow.hidden && officialInput.checked,
      land: landInput.checked,
    });
    if (!sent) {
      showStatus("Not connected. Try again in a moment.", "error");
      return;
    }
    submit.disabled = true;
    showStatus("Creating room…", "busy");
  });

  return {
    root,
    open({ canCreateOfficial }) {
      nameInput.value = "";
      size.w = size.h = DEFAULT_SIDE;
      officialInput.checked = false;
      officialRow.hidden = !canCreateOfficial;
      submit.disabled = false;
      showStatus("", "error");
      syncNote();
      root.hidden = false;
      syncSize();
    },
    close() {
      submit.disabled = false;
      root.hidden = true;
    },
    isOpen: () => !root.hidden,
    setAvatar: (url) => preview.setAvatar(url),
    fail(message) {
      submit.disabled = false;
      showStatus(message, "error");
    },
    dispose() {
      preview.dispose();
      root.remove();
    },
  };
}
