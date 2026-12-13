import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed requests from Integrations (Nimiq Live, Resident) to `/api/integrations/v1/*`.
 *
 * Each Integration holds an Integration Key: a key id, a shared secret, and the scopes it
 * may use. A request carries three headers:
 *
 * - `X-Integration-Key`: the key id
 * - `X-Integration-Timestamp`: Unix milliseconds when the request was signed
 * - `X-Integration-Signature`: hex HMAC-SHA256(secret, canonicalRequest(...))
 *
 * The canonical request binds the timestamp, method, path and a SHA-256 of the raw body,
 * so a captured request cannot be replayed after the window or reused on another route.
 */

export const INTEGRATION_SIGNATURE_WINDOW_MS = 5 * 60_000;
export const INTEGRATION_SECRET_MIN_LENGTH = 32;

export const INTEGRATION_HEADER_KEY = "x-integration-key";
export const INTEGRATION_HEADER_TIMESTAMP = "x-integration-timestamp";
export const INTEGRATION_HEADER_SIGNATURE = "x-integration-signature";

export type IntegrationKey = {
  keyId: string;
  secret: string;
  scopes: ReadonlySet<string>;
};

/**
 * Parse `NSPACE_INTEGRATION_KEYS`: comma-separated `keyId:secret:scope|scope` entries.
 * Entries with a short secret or a malformed id are dropped (and reported) rather than
 * accepted, so a typo never becomes a weak credential.
 */
export function parseIntegrationKeys(raw: string | undefined): {
  keys: Map<string, IntegrationKey>;
  rejected: string[];
} {
  const keys = new Map<string, IntegrationKey>();
  const rejected: string[] = [];
  for (const entry of String(raw ?? "").split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const [keyId = "", secret = "", scopeList = ""] = trimmed.split(":");
    const id = keyId.trim();
    if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(id)) {
      rejected.push(id || "(empty id)");
      continue;
    }
    if (secret.trim().length < INTEGRATION_SECRET_MIN_LENGTH) {
      rejected.push(id);
      continue;
    }
    const scopes = new Set(
      scopeList
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
    );
    keys.set(id, { keyId: id, secret: secret.trim(), scopes });
  }
  return { keys, rejected };
}

export function sha256Hex(body: Buffer | string): string {
  return createHash("sha256").update(body).digest("hex");
}

export function canonicalIntegrationRequest(input: {
  timestamp: string;
  method: string;
  path: string;
  body: Buffer | string;
}): string {
  return [input.timestamp, input.method.toUpperCase(), input.path, sha256Hex(input.body)].join(
    "\n"
  );
}

export function signIntegrationRequest(secret: string, canonical: string): string {
  return createHmac("sha256", secret).update(canonical).digest("hex");
}

export type IntegrationVerifyResult =
  | { ok: true; key: IntegrationKey }
  | { ok: false; status: 401 | 403; error: string };

function hexEqual(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function verifyIntegrationRequest(input: {
  keys: ReadonlyMap<string, IntegrationKey>;
  keyId: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
  method: string;
  path: string;
  body: Buffer | string;
  nowMs: number;
  requiredScope: string;
}): IntegrationVerifyResult {
  const keyId = String(input.keyId ?? "").trim();
  const timestamp = String(input.timestamp ?? "").trim();
  const signature = String(input.signature ?? "").trim().toLowerCase();
  if (!keyId || !timestamp || !signature) {
    return { ok: false, status: 401, error: "missing_signature" };
  }
  const key = input.keys.get(keyId);
  if (!key) return { ok: false, status: 401, error: "unknown_key" };
  const ts = Number(timestamp);
  if (!/^\d{10,16}$/.test(timestamp) || !Number.isFinite(ts)) {
    return { ok: false, status: 401, error: "bad_timestamp" };
  }
  if (Math.abs(input.nowMs - ts) > INTEGRATION_SIGNATURE_WINDOW_MS) {
    return { ok: false, status: 401, error: "stale_timestamp" };
  }
  const expected = signIntegrationRequest(
    key.secret,
    canonicalIntegrationRequest({
      timestamp,
      method: input.method,
      path: input.path,
      body: input.body,
    })
  );
  if (!hexEqual(signature, expected)) {
    return { ok: false, status: 401, error: "bad_signature" };
  }
  if (!key.scopes.has(input.requiredScope)) {
    return { ok: false, status: 403, error: "missing_scope" };
  }
  return { ok: true, key };
}
