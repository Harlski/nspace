/** Timing of the silent reconnect after a lost connection, before the disconnect modal. */

/** No new attempt starts after this; one already under way may still finish. */
export const AUTO_RECONNECT_WINDOW_MS = 10_000;

const RETRY_MS = 1500;

/**
 * Time for the socket to open. DNS, TCP, TLS and the upgrade take about five round trips:
 * 2 s at 400 ms each, plus 1 s when the first packet is lost.
 */
export const AUTO_RECONNECT_OPEN_DEADLINE_MS = 4000;

const WELCOME_FIRST_DEADLINE_MS = 8000;
const WELCOME_LAST_DEADLINE_MS = 20_000;

/**
 * Time from an open socket to `welcome`, for one that opened `elapsedMs` after the connection
 * was lost. The browser does not show how much of a message has arrived, so a slow download
 * looks the same as a dead connection. A large room is about 200 kB compressed: the short wait
 * covers about 200 kbit/s, and leaves time for another attempt if the connection is dead.
 * Without time for another attempt, waiting longer is the only chance left.
 */
export function autoReconnectWelcomeDeadlineMs(elapsedMs: number): number {
  return elapsedMs + WELCOME_FIRST_DEADLINE_MS < AUTO_RECONNECT_WINDOW_MS
    ? WELCOME_FIRST_DEADLINE_MS
    : WELCOME_LAST_DEADLINE_MS;
}

/**
 * Wait before the next attempt, or `null` to give up. A closed socket can fail at once (server
 * restarting), so it needs a pause; an attempt that timed out has waited already.
 */
export function nextAutoReconnectDelayMs(
  failure: "closed" | "timedOut",
  windowOver: boolean
): number | null {
  if (windowOver) return null;
  return failure === "timedOut" ? 0 : RETRY_MS;
}
