import type { PlainTransactionDetails } from "@nimiq/core";

/**
 * Extract UTF-8 memo from recipient `data` when present as raw bytes (hex).
 */
export function memoFromTransactionDetails(details: PlainTransactionDetails): string | null {
  const data = details.data;
  if (!data || typeof data !== "object") return null;
  if ("type" in data && data.type === "raw" && "raw" in data) {
    const hex = String((data as { raw: string }).raw || "").trim();
    if (!hex) return null;
    try {
      const memo = Buffer.from(hex, "hex").toString("utf8");
      // Some Pay hosts store the SDK's hex data as literal message text.
      if (/^[0-9a-f]{64}$/i.test(memo)) {
        const decoded = Buffer.from(memo, "hex").toString("utf8");
        if (/^NSPACE:pi:[A-Za-z0-9_-]{22}$/.test(decoded)) return decoded;
      }
      return memo;
    } catch {
      return null;
    }
  }
  return null;
}
