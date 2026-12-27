export type MainSiteHeaderPage =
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
  page: MainSiteHeaderPage;
  href: string;
  label: string;
  authKey?: MainSiteNavAuthKey;
};

type MainSiteNavGroup = {
  id: string;
  label: string;
  items: MainSiteNavItem[];
};

/** Links in the header dropdown, for everyone. */
const SITE_NAV_ITEMS: MainSiteNavItem[] = [
  { page: "forum", href: "/forum", label: "Forum" },
  { page: "stats", href: "/stats", label: "My Stats" },
  { page: "docs", href: "/docs", label: "Make a game" },
  { page: "advertise", href: "/advertise", label: "Advertise", authKey: "advertise" },
];

/** Admin bar under the header, one dropdown per group. Keep server and client copies in sync (tested). */
export const ADMIN_NAV_GROUPS: MainSiteNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { page: "admin", href: "/admin", label: "Admin", authKey: "admin" },
      { page: "analytics", href: "/analytics", label: "Analytics", authKey: "analytics" },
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

/** Header dropdown label: the current site page, or "Navigate" on admin pages (the admin bar marks those). */
export function mainSiteNavLabelForPage(page: MainSiteHeaderPage): string {
  return SITE_NAV_ITEMS.find((item) => item.page === page)?.label ?? "Navigate";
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

function navItemHtml(item: MainSiteNavItem, currentPage: MainSiteHeaderPage): string {
  const current = item.page === currentPage ? ` aria-current="page"` : "";
  const authAttrs = item.authKey ? ` data-auth-nav="${item.authKey}" hidden` : "";
  return `<a class="main-site-nav-dropdown__link" href="${item.href}"${current}${authAttrs}>${item.label}</a>`;
}

export function mainSiteNavDropdownHtml(currentPage: MainSiteHeaderPage = "analytics"): string {
  const links = SITE_NAV_ITEMS.map((item) => navItemHtml(item, currentPage)).join("");
  return `<div class="main-site-nav-dropdown" data-nav-menu>
    <button
      type="button"
      class="main-site-nav-dropdown__trigger"
      data-nav-trigger
      aria-expanded="false"
      aria-controls="mainSiteNavPanel"
    >
      <span id="mainSiteNavCurrentLabel">${mainSiteNavLabelForPage(currentPage)}</span>
      <span class="main-site-nav-dropdown__chevron" aria-hidden="true">▾</span>
    </button>
    <div class="main-site-nav-dropdown__panel" id="mainSiteNavPanel" hidden>${links}</div>
  </div>`;
}

/** Contents of the admin bar. Groups (and the bar) stay hidden until the wallet's access is known. */
export function adminNavBarInnerHtml(currentPage: MainSiteHeaderPage): string {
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

export function adminNavBarHtml(currentPage: MainSiteHeaderPage): string {
  return `<nav class="ms-admin-bar" aria-label="Admin" hidden>${adminNavBarInnerHtml(currentPage)}</nav>`;
}

export function mainSiteNavDropdownCss(): string {
  return `
    .main-site-nav-dropdown {
      position: relative;
      min-width: 0;
      flex: 0 1 auto;
    }
    .main-site-nav-dropdown__trigger {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: 2rem;
      padding: 0 0.72rem 0 0.82rem;
      border: 1px solid rgba(42, 57, 79, 0.82);
      border-radius: 999px;
      background: rgba(15, 22, 34, 0.58);
      color: var(--ms-muted-bright, #9fb0c7);
      font: inherit;
      font-size: 0.78rem;
      font-weight: 650;
      line-height: 1;
      cursor: pointer;
      white-space: nowrap;
      max-width: min(12rem, 42vw);
    }
    .main-site-nav-dropdown__trigger:hover {
      color: #e6edf3;
      border-color: var(--ms-accent-hover-border, #4d83d0);
      background: rgba(22, 29, 42, 0.82);
    }
    .main-site-nav-dropdown__trigger:focus-visible {
      outline: 2px solid var(--ms-link, #79b8ff);
      outline-offset: 2px;
    }
    .main-site-nav-dropdown__trigger[aria-expanded="true"] {
      color: #eef6ff;
      background: var(--ms-accent-tint, rgba(90, 160, 255, 0.12));
      box-shadow: inset 0 0 0 1px rgba(77, 131, 208, 0.38);
    }
    #mainSiteNavCurrentLabel {
      overflow: hidden;
      text-overflow: ellipsis;
      /* Room for descenders (g, p, y) inside the clipped box. */
      line-height: 1.3;
    }
    .main-site-nav-dropdown__chevron {
      font-size: 0.72rem;
      opacity: 0.85;
      flex-shrink: 0;
    }
    .main-site-nav-dropdown__panel {
      position: absolute;
      left: 0;
      top: calc(100% + 6px);
      z-index: 24;
      box-sizing: border-box;
      min-width: 13.5rem;
      max-width: min(18rem, 92vw);
      max-height: min(70vh, 24rem);
      overflow: auto;
      padding: 0.35rem;
      border: 1px solid #2d3c52;
      border-radius: 12px;
      background: #121926;
      box-shadow: 0 16px 32px rgba(0, 0, 0, 0.32);
    }
    .main-site-nav-dropdown__panel[hidden] {
      display: none !important;
    }
    .main-site-nav-dropdown__link {
      display: block;
      padding: 0.42rem 0.45rem;
      border-radius: 6px;
      color: #d6e0ef;
      font-size: 0.8rem;
      font-weight: 600;
      line-height: 1.2;
      text-decoration: none;
    }
    .main-site-nav-dropdown__link:hover {
      background: #1f2a3a;
      color: #f1f5f9;
    }
    .main-site-nav-dropdown__link:focus-visible {
      outline: 2px solid var(--ms-link, #79b8ff);
      outline-offset: 1px;
    }
    .main-site-nav-dropdown__link[aria-current="page"] {
      background: rgba(90, 160, 255, 0.12);
      color: #eef6ff;
      box-shadow: inset 0 0 0 1px rgba(77, 131, 208, 0.32);
    }
    .ms-admin-bar {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem;
      margin-top: 0.6rem;
      padding-top: 0.55rem;
      border-top: 1px solid rgba(45, 60, 82, 0.75);
    }
    .ms-admin-bar[hidden],
    .ms-admin-bar__group[hidden] {
      display: none;
    }
    .ms-admin-bar__group {
      position: relative;
    }
    .ms-admin-bar__trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      width: 100%;
      min-height: 2rem;
      padding: 0 0.7rem;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--ms-muted-bright, #9fb0c7);
      font: inherit;
      font-size: 0.8rem;
      font-weight: 650;
      line-height: 1.3;
      white-space: nowrap;
      cursor: pointer;
    }
    .ms-admin-bar__trigger:hover,
    .ms-admin-bar__trigger[aria-expanded="true"] {
      background: #1f2a3a;
      color: #f1f5f9;
    }
    .ms-admin-bar__trigger--current {
      background: rgba(90, 160, 255, 0.12);
      color: #eef6ff;
    }
    .ms-admin-bar__trigger:focus-visible {
      outline: 2px solid var(--ms-link, #79b8ff);
      outline-offset: 1px;
    }
    .ms-admin-bar .main-site-nav-dropdown__panel {
      min-width: 11rem;
    }
    [data-auth-nav][hidden] {
      display: none !important;
    }
    @media (max-width: 720px) {
      .ms-admin-bar__group {
        position: static;
        flex: 1 1 auto;
      }
      .main-site-nav-dropdown {
        order: 3;
        flex: 1 0 100%;
        width: 100%;
      }
      .main-site-nav-dropdown__trigger {
        width: 100%;
        max-width: none;
        justify-content: space-between;
      }
      .main-site-nav-dropdown__panel {
        left: 0;
        right: 0;
        width: 100%;
        max-width: none;
      }
    }
  `;
}

/** Inline script: permission-aware nav + dropdown open/close (header dropdown and admin bar). */
export function mainSiteNavRuntimeScript(): string {
  return `
    (function () {
      var ACCESS_KEY = "nspace_nav_access";
      function navItemVisible(nav, status) {
        return (
          !nav ||
          (nav === "advertise" && status.signedIn) ||
          (nav === "analytics" && status.analyticsAuthorized) ||
          (nav === "admin" && status.analyticsManager) ||
          (nav === "systemAdmin" && status.systemAdmin)
        );
      }
      function applyNav(status) {
        document.querySelectorAll("[data-auth-nav]").forEach(function (link) {
          link.hidden = !navItemVisible(link.getAttribute("data-auth-nav"), status);
        });
        document.querySelectorAll("[data-nav-group]").forEach(function (group) {
          group.hidden = !group.querySelector("[data-auth-nav]:not([hidden])");
        });
        document.querySelectorAll(".ms-admin-bar").forEach(function (bar) {
          bar.hidden = !bar.querySelector("[data-nav-group]:not([hidden])");
        });
        try {
          sessionStorage.setItem(ACCESS_KEY, JSON.stringify(status));
        } catch (_) {}
      }
      /* Last known access, so the bar does not pop in on every page load. Display only: the server checks access. */
      function applyCachedNav() {
        try {
          var cached = JSON.parse(sessionStorage.getItem(ACCESS_KEY) || "null");
          if (cached) applyNav(cached);
        } catch (_) {}
      }
      function setOpen(trigger, open) {
        trigger.setAttribute("aria-expanded", open ? "true" : "false");
        var panel = document.getElementById(trigger.getAttribute("aria-controls"));
        if (panel) panel.hidden = !open;
      }
      function closeOutside(target) {
        document.querySelectorAll("[data-nav-trigger][aria-expanded='true']").forEach(function (trigger) {
          var menu = trigger.closest("[data-nav-menu]");
          if (!target || !menu.contains(target)) setOpen(trigger, false);
        });
      }
      /* Capture phase: other menus stop click propagation. */
      document.addEventListener("click", function (e) {
        var trigger = e.target.closest && e.target.closest("[data-nav-trigger]");
        closeOutside(trigger);
        if (trigger) setOpen(trigger, trigger.getAttribute("aria-expanded") !== "true");
      }, true);
      document.addEventListener("focusin", function (e) {
        closeOutside(e.target);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        var open = document.querySelector("[data-nav-trigger][aria-expanded='true']");
        if (!open) return;
        closeOutside(null);
        open.focus();
      });
      window.__nsApplyMainSiteNav = applyNav;
      applyCachedNav();
    })();
  `;
}
