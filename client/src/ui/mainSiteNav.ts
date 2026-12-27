import { t } from "@nspace/i18n";

export type MainSiteNavPage =
  | "analytics"
  | "analyticsV2"
  | "replay"
  | "admin"
  | "stats"
  | "system"
  | "settings"
  | "header"
  | "feedback"
  | "sound"
  | "games"
  | "campaign"
  | "cosmetics"
  | "pricing"
  | "land"
  | "rooms"
  | "chat"
  | "moderation"
  | "advertise"
  | "forum"
  | "docs";

export type MainSiteNavAuthStatus = {
  signedIn: boolean;
  analyticsAuthorized: boolean;
  analyticsManager: boolean;
  systemAdmin: boolean;
};

type MainSiteNavAuthKey = "advertise" | "analytics" | "admin" | "systemAdmin";

type MainSiteNavItem = {
  page: MainSiteNavPage;
  href: string;
  /** Hard-coded English when no catalog key exists yet. */
  label: string;
  /** Message Catalog key; preferred over `label` when set. */
  labelKey?: string;
  authKey?: MainSiteNavAuthKey;
};

type MainSiteNavGroup = {
  id: string;
  /** Admin chrome stays English-only. */
  label: string;
  items: MainSiteNavItem[];
};

/** Links in the header dropdown, for everyone. */
const SITE_NAV_ITEMS: MainSiteNavItem[] = [
  { page: "forum", href: "/forum", label: "Forum", labelKey: "forum.title" },
  { page: "stats", href: "/stats", label: "My Stats", labelKey: "nav.stats" },
  { page: "docs", href: "/docs", label: "Make a game", labelKey: "nav.docs" },
  { page: "advertise", href: "/advertise", label: "Advertise", labelKey: "nav.advertise", authKey: "advertise" },
];

/** Admin bar under the header, one dropdown per group. Keep server and client copies in sync (tested). */
export const ADMIN_NAV_GROUPS: MainSiteNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { page: "admin", href: "/admin", label: "Admin", authKey: "admin" },
      { page: "analytics", href: "/analytics", label: "Analytics", labelKey: "nav.analytics", authKey: "analytics" },
      { page: "analyticsV2", href: "/analytics/v2", label: "Analytics 2.0", authKey: "analytics" },
      { page: "replay", href: "/admin/replay", label: "Session replay", authKey: "systemAdmin" },
    ],
  },
  {
    id: "community",
    label: "Community",
    items: [
      { page: "moderation", href: "/admin/moderation", label: "Moderation", authKey: "systemAdmin" },
      { page: "chat", href: "/admin/chat", label: "Chat", authKey: "systemAdmin" },
      { page: "feedback", href: "/admin/feedback", label: "Feedback", authKey: "systemAdmin" },
      { page: "sound", href: "/admin/sound", label: "Sound", authKey: "systemAdmin" },
      { page: "games", href: "/admin/games", label: "Games", authKey: "systemAdmin" },
    ],
  },
  {
    id: "world",
    label: "World",
    items: [
      { page: "rooms", href: "/admin/rooms", label: "Rooms", authKey: "systemAdmin" },
      { page: "land", href: "/admin/land", label: "Land", authKey: "systemAdmin" },
    ],
  },
  {
    id: "economy",
    label: "Economy",
    items: [
      { page: "pricing", href: "/admin/pricing", label: "Pricing", authKey: "systemAdmin" },
      { page: "cosmetics", href: "/admin/cosmetics", label: "Cosmetics", authKey: "systemAdmin" },
      { page: "campaign", href: "/admin/campaign", label: "Campaigns", authKey: "systemAdmin" },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      { page: "system", href: "/admin/system", label: "System status", authKey: "systemAdmin" },
      { page: "settings", href: "/admin/settings", label: "Settings", authKey: "systemAdmin" },
      { page: "header", href: "/admin/header", label: "Header banner", authKey: "systemAdmin" },
    ],
  },
];

function navItemLabel(item: MainSiteNavItem): string {
  return item.labelKey ? t(item.labelKey) : item.label;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Header dropdown label: the current site page, or "Navigate" on admin pages (the admin bar marks those). */
export function mainSiteNavLabelForPage(page: MainSiteNavPage): string {
  const item = SITE_NAV_ITEMS.find((i) => i.page === page);
  return item ? navItemLabel(item) : t("nav.navigate");
}

export function isMainSiteNavItemVisible(
  authKey: string | undefined,
  status: MainSiteNavAuthStatus
): boolean {
  if (!authKey) return true;
  if (authKey === "advertise") return status.signedIn;
  if (authKey === "analytics") return status.analyticsAuthorized;
  if (authKey === "admin") return status.analyticsManager;
  if (authKey === "systemAdmin") return status.systemAdmin;
  return false;
}

function navItemHtml(item: MainSiteNavItem, currentPage: MainSiteNavPage): string {
  const current = item.page === currentPage ? ` aria-current="page"` : "";
  const authAttrs = item.authKey ? ` data-auth-nav="${item.authKey}" hidden` : "";
  return `<a class="main-site-nav-dropdown__link" href="${esc(item.href)}"${current}${authAttrs}>${esc(navItemLabel(item))}</a>`;
}

export function mainSiteNavDropdownHtml(currentPage: MainSiteNavPage): string {
  const links = SITE_NAV_ITEMS.map((item) => navItemHtml(item, currentPage)).join("");
  return `<div class="main-site-nav-dropdown" data-nav-menu>
    <button
      type="button"
      class="main-site-nav-dropdown__trigger"
      data-nav-trigger
      aria-expanded="false"
      aria-controls="mainSiteNavPanel"
    >
      <span id="mainSiteNavCurrentLabel">${esc(mainSiteNavLabelForPage(currentPage))}</span>
      <span class="main-site-nav-dropdown__chevron" aria-hidden="true">▾</span>
    </button>
    <div class="main-site-nav-dropdown__panel" id="mainSiteNavPanel" hidden>${links}</div>
  </div>`;
}

/** Contents of the admin bar. Groups (and the bar) stay hidden until the wallet's access is known. */
export function adminNavBarInnerHtml(currentPage: MainSiteNavPage): string {
  return ADMIN_NAV_GROUPS.map((group) => {
    const active = group.items.some((item) => item.page === currentPage);
    const links = group.items.map((item) => navItemHtml(item, currentPage)).join("");
    const extra =
      currentPage === "admin" && group.id === "overview"
        ? `<a class="main-site-nav-dropdown__link" href="#admin-quick-payout" data-auth-nav="admin" hidden>Quick payout</a>`
        : "";
    const panelId = `adminNavPanel-${group.id}`;
    return `<div class="ms-admin-bar__group" data-nav-menu data-nav-group="${group.id}" hidden>
      <button type="button" class="ms-admin-bar__trigger${active ? " ms-admin-bar__trigger--current" : ""}" data-nav-trigger aria-expanded="false" aria-controls="${panelId}">
        ${group.label}
        <span class="main-site-nav-dropdown__chevron" aria-hidden="true">▾</span>
      </button>
      <div class="main-site-nav-dropdown__panel" id="${panelId}" hidden>${links}${extra}</div>
    </div>`;
  }).join("");
}

/** Same key as the server-rendered pages, so access carries over between them. */
const NAV_ACCESS_KEY = "nspace_nav_access";

export function applyMainSiteNavAuth(status: MainSiteNavAuthStatus): void {
  document.querySelectorAll<HTMLElement>("[data-auth-nav]").forEach((link) => {
    link.hidden = !isMainSiteNavItemVisible(link.dataset.authNav, status);
  });
  document.querySelectorAll<HTMLElement>("[data-nav-group]").forEach((group) => {
    group.hidden = !group.querySelector("[data-auth-nav]:not([hidden])");
  });
  document.querySelectorAll<HTMLElement>(".ms-admin-bar").forEach((bar) => {
    bar.hidden = !bar.querySelector("[data-nav-group]:not([hidden])");
  });
  try {
    sessionStorage.setItem(NAV_ACCESS_KEY, JSON.stringify(status));
  } catch {
    /* storage unavailable */
  }
}

/** Last known access, so the bar does not pop in on every page load. Display only: the server checks access. */
function applyCachedNavAuth(): void {
  try {
    const cached = JSON.parse(sessionStorage.getItem(NAV_ACCESS_KEY) || "null") as MainSiteNavAuthStatus | null;
    if (cached) applyMainSiteNavAuth(cached);
  } catch {
    /* storage unavailable */
  }
}

function setOpen(trigger: HTMLElement, open: boolean): void {
  trigger.setAttribute("aria-expanded", open ? "true" : "false");
  const panel = document.getElementById(trigger.getAttribute("aria-controls") || "");
  if (panel) panel.hidden = !open;
}

function closeOutside(target: Element | null): void {
  document.querySelectorAll<HTMLElement>("[data-nav-trigger][aria-expanded='true']").forEach((trigger) => {
    if (!target || !trigger.closest("[data-nav-menu]")?.contains(target)) setOpen(trigger, false);
  });
}

let navMenusBound = false;

/** Open/close for the header dropdown and the admin bar. Delegated, so it survives a remount. */
function bindNavMenus(): void {
  if (navMenusBound) return;
  navMenusBound = true;
  // Capture phase: other menus stop click propagation.
  document.addEventListener(
    "click",
    (e) => {
      const trigger = (e.target as Element).closest<HTMLElement>("[data-nav-trigger]");
      closeOutside(trigger);
      if (trigger) setOpen(trigger, trigger.getAttribute("aria-expanded") !== "true");
    },
    true
  );
  document.addEventListener("focusin", (e) => closeOutside(e.target as Element));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = document.querySelector<HTMLElement>("[data-nav-trigger][aria-expanded='true']");
    if (!open) return;
    closeOutside(null);
    open.focus();
  });
}

/** Mount the header dropdown into `.main-site-nav` and the admin bar under the title row (Vite static pages). */
export function mountMainSiteNav(currentPage: MainSiteNavPage): void {
  const nav = document.querySelector<HTMLElement>(".main-site-nav");
  if (!nav) return;
  nav.innerHTML = mainSiteNavDropdownHtml(currentPage);

  let bar = document.querySelector<HTMLElement>(".ms-admin-bar");
  if (!bar) {
    bar = document.createElement("nav");
    bar.className = "ms-admin-bar";
    bar.setAttribute("aria-label", "Admin");
    bar.hidden = true;
    nav.closest(".ms-site-header")?.append(bar);
  }
  bar.innerHTML = adminNavBarInnerHtml(currentPage);

  applyCachedNavAuth();
  bindNavMenus();
}
