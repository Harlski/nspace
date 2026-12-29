import { openGameSocket } from "./gameSocket.js";

/**
 * The game connection, opened when the player picks their account or presses Enter instead of when
 * their game has started: the round trips to set it up pass in the meantime. The server only checks
 * the session and waits. The player goes in when the game takes the socket and asks to
 * (`enterThrough`), so nobody sees them stand around while they are still loading, and nothing
 * arrives before the game can handle it.
 */

/**
 * Well within the time the server waits, so there is enough left for the game to start in. By the
 * clock, as `performance.now()` may stand still while the device sleeps.
 */
const FRESH_MS = 10_000;
/** Close code: the server gave up waiting, or the account pressed Enter somewhere else. */
const WS_NOT_ENTERED = 4011;

let waiting: { ws: WebSocket; token: string; openedAt: number } | null = null;

const isAlive = (ws: WebSocket): boolean =>
  ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN;

/** Safe to call again: a socket that is still good stays. */
export function openEntrySocket(token: string): void {
  if (
    waiting?.token === token &&
    isAlive(waiting.ws) &&
    Date.now() - waiting.openedAt < FRESH_MS
  ) {
    return;
  }
  closeEntrySocket();
  try {
    waiting = { ws: openGameSocket("/ws/enter", token), token, openedAt: Date.now() };
  } catch {
    // The game opens its own.
  }
}

/** The player is not going in after all. */
export function closeEntrySocket(): void {
  waiting?.ws.close();
  waiting = null;
}

/** The waiting socket, once. Null when there is none to use. */
export function takeEntrySocket(token: string): WebSocket | null {
  const w = waiting;
  waiting = null;
  if (!w) return null;
  if (w.token === token && isAlive(w.ws)) return w.ws;
  w.ws.close();
  return null;
}

/** Go in, with the query an ordinary connect would have had. */
export function enterThrough(ws: WebSocket, query: URLSearchParams): void {
  const send = (): void => ws.send(JSON.stringify({ type: "enter", query: query.toString() }));
  if (ws.readyState === WebSocket.OPEN) send();
  else ws.addEventListener("open", send, { once: true });
}

/**
 * Whether an entry socket was lost without the player getting in: it never opened (a server from
 * before this existed refuses it), or the server had stopped waiting. An ordinary connect may work.
 */
export function neverEntered(closeCode: number): boolean {
  return closeCode === WS_NOT_ENTERED || closeCode < 4000;
}
