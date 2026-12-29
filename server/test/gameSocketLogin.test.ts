import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { WebSocket } from "ws";
import { signSession } from "../src/auth.js";
import { startRealServer, type RealServer } from "./realServer.js";

// The login of a game connection: in the list of protocols, or in the address for older pages.
let server: RealServer;
let token = "";
before(async () => {
  server = await startRealServer("socket-login");
  token = signSession("NQ07 0000 0000 0000 0000 0000 0000 0000 0001", server.secret);
  const named = await fetch(`http://${server.host}/api/player-profile/username`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ username: "tester" }),
  });
  assert.equal(named.status, 200);
});
after(() => server?.stop());

type Outcome = { protocol: string; end: string | number };

/** What comes first: `welcome`, or the close code. */
function connect(path: string, protocols: string[] = [], onOpen?: (ws: WebSocket) => void): Promise<Outcome> {
  const ws = new WebSocket(`ws://${server.host}${path}`, protocols);
  return new Promise((resolve, reject) => {
    const end = (what: string | number): void => {
      ws.terminate();
      resolve({ protocol: ws.protocol, end: what });
    };
    ws.on("open", () => onOpen?.(ws));
    ws.on("message", (raw) => JSON.parse(String(raw)).type === "welcome" && end("welcome"));
    ws.on("close", end);
    ws.on("error", reject);
  });
}

const enter = (query: string) => (ws: WebSocket): void =>
  ws.send(JSON.stringify({ type: "enter", query }));

test("the login in the header lets the player in, and does not come back", async () => {
  const offered = [`login.${token}`, "nspace"];
  const ok = { protocol: "nspace", end: "welcome" };
  assert.deepEqual(await connect("/ws?room=chamber", offered), ok);
  assert.deepEqual(await connect("/ws/enter", offered, enter("room=chamber")), ok);
});

test("a page with the login in the address gets in as well", async () => {
  const ok = { protocol: "", end: "welcome" };
  assert.deepEqual(await connect(`/ws?token=${token}&room=chamber`), ok);
  assert.deepEqual(await connect(`/ws/enter?token=${token}`, [], enter("room=chamber")), ok);
});

test("without a valid login the connection opens and closes with 4001", async () => {
  assert.deepEqual(await connect("/ws"), { protocol: "", end: 4001 });
  assert.deepEqual(await connect("/ws", ["login.nonsense", "nspace"]), { protocol: "nspace", end: 4001 });
  // The login in the header counts, whatever else comes along.
  assert.equal((await connect(`/ws?token=${token}`, ["login.nonsense", "nspace"])).end, 4001);
  assert.equal(
    (await connect("/ws/enter", ["login.nonsense", "nspace"], enter(`room=chamber&token=${token}`))).end,
    4001
  );
});
