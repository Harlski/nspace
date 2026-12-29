import { apiUrl } from "../net/apiBase.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameWindow } from "../ui/window.js";

export type PlaySpaceTemplateOption = {
  id: string;
  displayName: string;
  isDefault: boolean;
  archived: boolean;
};

const ADMIN_PICK_STORAGE_KEY = "nspace_admin_play_space_template_id";

export async function fetchActivePlaySpaceTemplates(
  token: string
): Promise<PlaySpaceTemplateOption[]> {
  const res = await fetch(apiUrl("/api/admin/play-space-templates"), {
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) return [];
  const body = (await res.json()) as {
    templates?: PlaySpaceTemplateOption[];
  };
  return (body.templates ?? []).filter((t) => !t.archived);
}

/** Admin-only: pick an active template when more than one exists; `null` = cancelled. */
export async function pickPlaySpaceTemplateId(
  token: string,
  parent: HTMLElement
): Promise<string | undefined | null> {
  const templates = await fetchActivePlaySpaceTemplates(token);
  if (templates.length <= 1) return undefined;

  const stored = sessionStorage.getItem(ADMIN_PICK_STORAGE_KEY);
  const defaultId =
    (stored && templates.some((t) => t.id === stored) ? stored : null) ??
    templates.find((t) => t.isDefault)?.id ??
    templates[0]!.id;

  return new Promise((resolve) => {
    const done = (picked: string | null): void => {
      if (w.root.hidden) return;
      w.root.hidden = true;
      windowClosed("play-space-template");
      w.pages.destroy();
      w.root.remove();
      if (picked) sessionStorage.setItem(ADMIN_PICK_STORAGE_KEY, picked);
      resolve(picked);
    };
    const w = gameWindow({
      parent,
      id: "play-space-template",
      className: "play-space-template",
      onClose: () => done(null),
    });
    w.head.title.textContent = "Play space template";
    for (const template of templates) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gw__btn play-space-template__option";
      b.textContent = `${template.displayName}${template.isDefault ? " (default)" : ""}`;
      b.setAttribute("aria-pressed", String(template.id === defaultId));
      b.addEventListener("click", () => done(template.id));
      w.body.append(b);
    }
    windowOpened("play-space-template", () => done(null));
    w.root.hidden = false;
  });
}
