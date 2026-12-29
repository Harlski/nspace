import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { quietRefresh } from "../ui/quietRefresh.js";
import {
  fetchMyAchievements,
  lastKnownAchievements,
  type AchievementMeResponse,
  type AchievementProgress,
  type AchievementUnlockMessage,
} from "./api.js";
import { hydratePresetSwatches, presetSwatchMarkup } from "../cosmetics/presetSwatch.js";
import { gameWindow } from "../ui/window.js";
import "./achievements.css";
import {
  localizedAchievementDescription,
  localizedAchievementTitle,
} from "./localized.js";
import {
  SUMMARY_VIEW_ID,
  achievementsForCategory,
  overallProgress,
  playerLevelProgress,
  progressPercent,
  recentCompletedAchievements,
  type AchievementViewId,
  viewTitle,
  isAchievementVisibleInView,
  withUnlock,
  navRows,
  type AchievementNavRow,
  temporarilyUnavailableLabel,
} from "./panelData.js";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function formatCompletedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "numeric",
      day: "numeric",
      year: "2-digit",
    });
  } catch {
    return "";
  }
}

function renderIconHtml(a: AchievementProgress): string {
  const parts: string[] = ['<div class="achievement-panel__icon">'];
  if (a.rewardPresetId) {
    parts.push(
      presetSwatchMarkup(a.rewardPresetId, "trail", "achievement-panel__reward-swatch")
    );
  }
  if (a.completed) {
    parts.push(
      '<span class="achievement-panel__glyph achievement-panel__glyph--done" aria-hidden="true">✓</span>'
    );
  } else {
    parts.push(
      '<span class="achievement-panel__glyph achievement-panel__glyph--pending" aria-hidden="true"></span>'
    );
  }
  parts.push("</div>");
  return parts.join("");
}

function renderAchievementRow(
  a: AchievementProgress,
  opts?: { showDate?: boolean; clickable?: boolean }
): string {
  const pct =
    a.threshold > 0
      ? Math.min(100, Math.round((a.progress / a.threshold) * 100))
      : a.completed
        ? 100
        : 0;
  const reward =
    a.rewardDisplayName != null
      ? `<span class="achievement-panel__reward">Unlocks: ${esc(a.rewardDisplayName)}</span>`
      : "";
  const status = a.completed
    ? `<span class="achievement-panel__status achievement-panel__status--done">Complete</span>`
    : a.availability === "temporarily_unavailable"
      ? `<span class="achievement-panel__status achievement-panel__status--unavailable">${temporarilyUnavailableLabel()}</span>`
      : `<span class="achievement-panel__status">${a.progress} / ${a.threshold}</span>`;
  const date =
    opts?.showDate && a.completedAt
      ? `<span class="achievement-panel__date">${esc(formatCompletedDate(a.completedAt))}</span>`
      : "";
  const tag = opts?.clickable ? "button" : "div";
  const typeAttr = opts?.clickable ? ' type="button"' : "";
  const dataAttr = ` data-key="${esc(a.achievementId)}" data-achievement-id="${esc(a.achievementId)}"${
    opts?.clickable ? ` data-achievement-category="${esc(a.category)}"` : ""
  }`;
  const rowClass = `achievement-panel__row${a.completed ? " achievement-panel__row--done" : ""}${
    !a.completed && a.availability === "temporarily_unavailable"
      ? " achievement-panel__row--unavailable"
      : ""
  }${opts?.clickable ? " achievement-panel__row--clickable" : ""}`;
  const inner = `<${tag} class="${rowClass}"${typeAttr}${dataAttr}>
    ${renderIconHtml(a)}
    <div class="achievement-panel__row-body">
      <div class="achievement-panel__row-head">
        <span class="achievement-panel__title">${esc(localizedAchievementTitle(a.achievementId, a.title))}</span>
        ${date}
      </div>
      <p class="achievement-panel__desc">${esc(localizedAchievementDescription(a.achievementId, a.description))}</p>
      ${reward}
      <div class="achievement-panel__row-foot">
        <div class="achievement-panel__progress" aria-hidden="true"><div class="achievement-panel__progress-fill" style="width:${pct}%"></div></div>
        ${status}
      </div>
    </div>
    <span class="achievement-panel__points">${a.points} AP</span>
  </${tag}>`;
  return opts?.clickable ? `<li class="achievement-panel__list-item">${inner}</li>` : `<li class="achievement-panel__list-item">${inner}</li>`;
}

function renderProgressBar(earned: number, total: number): string {
  const pct = progressPercent(earned, total);
  return `<div class="achievement-panel__progress" role="presentation"><div class="achievement-panel__progress-fill" style="width:${pct}%"></div></div>`;
}

export type AchievementPanel = {
  root: HTMLElement;
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** Merge a server unlock into the open panel and highlight the matching row. */
  applyUnlock: (unlock: AchievementUnlockMessage) => void;
};

/** Level, what was earned last and the categories; a category opens as a step of its own. */
export function createAchievementPanel(
  parent: HTMLElement,
  opts?: {
    /** The list is shown as it was last time, and a newer one could not be had. */
    onRefreshFailed?: () => void;
  }
): AchievementPanel {
  const { root, head, body: contentEl, pages } = gameWindow({
    parent,
    id: "achievements",
    className: "achievement-panel",
    onClose: () => close(),
    onBack,
  });

  let openState = false;
  let loadGen = 0;
  let refreshGen = 0;
  let achievements: AchievementProgress[] = [];
  let totalPoints = 0;
  let viewId: AchievementViewId = SUMMARY_VIEW_ID;
  /** Unlocks waiting for a glow until their row appears in the active view. */
  const pendingUnlockHighlights = new Set<string>();

  function isAchievementVisibleInCurrentView(achievementId: string): boolean {
    return isAchievementVisibleInView(achievements, viewId, achievementId);
  }

  function highlightUnlockedRow(achievementId: string): boolean {
    const row = contentEl.querySelector<HTMLElement>(
      `[data-achievement-id="${CSS.escape(achievementId)}"]`
    );
    if (!row) return false;
    requestAnimationFrame(() => {
      row.classList.remove("achievement-panel__row--just-unlocked");
      // Force reflow so repeated unlocks retrigger the animation.
      void row.offsetWidth;
      row.classList.add("achievement-panel__row--just-unlocked");
      pages.show(row);
      row.addEventListener(
        "animationend",
        () => {
          row.classList.remove("achievement-panel__row--just-unlocked");
        },
        { once: true }
      );
    });
    return true;
  }

  function flushPendingUnlockHighlights(): void {
    for (const id of [...pendingUnlockHighlights]) {
      if (!isAchievementVisibleInCurrentView(id)) continue;
      if (highlightUnlockedRow(id)) {
        pendingUnlockHighlights.delete(id);
      }
    }
  }

  function selectView(next: AchievementViewId): void {
    viewId = next;
    render();
    pages.first();
  }

  function onBack(): boolean {
    if (viewId === SUMMARY_VIEW_ID) return false;
    const from = viewId;
    selectView(SUMMARY_VIEW_ID);
    contentEl.querySelector<HTMLElement>(`[data-achievement-view="${CSS.escape(from)}"]`)?.focus();
    return true;
  }


  function renderSummary(): string {
    const recent = recentCompletedAchievements(achievements);
    const overall = overallProgress(achievements);
    const levelProg = playerLevelProgress(totalPoints);
    const recentHtml =
      recent.length > 0
        ? `<ul class="achievement-panel__list achievement-panel__list--recent">${recent
            .map((a) =>
              renderAchievementRow(a, { showDate: true, clickable: true })
            )
            .join("")}</ul>`
        : `<p class="achievement-panel__empty">Complete achievements to see them here.</p>`;
    // The first one is this summary itself.
    const categories = navRows(achievements).slice(1).map(renderNavRow).join("");
    return `<section class="achievement-panel__section">
        <div class="achievement-panel__overview-total-head">
          <strong>Level ${levelProg.level}</strong>
          <span>${levelProg.pointsIntoLevel} / ${levelProg.pointsPerLevel} points to Level ${levelProg.level + 1}</span>
        </div>
        ${renderProgressBar(levelProg.pointsIntoLevel, levelProg.pointsPerLevel)}
        <p class="achievement-panel__overall">${overall.earned} of ${overall.total} achievements earned</p>
      </section>
      <ul class="achievement-panel__cats" aria-label="Categories">${categories}</ul>
      <section class="achievement-panel__section">
        <h3 class="achievement-panel__section-title">Recent achievements</h3>
        ${recentHtml}
      </section>`;
  }

  function renderCategory(category: string): string {
    const rows = achievementsForCategory(achievements, category);
    return `<ul class="achievement-panel__list">${rows.map((a) => renderAchievementRow(a)).join("")}</ul>`;
  }

  function renderNavRow(row: AchievementNavRow): string {
    if (row.kind === "group-header") {
      return `<li class="achievement-panel__cat-group" data-key="${esc(row.label)}" data-page-heading>${esc(row.label)}</li>`;
    }
    return `<li data-key="${esc(row.id)}"><button type="button" class="achievement-panel__cat" data-achievement-view="${esc(row.id)}">
      <span class="achievement-panel__cat-label">${esc(row.label)}</span>
      <span class="achievement-panel__cat-count">${row.earned} / ${row.total}</span>
      ${renderProgressBar(row.earned, row.total)}
    </button></li>`;
  }

  /** `quietly`: newer numbers for the view that is already there. */
  function render(quietly = false): void {
    head.title.textContent = viewId === SUMMARY_VIEW_ID ? "Achievements" : viewTitle(viewId);
    head.back.hidden = viewId === SUMMARY_VIEW_ID;
    const next = document.createElement("div");
    next.innerHTML = viewId === SUMMARY_VIEW_ID ? renderSummary() : renderCategory(viewId);
    hydratePresetSwatches(next);
    if (quietly) quietRefresh(contentEl, [...next.childNodes]);
    else contentEl.replaceChildren(...next.childNodes);
    flushPendingUnlockHighlights();
  }

  contentEl.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const to = e.target.closest<HTMLElement>("[data-achievement-view], [data-achievement-category]")?.dataset;
    const next = to?.achievementView ?? to?.achievementCategory;
    if (next) selectView(next);
  });

  function show(known: Pick<AchievementMeResponse, "totalPoints" | "achievements">, quietly = false): void {
    achievements = known.achievements;
    totalPoints = known.totalPoints;
    render(quietly);
  }

  async function refreshAchievementsWhileOpen(): Promise<void> {
    if (!openState) return;
    const gen = ++refreshGen;
    const payload = await fetchMyAchievements({ force: true });
    if (!openState || gen !== refreshGen) return;
    if (payload) show(payload, true);
  }

  function applyUnlock(unlock: AchievementUnlockMessage): void {
    pendingUnlockHighlights.add(unlock.achievementId);
    if (!openState) return;
    show(withUnlock({ achievements }, unlock), true);
    void refreshAchievementsWhileOpen();
  }

  function close(): void {
    if (!openState) return;
    openState = false;
    windowClosed("achievements");
    root.hidden = true;
  }

  async function open(): Promise<void> {
    if (!openState) windowOpened("achievements", close);
    openState = true;
    viewId = SUMMARY_VIEW_ID;
    root.hidden = false;
    head.close.focus({ preventScroll: true });
    const known = lastKnownAchievements();
    if (known) {
      show(known);
    } else {
      head.title.textContent = "Achievements";
      head.back.hidden = true;
      contentEl.innerHTML =
        '<p class="achievement-panel__loading">Loading achievements…</p>';
    }
    pages.first();
    const gen = ++loadGen;
    const payload = await fetchMyAchievements();
    if (!openState || gen !== loadGen) return;
    if (payload) {
      if (payload !== known) show(payload, known !== null);
    } else if (known) {
      opts?.onRefreshFailed?.();
    } else {
      contentEl.innerHTML =
        '<p class="achievement-panel__error">Could not load achievements.</p>';
    }
  }

  return {
    root,
    close,
    isOpen: () => openState,
    applyUnlock,
    notifyShopAccessChanged: () => {
      void refreshAchievementsWhileOpen();
    },
    open: () => {
      void open();
    },
  };
}
