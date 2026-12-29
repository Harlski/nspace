import { t } from "@nspace/i18n";
import { notes } from "../ui/notes.js";
import "./notice.css";

export type RefreshNotice = {
  /** `soon`: the page is about to reload by itself. */
  show: (soon: boolean) => void;
  hide: () => void;
};

/** Small bar that offers the new version. */
export function createRefreshNotice(onReload: () => Promise<void>): RefreshNotice {
  const root = document.createElement("div");
  root.className = "client-refresh";
  root.setAttribute("role", "status");
  // A click here must not also walk the player there.
  root.addEventListener("pointerdown", (e) => e.stopPropagation());
  const text = document.createElement("span");
  const reload = document.createElement("button");
  reload.type = "button";
  reload.className = "client-refresh__reload";
  reload.addEventListener("click", () => {
    reload.disabled = true;
    void onReload().finally(() => (reload.disabled = false));
  });
  const close = document.createElement("button");
  close.type = "button";
  close.className = "client-refresh__close";
  close.textContent = "×";
  let closed = false;
  close.addEventListener("click", () => {
    closed = true;
    root.remove();
  });
  root.append(text, reload, close);

  return {
    show(soon) {
      if (closed && !soon) return;
      const line = t(soon ? "clientRefresh.soon" : "clientRefresh.ready");
      if (text.textContent !== line) text.textContent = line;
      reload.textContent = t("clientRefresh.reload");
      close.setAttribute("aria-label", t("common.close"));
      const place = notes(document.body);
      if (root.parentElement !== place) place.append(root);
    },
    hide: () => root.remove(),
  };
}
