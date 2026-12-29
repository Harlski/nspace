/** A sign in the world: write a new one, read one, and change your own. */
import { t } from "@nspace/i18n";
import { windowClosed, windowOpened } from "./oneWindow.js";
import { gameWindow } from "./window.js";

export type Sign = {
  id: string;
  x: number;
  z: number;
  message: string;
  createdBy: string;
  createdAt: number;
};

export type SignWindow = {
  /** Ask for the text of a sign that will stand here. */
  write(x: number, z: number): void;
  read(sign: Sign): void;
  close(): void;
  /** The server did not take the new text. */
  saveFailed(message: string): void;
  /** The signs of the room as the server has them now. */
  sync(signs: readonly { id: string; message: string }[]): void;
};

export function createSignWindow(o: {
  parent: HTMLElement;
  maxLength: number;
  isOwner: (address: string) => boolean;
  /** What an address is called until its name is known. */
  shortName: (address: string) => string;
  author: (address: string) => Promise<string>;
  identicon: (img: HTMLImageElement, address: string) => void;
  onAuthor: (address: string, name: string) => void;
  onPlace: (x: number, z: number, message: string) => void;
  onSave: (id: string, message: string) => void;
  onClose?: () => void;
}): SignWindow {
  let tile: { x: number; z: number } | null = null;
  let sign: Sign | null = null;
  let editing = false;
  let saving = false;

  const w = gameWindow({
    parent: o.parent,
    id: "sign",
    className: "sign-window",
    onClose: close,
    onBack: () => {
      if (!sign || !editing) return false;
      show(false);
      return true;
    },
  });
  const button = (cls: string, run: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.addEventListener("click", run);
    return b;
  };
  const text = document.createElement("p");
  text.className = "sign-window__text";
  const field = document.createElement("textarea");
  field.className = "gw__input sign-window__field";
  field.rows = 4;
  field.maxLength = o.maxLength;
  const note = document.createElement("p");
  note.className = "gw__note";
  note.setAttribute("role", "status");
  w.body.append(text, field, note);

  const author = button("sign-window__author", () => {
    if (!sign) return;
    const { createdBy } = sign;
    const name = authorName.textContent ?? "";
    close();
    o.onAuthor(createdBy, name);
  });
  const face = document.createElement("img");
  face.alt = "";
  face.width = face.height = 24;
  const authorName = document.createElement("span");
  author.append(face, authorName);
  const count = document.createElement("span");
  count.className = "sign-window__count";
  const edit = button("gw__btn", () => show(true));
  const save = button("gw__btn gw__btn--primary", submit);
  w.foot.append(author, count, edit, save);

  function say(message: string, error = false): void {
    note.textContent = message;
    note.hidden = !message;
    note.classList.toggle("gw__note--error", error);
  }

  function syncCount(): void {
    count.textContent = `${field.value.length} / ${o.maxLength}`;
    save.disabled = !field.value.trim();
  }

  function show(edits: boolean): void {
    editing = edits;
    w.head.title.textContent = t(sign ? "sign.title" : "sign.new");
    w.head.back.hidden = !sign || !edits;
    text.hidden = edits;
    text.textContent = sign?.message ?? "";
    field.hidden = count.hidden = save.hidden = !edits;
    field.value = sign?.message ?? "";
    field.placeholder = t("sign.placeholder");
    field.setAttribute("aria-label", t("sign.placeholder"));
    save.textContent = t(sign ? "common.save" : "sign.place");
    edit.textContent = t("common.edit");
    edit.hidden = edits || !sign || !o.isOwner(sign.createdBy);
    author.hidden = edits || !sign;
    say("");
    syncCount();
    if (edits) requestAnimationFrame(() => field.focus({ preventScroll: true }));
  }

  function open(): void {
    windowOpened("sign", close);
    w.root.hidden = false;
  }

  function close(): void {
    if (w.root.hidden) return;
    windowClosed("sign");
    w.root.hidden = true;
    sign = tile = null;
    editing = saving = false;
    o.onClose?.();
  }

  function submit(): void {
    const message = field.value.trim();
    if (!message) return say(t("sign.empty"), true);
    if (tile) {
      const { x, z } = tile;
      close();
      o.onPlace(x, z, message);
    } else if (sign) {
      saving = true;
      say(t("common.saving"));
      o.onSave(sign.id, message);
    }
  }

  field.addEventListener("input", syncCount);
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
    // Escape goes on to the window, everything else is typing.
    if (e.key !== "Escape") e.stopPropagation();
  });

  return {
    write(x, z) {
      sign = null;
      tile = { x, z };
      show(true);
      open();
    },
    read(next) {
      sign = { ...next };
      tile = null;
      saving = false;
      show(false);
      open();
      const { createdBy } = next;
      authorName.textContent = o.shortName(createdBy);
      o.identicon(face, createdBy);
      void o.author(createdBy).then((name) => {
        if (sign?.id === next.id) authorName.textContent = name;
      });
      w.head.close.focus({ preventScroll: true });
    },
    close,
    saveFailed(message) {
      if (!sign || !saving) return;
      saving = false;
      say(message, true);
    },
    sync(signs) {
      const now = signs.find((s) => s.id === sign?.id);
      if (!sign || !now) return;
      sign = { ...sign, message: now.message };
      if (saving) {
        saving = false;
        show(false);
        say(t("common.saved"));
      } else if (!editing) text.textContent = now.message;
    },
  };
}
