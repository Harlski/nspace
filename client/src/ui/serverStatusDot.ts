import { t } from "@nspace/i18n";
import { apiUrl } from "../net/apiBase.js";
import { TELEGRAM_URL } from "../socialLinks.js";

type ServerStatus = "checking" | "online" | "offline";

/** How often to re-check while the server answers. */
const ONLINE_POLL_MS = 30_000;
/** Re-check sooner while it is down (e.g. restarting after a deploy). */
const OFFLINE_POLL_MS = 10_000;
const REQUEST_TIMEOUT_MS = 6_000;

/**
 * Green / red "Server online / offline" indicator for the login screen.
 * Polls `GET /api/health` (same-origin on nimiq.space via the Vercel `/api` rewrite),
 * pauses while the tab is hidden, and re-checks as soon as it becomes visible.
 * The pill links to the community Telegram (new tab), where outages and updates are announced.
 * Returns a dispose function.
 */
export function mountServerStatusDot(host: HTMLElement): () => void {
  const el = document.createElement("a");
  el.className = "main-menu__server-status";
  el.href = TELEGRAM_URL;
  el.target = "_blank";
  el.rel = "noopener noreferrer";
  el.title = "Telegram";
  el.innerHTML =
    '<span class="main-menu__server-status-dot" aria-hidden="true"></span>' +
    '<span class="main-menu__server-status-label" role="status" aria-live="polite"></span>';
  host.appendChild(el);
  const label = el.querySelector(".main-menu__server-status-label") as HTMLElement;

  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: AbortController | null = null;
  let status: ServerStatus | null = null;

  const render = (next: ServerStatus) => {
    if (next === status) return;
    status = next;
    el.dataset.status = next;
    label.textContent = t(`serverStatus.${next}`);
  };

  const schedule = () => {
    if (disposed || document.hidden) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(check, status === "online" ? ONLINE_POLL_MS : OFFLINE_POLL_MS);
  };

  async function check(): Promise<void> {
    if (disposed) return;
    timer = null;
    inFlight?.abort();
    const ctrl = new AbortController();
    inFlight = ctrl;
    const killer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
    let ok = false;
    try {
      const res = await fetch(apiUrl("/api/health"), {
        cache: "no-store",
        signal: ctrl.signal,
      });
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { ok?: unknown } | null;
        ok = body?.ok === true;
      }
    } catch {
      ok = false;
    } finally {
      clearTimeout(killer);
    }
    if (disposed || inFlight !== ctrl) return;
    inFlight = null;
    render(ok ? "online" : "offline");
    schedule();
  }

  const onVisibility = () => {
    if (document.hidden) {
      if (timer) clearTimeout(timer);
      timer = null;
    } else if (!timer && !inFlight) {
      void check();
    }
  };

  render("checking");
  document.addEventListener("visibilitychange", onVisibility);
  void check();

  return () => {
    disposed = true;
    if (timer) clearTimeout(timer);
    inFlight?.abort();
    document.removeEventListener("visibilitychange", onVisibility);
    el.remove();
  };
}
