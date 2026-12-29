/** One real server for all tests of a file, and players who sign in to it. */
import { after, before } from "node:test";
import { WebSocket } from "ws";
import { signSession } from "../src/auth.js";
import { startRealServer, type RealServer } from "./realServer.js";

export let server: RealServer;

before(async () => {
  server = await startRealServer("isolated", { friendsMode: "on", homesMode: "on", coursesMode: "on", atlasMode: "on" });
});
after(() => server?.stop());

export async function getAs(wallet: string, path: string): Promise<Response> {
  return fetch(`http://${server.host}${path}`, {
    headers: { authorization: `Bearer ${signSession(wallet, server.secret)}` },
  });
}

export async function join(
  wallet = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000",
  username = "tester"
): Promise<WebSocket> {
  const token = signSession(wallet, server.secret);
  await fetch(`http://${server.host}/api/player-profile/username`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ username }),
  });
  const ws = new WebSocket(`ws://${server.host}/ws?token=${token}`);
  return new Promise((resolve, reject) => {
    ws.on("message", (raw) => JSON.parse(String(raw)).type === "welcome" && resolve(ws));
    ws.on("close", (code, why) => reject(new Error(`closed ${code} ${why}`)));
    ws.on("error", reject);
  });
}
