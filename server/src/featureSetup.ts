/**
 * What still has to be set on this server before a feature works, for `/admin/system`.
 * Says which variable or switch is missing, never what a secret contains.
 */
import type { ServiceRow } from "./serviceHealth.js";

export type SetupState = "on" | "test" | "off";

export type SetupRow = {
  id: string;
  name: string;
  state: SetupState;
  /** Short words for the state, such as "Admins only". */
  label: string;
  /** Where to switch it, if there is a switch. */
  href?: string;
  /** What is missing. Empty when it is ready. */
  todo: string[];
};

export type SetupFacts = {
  services: readonly Pick<ServiceRow, "id" | "state" | "otherVersion">[];
  /** From the payment service: which address each kind of payment goes to. Null when it gave no answer. */
  recipients: Record<string, string> | null;
  payoutWallet: string | null;
  usdRateKnown: boolean;
  membership: "off" | "admin" | "on";
  patronsBoard: boolean;
  goldRooms: "off" | "admin" | "public";
  goldSubs: boolean;
  /** `GOLD_ROOM_EXCLUDED_WALLETS` names at least the Resident. */
  residentSet: boolean;
  landOpen: boolean;
  /** Scopes of all Integration Keys together. */
  integrationScopes: ReadonlySet<string>;
  games: ReadonlyArray<{ state: "off" | "room" | "all" }>;
  telegram: boolean;
  restartHook: boolean;
};

const same = (a: string, b: string): boolean => a.replace(/\s+/g, "").toUpperCase() === b.replace(/\s+/g, "").toUpperCase();
const MODE = { off: "Off", admin: "Admins only", on: "On", public: "On" } as const;
const stateOf = (mode: keyof typeof MODE): SetupState => (mode === "off" ? "off" : mode === "admin" ? "test" : "on");

export function featureSetup(f: SetupFacts): SetupRow[] {
  const service = (id: ServiceRow["id"]) => f.services.find((s) => s.id === id);

  const payment = (kind: string): string[] => {
    const s = service("payments");
    if (!s || s.state === "off") return ["Start the payment service: set PAYMENT_INTENT_API_SECRET and PAYMENT_INTENT_RECIPIENT_ADDRESS"];
    if (s.state === "down") return ["The payment service does not answer"];
    if (!f.recipients) return ["The payment service did not say what it can sell. Check PAYMENT_INTENT_API_SECRET and rebuild it with this release"];
    return kind in f.recipients ? [] : ["The payment service does not know this payment. Rebuild it with this release"];
  };
  const rate = f.usdRateKnown ? [] : ["No NIM price yet, so nothing can be priced in dollars"];

  const goldPayment = payment("nspace.gold_room.gift");
  if (goldPayment.length === 0) {
    if (!f.payoutWallet) goldPayment.push("The payout service did not name its wallet, so it is not certain that gifts arrive there");
    else if (!same(f.recipients!["nspace.gold_room.gift"]!, f.payoutWallet)) {
      goldPayment.push("Gifts go to another wallet than the one that pays the miners. Set PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS to the payout wallet");
    }
  }

  const gamesOn = f.games.filter((g) => g.state === "all").length;
  const gamesTest = f.games.filter((g) => g.state === "room").length;
  const analytics = service("analytics");

  return [
    {
      id: "membership",
      name: "Membership",
      state: stateOf(f.membership),
      label: MODE[f.membership],
      href: "/admin/settings",
      todo: [
        ...payment("nspace.membership"),
        ...rate,
        ...(f.patronsBoard ? [] : ["Place a Patrons board: Build, Display. The Patron level promises a name on it"]),
      ],
    },
    {
      id: "goldRooms",
      name: "Gold rooms",
      state: stateOf(f.goldRooms),
      label: MODE[f.goldRooms],
      href: "/admin/land",
      todo: [
        ...goldPayment,
        ...rate,
        ...(f.landOpen ? [] : ["The Land map is off"]),
        ...(f.residentSet ? [] : ["Set GOLD_ROOM_EXCLUDED_WALLETS, the Resident first"]),
      ],
    },
    {
      id: "goldSubs",
      name: "Gold for Twitch subs",
      state: f.goldSubs ? "on" : "off",
      label: f.goldSubs ? "On" : "Off",
      href: "/admin/land",
      todo: ["events.gold-sub", "gold-room.read"]
        .filter((scope) => !f.integrationScopes.has(scope))
        .map((scope) => `Add ${scope} to a key in NSPACE_INTEGRATION_KEYS`),
    },
    {
      id: "games",
      name: "Community games",
      state: gamesOn ? "on" : gamesTest ? "test" : "off",
      label: gamesOn ? `${gamesOn} of ${f.games.length} on` : gamesTest ? "Test room" : "Off",
      href: "/admin/games",
      todo: f.games.length ? [] : ["No games were loaded. Check COMMUNITY_GAMES_ENABLED and the addons folder"],
    },
    {
      id: "replay",
      name: "Session replay",
      state: "on",
      label: "Admins",
      href: "/admin/replay",
      todo:
        analytics?.state !== "up"
          ? ["The analytics service does not answer. Check ANALYTICS_SERVICE_URL and ANALYTICS_SERVICE_API_SECRET"]
          : analytics.otherVersion
            ? ["The analytics service runs another release. Rebuild it with this one"]
            : [],
    },
    {
      id: "telegram",
      name: "Alerts on Telegram",
      state: f.telegram ? "on" : "off",
      label: f.telegram ? "On" : "Off",
      todo: f.telegram ? [] : ["Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to hear about payments that get stuck"],
    },
    {
      id: "restart",
      name: "Countdown before a deploy",
      state: f.restartHook ? "on" : "off",
      label: f.restartHook ? "On" : "Off",
      todo: f.restartHook ? [] : ["Set DEPLOY_RESTART_HOOK_SECRET, 16 characters or more, so players are warned a minute ahead"],
    },
  ];
}
