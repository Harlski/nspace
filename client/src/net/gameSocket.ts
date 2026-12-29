import { resolveWebSocketOrigin } from "./apiBase.js";

/** What the server answers with when it has read the login from the header. */
const PROTOCOL = "nspace";
/** Close code: no login, or one that is not valid (any more). */
const WS_UNAUTHORIZED = 4001;

/** A server from before the header was met: it finds the login only in the address. */
let loginInAddress = false;

function origin(): string {
  try {
    return resolveWebSocketOrigin();
  } catch {
    return `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}`;
  }
}

/**
 * A connection to the game server. The login goes along in the list of protocols: the only header
 * that a browser lets a page set, and it costs no extra trip to the server.
 */
export function openGameSocket(
  path: "/ws" | "/ws/enter",
  token: string,
  query = new URLSearchParams()
): WebSocket {
  if (loginInAddress) {
    return new WebSocket(`${origin()}${path}?${new URLSearchParams([["token", token], ...query])}`);
  }
  const q = query.toString();
  return new WebSocket(`${origin()}${path}${q && `?${q}`}`, [`login.${token}`, PROTOCOL]);
}

/**
 * Whether this connection was refused only because the server does not know the header yet. It then
 * echoes the first protocol instead of ours. The next connection has the login in the address.
 */
export function loginNotRead(ws: WebSocket, closeCode: number): boolean {
  if (closeCode !== WS_UNAUTHORIZED || loginInAddress || ws.protocol === PROTOCOL) return false;
  loginInAddress = true;
  return true;
}
