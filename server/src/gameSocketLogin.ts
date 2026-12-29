import type { IncomingMessage } from "node:http";

/** The page offers this next to its login. It is the one the server picks, so the login is not sent back. */
const PROTOCOL = "nspace";
const LOGIN = "login.";

export function pickGameProtocol(offered: Set<string>): string | false {
  return offered.has(PROTOCOL) && PROTOCOL;
}

/**
 * The session token of a game connection: in the list of protocols, the only header that a browser
 * lets a page set (`client/src/net/gameSocket.ts`). Pages from before that have it in the address.
 */
export function gameSocketLogin(req: IncomingMessage): string {
  const offered = req.headers["sec-websocket-protocol"]?.split(",") ?? [];
  const login = offered.map((p) => p.trim()).find((p) => p.startsWith(LOGIN));
  if (login) return login.slice(LOGIN.length);
  return new URL(req.url ?? "", "http://localhost").searchParams.get("token") ?? "";
}
