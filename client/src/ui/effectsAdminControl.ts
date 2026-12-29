/** "Effects" tab of the in-game Admin menu: time of day for everyone, a mining burst for a look. */

const MODES = [
  ["auto", "Automatic (48 minute day)"],
  ["fast", "Fast (1 minute day, for testing)"],
  ["day", "Day"],
  ["sunset", "Sunset"],
  ["night", "Night"],
  ["sunrise", "Sunrise"],
  ["off", "Off (plain sky)"],
] as const;

export function mountEffectsAdminControl(
  host: HTMLElement,
  opts: { getAuthToken: () => string | null; onPreviewMine: () => void }
): void {
  host.innerHTML = `
    <label class="admin-overlay-field"><span>Day and night</span>
      <select class="admin-overlay-input" disabled>
        ${MODES.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
      </select>
    </label>
    <p class="admin-overlay-hint">In the Hub and the Commons, for everyone. Only drawn: the rooms do not change.</p>
    <p class="admin-overlay-hint" role="status"></p>
    <p class="admin-overlay-hint">The burst of a mined block, on yourself. Only you see it and nothing is paid.</p>
    <button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" data-mine>Show it</button>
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
  host.querySelector("[data-mine]")!.addEventListener("click", () => opts.onPreviewMine());
  void request();
}
