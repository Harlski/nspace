/** "Membership" tab of the in-game Admin menu: every state and every payment outcome, on yourself. */
import { fetchMembershipDebug, patchMembershipDebug, type MembershipDebug, type MembershipDebugPatch } from "./api.js";
import type { MembershipController } from "./controller.js";
import { REHEARSALS, type Rehearsal } from "./payments.js";

const DAY_MS = 86_400_000;
const LENGTHS = [
  [60_000, "1 minute"],
  [2 * DAY_MS, "2 days (reminder is due)"],
  [30 * DAY_MS, "30 days"],
] as const;

const options = (list: ReadonlyArray<readonly [string | number, string]>): string =>
  list.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
const field = (name: string, label: string, list: ReadonlyArray<readonly [string | number, string]>): string =>
  `<label class="admin-overlay-field"><span>${label}</span><select class="admin-overlay-input" data-f="${name}">${options(list)}</select></label>`;
const btn = (name: string, label: string): string =>
  `<button type="button" class="admin-overlay-btn admin-overlay-btn-secondary" data-b="${name}">${label}</button>`;

export function mountMembershipAdminControl(
  host: HTMLElement,
  opts: { getAuthToken: () => string | null; membership: MembershipController["debug"]; makeRoom: () => void }
): void {
  const { membership } = opts;
  host.innerHTML = `
    <p class="admin-overlay-hint" data-now></p>
    ${field("mode", "On sale (for everyone here)", [["off", "Off"], ["admin", "Admins only"], ["on", "On"]])}
    <div data-mine><div class="admin-overlay-pairs">
      ${field("level", "My level", [["none", "None"], ["supporter", "Supporter"], ["member", "Member"], ["patron", "Patron"]])}
      ${field("length", "Ends in", LENGTHS)}
      ${field("trips", "Trips used today", [0, 1, 2, 3].map((n) => [n, String(n)] as const))}
      ${field("items", "Free shop items", [0, 1, 12].map((n) => [n, String(n)] as const))}
      </div>${btn("apply", "Set these on me")}
    </div>
    ${field("pay", "Paying in the Membership window", [["real", "Real payment (needs the payment service)"], ...Object.entries(REHEARSALS)])}
    <p class="admin-overlay-hint">Rehearsals cost nothing. One that goes through adds the time to you, also when you close the window.</p>
    <div class="admin-overlay-pairs">
      ${btn("open", "Open the window")}
      ${btn("limit", "Open: no trips left")}
      ${btn("nudge", "Invite banner")}
      ${btn("ends-soon", "Reminder banner")}
      ${btn("due", "Is one due now?")}
    </div>
    <p class="admin-overlay-hint" role="status"></p>
  `;
  const select = (name: string): HTMLSelectElement => host.querySelector(`[data-f="${name}"]`)!;
  const now = host.querySelector<HTMLElement>("[data-now]")!;
  const status = host.querySelector<HTMLElement>("[role=status]")!;
  const mine = host.querySelector<HTMLElement>("[data-mine]")!;

  function show(d: MembershipDebug | null): void {
    mine.hidden = d === null;
    if (!d) {
      now.textContent = "Your own membership can only be changed on a test server. The banners and the window work here.";
      return;
    }
    const ends = d.endsAt === null ? "" : `, until ${new Date(d.endsAt).toLocaleString()}`;
    const trips = d.visitsLeft === null ? "no trip limit" : `${d.visitsLeft} trips left`;
    now.textContent = `You: ${d.level ?? "no membership"}${ends}, ${trips}, ${d.freeItems} free items.${
      d.mode === "off" ? " Not on sale: players see none of it and have no limits. The buttons below show it anyway." : ""
    }`;
    select("mode").value = d.mode;
  }

  /** Fresh numbers each time the tab is looked at; null where the server does not allow changes. */
  async function load(): Promise<void> {
    show(await fetchMembershipDebug().catch(() => null));
  }

  async function saveMode(): Promise<void> {
    const r = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { authorization: `Bearer ${opts.getAuthToken() ?? ""}`, "content-type": "application/json" },
      body: JSON.stringify({ membershipMode: select("mode").value }),
    });
    if (!r.ok) throw new Error(String(r.status));
  }

  async function run(work: () => Promise<string | void> | string | void): Promise<void> {
    status.textContent = "";
    try {
      status.textContent = (await work()) ?? "";
    } catch {
      status.textContent = "That did not work. Nothing changed.";
    }
    await load();
  }

  const actions: Record<string, () => Promise<string | void> | string | void> = {
    async apply() {
      const level = select("level").value;
      const patch: MembershipDebugPatch = {
        ...(level === "none" ? { level: null } : { level, endsInMs: Number(select("length").value) }),
        visitsUsed: Number(select("trips").value),
        freeItems: Number(select("items").value),
      };
      await patchMembershipDebug(patch);
      await membership.refresh();
      return "Set.";
    },
    open: () => (opts.makeRoom(), membership.open()),
    limit: () => (opts.makeRoom(), membership.open(true)),
    nudge: () => (opts.makeRoom(), membership.banner("nudge")),
    "ends-soon": () => (opts.makeRoom(), membership.banner("ends-soon")),
    due: () => membership.checkBanner(),
  };
  for (const b of host.querySelectorAll<HTMLButtonElement>("[data-b]")) {
    b.addEventListener("click", () => void run(actions[b.dataset.b!]!));
  }
  select("mode").addEventListener("change", () =>
    void run(async () => {
      await saveMode();
      await membership.refresh();
      return "Saved.";
    })
  );
  select("pay").addEventListener("change", () => {
    const how = select("pay").value;
    membership.rehearse(how === "real" ? null : (how as Rehearsal));
  });
  // On a test server nothing is really paid unless you choose it here.
  void fetchMembershipDebug().then(
    () => {
      select("pay").value = "paid";
      membership.rehearse("paid");
    },
    () => {}
  );
  new IntersectionObserver((seen) => {
    if (seen.some((s) => s.isIntersecting)) void load();
  }).observe(host);
}
