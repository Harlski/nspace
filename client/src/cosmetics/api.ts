import { apiUrl } from "../net/apiBase.js";
import { answerLimit } from "../net/answerLimit.js";
import { createAccountMemory } from "../auth/accountMemory.js";
import { loadCachedSession } from "../auth/session.js";

export type WardrobeEntitlement = {
  cosmeticSku: string;
  grantedAt: string;
  source: "purchase" | "grant" | "achievement";
};

export type WardrobeLoadout = {
  auraSku: string | null;
  nameplateSku: string | null;
  chatBubbleSku: string | null;
  trailSku: string | null;
};

export type ShopEntry = {
  cosmeticSku: string;
  presetId: string;
  slot: string;
  displayName: string;
  description: string;
  collection: string;
  priceLuna: string;
  /** Daily Deal and members: the normal price before the discount. */
  listPriceLuna?: string;
  /** Today's Shaper Daily Deal only: percent off. */
  dealPct?: number;
  /** Percent off through this player's membership (instead of `dealPct`). */
  memberPct?: number;
  /** Merchandising tier from the Preset (Shaper collection); null for older presets. */
  rarity?: "common" | "rare" | "epic" | "legendary" | null;
  owned?: boolean;
};

export type WardrobeResponse = {
  entitlements: WardrobeEntitlement[];
  loadout: WardrobeLoadout;
  shop: ShopEntry[];
  /** Global daily featured shelf (up to 5), identical for everyone on a given UTC day. */
  featured: ShopEntry[];
  /** Free items left that came with a membership. */
  freeItems?: number;
};

function sessionToken(): string | null {
  return loadCachedSession()?.token ?? null;
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(apiUrl(path), init);
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(String(j.error ?? r.statusText));
  return j;
}

const WARDROBE_SESSION_CACHE_MS = 60_000;
/** Prices, owned and equipped items come from an answer not older than this. */
const WARDROBE_FRESH_MS = 5_000;

/** An answer that stops halfway comes out of `apiJson` empty. */
function whole<T extends { loadout: WardrobeLoadout }>(answer: T): T {
  if (!answer.loadout) throw new Error("no_answer");
  return answer;
}

const wardrobeMemory = createAccountMemory(async (token) =>
  whole(
    await apiJson<WardrobeResponse>("/api/cosmetics/wardrobe", {
      headers: { authorization: `Bearer ${token}` },
      signal: answerLimit(),
    })
  )
);

/** What we have of the wardrobe is out of date (call after loadout or entitlement changes). */
export function invalidateWardrobeCache(): void {
  wardrobeMemory.changed();
}

const utcDay = (ms: number): number => Math.floor(ms / 86_400_000);

/**
 * The wardrobe as this account last got it, to show at once. Unless it is `fresh`, prices, owned
 * and equipped items may have changed. The shop's shelf changes every UTC day.
 */
export function lastKnownWardrobe(): { data: WardrobeResponse; fresh: boolean } | null {
  const token = sessionToken();
  const known = wardrobeMemory.known(token);
  if (!known || utcDay(known.at) !== utcDay(Date.now())) return null;
  return { data: known.data, fresh: wardrobeMemory.isFresh(token, WARDROBE_FRESH_MS) };
}

/** Published shop Catalog Entries (bind picker + public shop list). No JWT. */
export async function fetchPublishedShop(): Promise<ShopEntry[]> {
  const data = await apiJson<{
    collections: Array<{ name: string; items: ShopEntry[] }>;
  }>("/api/cosmetics/shop");
  const out: ShopEntry[] = [];
  for (const col of data.collections ?? []) {
    for (const item of col.items ?? []) out.push(item);
  }
  return out;
}

export async function fetchWardrobe(opts?: {
  force?: boolean;
  /** Not older than {@link lastKnownWardrobe} calls fresh. */
  fresh?: boolean;
}): Promise<WardrobeResponse> {
  const token = sessionToken();
  if (!token) throw new Error("not_signed_in");
  return wardrobeMemory.get(
    token,
    opts?.force ? 0 : opts?.fresh ? WARDROBE_FRESH_MS : WARDROBE_SESSION_CACHE_MS
  );
}

let lastChoice: Promise<unknown> = Promise.resolve();

/** Choices go out one after the other, so that the last one stays. */
export async function updateLoadoutSlot(
  slot: string,
  cosmeticSku: string | null
): Promise<{ loadout: WardrobeLoadout }> {
  // Read now, not when it goes out: this choice belongs to who made it.
  const token = sessionToken();
  if (!token) throw new Error("not_signed_in");
  // Until the answer, nobody can say what is equipped.
  invalidateWardrobeCache();
  const answer = lastChoice.then(() =>
    apiJson<{ loadout: WardrobeLoadout }>("/api/cosmetics/loadout", {
      method: "PUT",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ slot, cosmeticSku }),
      signal: answerLimit(),
    })
  );
  lastChoice = answer.catch(() => {});
  try {
    const result = await answer;
    const { loadout } = whole(result);
    // What is known by now can be of another account.
    if (sessionToken() === token) {
      wardrobeMemory.changed((known) => ({ ...known, loadout }));
    }
    return result;
  } catch (e) {
    // It may have been done all the same, with the answer lost on the way back.
    invalidateWardrobeCache();
    throw e;
  }
}

export type UnlockIntentWire = {
  intentId: string;
  amountLuna: string;
  amountNimLabel: string;
  recipient: string;
  memo: string;
  expiresAt?: string;
};

/**
 * Links for paying on a phone. The QR encodes `requestLink` (a `nimiq:` payment link with the
 * intent memo; Nimiq Pay's scanner only reads payment links). `payDeepLink` opens the phone
 * page `spaUrl` inside Nimiq Pay when tapped from outside the app.
 */
export type UnlockPhonePayWire = { spaUrl: string; payDeepLink: string; requestLink?: string };

export async function createUnlockIntent(
  cosmeticSku: string
): Promise<{ intent: UnlockIntentWire; phonePay?: UnlockPhonePayWire }> {
  const token = sessionToken();
  if (!token) throw new Error("not_signed_in");
  return apiJson("/api/cosmetics/unlock-intent", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ cosmeticSku }),
  });
}

/** What the phone checkout page pays (public; the intent id is the capability). */
export type UnlockPayInfoWire = {
  intentId: string;
  cosmeticSku: string;
  displayName: string;
  presetId: string;
  amountLuna: string;
  amountNimLabel: string;
  recipient: string;
  memo: string;
  payerHint: string;
  status: "pending" | "granted" | "failed";
  expiresAt: string;
};

export async function fetchUnlockPayInfo(intentId: string): Promise<UnlockPayInfoWire> {
  return apiJson(`/api/cosmetics/unlock-intent/${encodeURIComponent(intentId)}/pay`);
}

export async function syncUnlockPayment(
  intentId: string,
  cosmeticSku: string
): Promise<{ ok: boolean; granted?: boolean }> {
  const token = sessionToken();
  if (!token) throw new Error("not_signed_in");
  const result = await apiJson<{ ok: boolean; granted?: boolean }>(
    "/api/cosmetics/unlock-sync",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ intentId, cosmeticSku }),
    }
  );
  if (result.granted) invalidateWardrobeCache();
  return result;
}
