/** What the accounts of this browser are called, so the front page can greet them by name before the server has said so. */
import { walletDisplayName } from "../walletDisplayName.js";

const KEY = "nspace_account_names_v1";
const MOST = 12;

const compact = (address: string): string => address.replace(/\s+/g, "").toUpperCase();

function read(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function write(names: Array<[string, string]>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(names)));
  } catch {
    // It is only a name: without it, they see their address.
  }
}

/** `null`: the account is gone from this browser. */
export function rememberAccountName(address: string, name: string | null): void {
  const id = compact(address);
  const others = Object.entries(read()).filter(([k]) => k !== id);
  write(name?.trim() ? [[id, name.trim()] as [string, string], ...others].slice(0, MOST) : others);
}

/** Their name, or the short form of their address. */
export function accountName(address: string): string {
  const name = read()[compact(address)];
  return typeof name === "string" && name ? name : walletDisplayName(address);
}
