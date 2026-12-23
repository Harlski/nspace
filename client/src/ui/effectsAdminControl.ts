import { MINE_TIERS, type MineTier } from "../miningFx/tiers.js";

/** "Effects" tab of the in-game Admin menu: time of day for everyone, mining bursts for a look. */

const MODES = [
  ["auto", "Automatic (48 minute day)"],
  ["fast", "Fast (1 minute day, for testing)"],
  ["day", "Day"],
  ["sunset", "Sunset"],
  ["night", "Night"],
  ["sunrise", "Sunrise"],
  ["off", "Off (plain sky)"],
] as const;

const TIER_LABELS: Record<MineTier, string> = {
  small: "Small (0.21)",
  good: "Good (0.94)",
  great: "Great (1.63)",
  jackpot: "Jackpot (1.97)",
};

export function mountEffectsAdminControl(
  host: HTMLElement,
  opts: { getAuthToken: () => string | null; onPreviewMine: (tier: MineTier) => void }
): void {
  host.innerHTML = `
    <label class="admin-overlay-field"><span>Day and night</span>
      <select class="admin-overlay-input" disabled>
        ${MODES.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
      </select>
    </label>
    <p class="admin-overlay-hint">In the Hub and the Commons, for everyone. Only drawn: the rooms do not change.</p>
    <p class="admin-overlay-hint" role="status"></p>
    <p class="admin-overlay-hint">Mining effects, on yourself. Only you see them and nothing is paid.</p>
    <div data-tiers>
      ${MINE_TIERS.map((tier) => `<button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" data-tier="${tier}">${TIER_LABELS[tier]}</button>`).join("")}
    </div>
  `;
  const select = host.querySelector("select")!;
  const status = host.querySelector<HTMLElement>("[role=status]")!;
  let saved = "off";

  async function request(body?: { dayNightMode: string }): Promise<void> {
    select.disabled = true;
    try {
      const r = await fetch("/api/admin/settings", {
        method: body ? "PUT" : "GET",
        headers: {
          authorization: `Bearer ${opts.getAuthToken() ?? ""}`,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
      });
      if (!r.ok) throw new Error(String(r.status));
      saved = String(((await r.json()) as { dayNightMode?: string }).dayNightMode ?? "off");
      status.textContent = body ? "Saved. Players there see it right away." : "";
    } catch {
      status.textContent = body ? "Could not save. Nothing changed." : "Could not load the setting.";
    }
    select.value = saved;
    select.disabled = false;
  }

  select.addEventListener("change", () => void request({ dayNightMode: select.value }));
  for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-tier]")) {
    btn.addEventListener("click", () => opts.onPreviewMine(btn.dataset.tier as MineTier));
  }
  void request();
}
