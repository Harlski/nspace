/** "Holiday" tab of the in-game Admin menu: the same setting as /admin/settings. */

const MODES = [
  ["auto", "Automatic (by date)"],
  ["off", "Off"],
  ["christmas", "Christmas now"],
  ["new-year", "New Year now"],
] as const;

export function mountHolidayAdminControl(
  host: HTMLElement,
  getAuthToken: () => string | null
): void {
  host.innerHTML = `
    <p class="admin-overlay-hint">Decorations in the Hub and the Commons, for everyone. They are only drawn: nothing is placed or saved in the rooms.</p>
    <label class="admin-overlay-field"><span>Holiday decorations</span>
      <select class="admin-overlay-input" disabled>
        ${MODES.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
      </select>
    </label>
    <p class="admin-overlay-hint">Automatic shows Christmas Dec 1 - 27 and New Year Dec 28 - Jan 3, with fireworks on Dec 31 and Jan 1 (UTC).</p>
    <p class="admin-overlay-hint" role="status"></p>
  `;
  const select = host.querySelector("select")!;
  const status = host.querySelector<HTMLElement>("[role=status]")!;
  let saved = "auto";

  async function request(body?: { holidayMode: string }): Promise<void> {
    select.disabled = true;
    try {
      const r = await fetch("/api/admin/settings", {
        method: body ? "PUT" : "GET",
        headers: {
          authorization: `Bearer ${getAuthToken() ?? ""}`,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
      });
      if (!r.ok) throw new Error(String(r.status));
      saved = String(((await r.json()) as { holidayMode?: string }).holidayMode ?? "auto");
      status.textContent = body ? "Saved. Players there see it right away." : "";
    } catch {
      status.textContent = body ? "Could not save. Nothing changed." : "Could not load the setting.";
    }
    select.value = saved;
    select.disabled = false;
  }

  select.addEventListener("change", () => void request({ holidayMode: select.value }));
  void request();
}
