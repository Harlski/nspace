import { holdReloadWhile } from "../clientRefresh/safety.js";
import { apiUrl } from "../net/apiBase.js";
import {
  showUsernamePromptModal,
  showUsernamePromptStatusErrorModal,
} from "../ui/usernamePromptModal.js";
import type { UsernamePromptStatus } from "./nimiq.js";

function parseJwtSub(token: string): string {
  try {
    const p = String(token || "").split(".")[1] || "";
    if (!p) return "";
    const json = atob(p.replace(/-/g, "+").replace(/_/g, "/"));
    const obj = JSON.parse(json) as { sub?: string };
    return String(obj.sub || "");
  } catch {
    return "";
  }
}

async function fetchUsernamePromptStatus(token: string): Promise<UsernamePromptStatus> {
  const r = await fetch(apiUrl("/api/player-profile/username-prompt"), {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!r.ok) throw new Error("username_prompt_status_failed");
  const j = (await r.json()) as UsernamePromptStatus;
  if (typeof j.needsPrompt !== "boolean") {
    throw new Error("username_prompt_status_invalid");
  }
  return j;
}

/** After that, asking again also shows that the server is still there. */
const AHEAD_FOR_MS = 60_000;
let ahead: { token: string; at: number; status: Promise<UsernamePromptStatus | undefined> } | null =
  null;

/** Ask as the player picks an account, so that Enter does not have to wait for the answer. */
export function askUsernameStatusAhead(token: string): void {
  // After a failure Enter asks again, and tells the player.
  const status = fetchUsernamePromptStatus(token).catch(() => undefined);
  ahead = { token, at: Date.now(), status };
}

/**
 * That answer, once. The name may have been cleared since: the server checks by itself as the
 * player goes in.
 */
export async function usernameStatusAhead(token: string): Promise<UsernamePromptStatus | undefined> {
  const a = ahead;
  ahead = null;
  if (a?.token !== token || Date.now() - a.at > AHEAD_FOR_MS) return undefined;
  return navigator.onLine === false ? undefined : a.status;
}

async function putUsername(token: string, username: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await fetch(apiUrl("/api/player-profile/username"), {
    method: "PUT",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ username }),
  });
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) return { ok: false, error: String(j.error ?? "save_failed") };
  return { ok: true };
}

async function deferUsernamePrompt(
  token: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await fetch(apiUrl("/api/player-profile/username/defer"), {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) return { ok: false, error: String(j.error ?? "defer_failed") };
  return { ok: true };
}

async function loadUsernamePromptStatus(
  token: string,
  initial?: UsernamePromptStatus | null
): Promise<UsernamePromptStatus | null> {
  if (initial && typeof initial.needsPrompt === "boolean") {
    return initial;
  }
  for (;;) {
    try {
      return await fetchUsernamePromptStatus(token);
    } catch {
      const action = await showUsernamePromptStatusErrorModal();
      if (action === "cancel") return null;
    }
  }
}

/** `ready` already has a name. `saved` just stored one. `blocked` must not enter. */
export type UsernameGateResult = "ready" | "saved" | "blocked";

/**
 * After wallet login or cached re-entry, prompt for a username when needed.
 * Cached sessions do not skip the gate: the status is the server's, from now or from when the
 * account was picked ({@link usernameStatusAhead}).
 * A required prompt stays open until the name is saved.
 */
export function runUsernamePromptGate(
  token: string,
  walletAddress?: string,
  initialStatus?: UsernamePromptStatus | null
): Promise<UsernameGateResult> {
  return holdReloadWhile("login", () => promptForUsername(token, walletAddress, initialStatus));
}

async function promptForUsername(
  token: string,
  walletAddress?: string,
  initialStatus?: UsernamePromptStatus | null
): Promise<UsernameGateResult> {
  const address =
    walletAddress?.replace(/\s+/g, "").trim() || parseJwtSub(token);

  const status = await loadUsernamePromptStatus(token, initialStatus);
  if (!status) return "blocked";
  if (!status.needsPrompt) return "ready";

  for (;;) {
    const result = await showUsernamePromptModal({
      walletAddress: address || undefined,
      deferralsRemaining: status.deferralsRemaining,
      mustSetUsername: status.mustSetUsername,
      onSave: (username) => putUsername(token, username),
      onDefer: status.mustSetUsername
        ? undefined
        : () => deferUsernamePrompt(token),
    });

    if (result === "saved") return "saved";

    if (result === "deferred") {
      if (status.mustSetUsername) continue;
      const afterDefer = await loadUsernamePromptStatus(token);
      if (!afterDefer) return "blocked";
      if (afterDefer.mustSetUsername) continue;
      return "ready";
    }

    if (result === "cancelled") {
      if (status.mustSetUsername) continue;
      return "blocked";
    }
  }
}
