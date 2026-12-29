import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;

class FakeSocket extends EventTarget {
  static CONNECTING = CONNECTING;
  static OPEN = OPEN;
  static CLOSED = CLOSED;
  static all: FakeSocket[] = [];
  readyState = CONNECTING;
  sent: { type: string; query?: string }[] = [];
  protocol = "";
  constructor(readonly url: string, readonly protocols: string[] = []) {
    super();
    FakeSocket.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = CLOSED;
  }
  /** `readsHeader` false: a server that finds the login only in the address. */
  opens(readsHeader = true): void {
    this.readyState = OPEN;
    this.protocol = (readsHeader ? this.protocols.at(-1) : this.protocols[0]) ?? "";
    this.dispatchEvent(new Event("open"));
  }
  says(msg: object): void {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(msg) }));
  }
  closes(code: number): void {
    this.readyState = CLOSED;
    this.dispatchEvent(Object.assign(new Event("close"), { code }));
  }
  get path(): string {
    return new URL(this.url).pathname;
  }
}

class FakeCloseEvent extends Event {
  readonly code: number;
  constructor(type: string, init: { code: number }) {
    super(type);
    this.code = init.code;
  }
}

let openEntrySocket: typeof import("./entrySocket.js").openEntrySocket;
let connectGameWs: typeof import("./ws.js").connectGameWs;
const WS_OPENED_ELSEWHERE = 4010;

const onMessage = vi.fn();
const closes: [code: number, again: boolean][] = [];
const start = (token = "one"): FakeSocket =>
  connectGameWs(token, "chamber", onMessage, (ev, again) => closes.push([ev.code, again]), {
    resume: true,
    windowId: "w",
    attempt: 1,
  }) as unknown as FakeSocket;

describe("the socket opened before the game is ready", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    closes.length = 0;
    // A page of its own: it remembers which kind of server it met.
    vi.resetModules();
    ({ openEntrySocket } = await import("./entrySocket.js"));
    ({ connectGameWs } = await import("./ws.js"));
    FakeSocket.all = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    // The test page's own one leaves the code out.
    vi.stubGlobal("CloseEvent", FakeCloseEvent);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is the game's connection, which asks to go in", () => {
    openEntrySocket("one");
    const entry = FakeSocket.all[0]!;
    expect(entry.path).toBe("/ws/enter");
    entry.opens();
    expect(entry.sent).toEqual([]);

    expect(start()).toBe(entry);
    expect(FakeSocket.all).toHaveLength(1);
    expect(entry.sent).toEqual([{ type: "enter", query: "room=chamber&resume=1&win=w&try=1" }]);
    entry.says({ type: "welcome" });
    entry.says({ type: "playerJoined" });
    expect(onMessage.mock.calls.map(([m]) => m.type)).toEqual(["welcome", "playerJoined"]);
  });

  it("asks once it is open, when the game was faster", () => {
    openEntrySocket("one");
    const entry = start();
    expect(entry.sent).toEqual([]);
    entry.opens();
    expect(entry.sent).toHaveLength(1);
  });

  it("is used once: the next connect opens an ordinary one", () => {
    openEntrySocket("one");
    start();
    expect(start().path).toBe("/ws");
  });

  it("is not used for another account, or when it is closed", () => {
    openEntrySocket("one");
    expect(start("two").path).toBe("/ws");
    expect(FakeSocket.all[0]!.readyState).toBe(CLOSED);

    openEntrySocket("one");
    FakeSocket.all.at(-1)!.closes(4011);
    expect(start().path).toBe("/ws");
  });

  it("is opened again only when the first is no good any more", () => {
    vi.useFakeTimers();
    openEntrySocket("one");
    openEntrySocket("one");
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(11_000);
    openEntrySocket("one");
    expect(FakeSocket.all).toHaveLength(2);
    expect(FakeSocket.all[0]!.readyState).toBe(CLOSED);
    openEntrySocket("two");
    expect(FakeSocket.all.map((s) => s.readyState)).toEqual([CLOSED, CLOSED, CONNECTING]);
  });

  it("is not trusted after the device slept, when only the clock went on", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    openEntrySocket("one");
    vi.setSystemTime(Date.now() + 3_600_000);
    openEntrySocket("one");
    expect(FakeSocket.all.map((s) => s.readyState)).toEqual([CLOSED, CONNECTING]);
  });

  it("says to connect again when nobody got in through it", () => {
    // A server that does not know it, one that stopped waiting.
    for (const code of [1006, 4011]) {
      openEntrySocket("one");
      start().closes(code);
    }
    expect(closes.splice(0)).toEqual([[1006, true], [4011, true]]);
    // Refused for a reason, lost while playing, or an ordinary socket: as always.
    for (const code of [4009, WS_OPENED_ELSEWHERE]) {
      openEntrySocket("one");
      start().closes(code);
    }
    openEntrySocket("one");
    const played = start();
    played.says({ type: "welcome" });
    played.closes(1006);
    start().closes(1006);
    expect(closes).toEqual([[4009, false], [WS_OPENED_ELSEWHERE, false], [1006, false], [1006, false]]);
  });

  it("has the login in the header, and so has an ordinary one", () => {
    openEntrySocket("one");
    start();
    start();
    expect(FakeSocket.all.map((s) => [s.path, s.protocols])).toEqual([
      ["/ws/enter", ["login.one", "nspace"]],
      ["/ws", ["login.one", "nspace"]],
    ]);
    expect(FakeSocket.all.some((s) => s.url.includes("one"))).toBe(false);
  });

  it("connects again with the login in the address when the server does not read the header", () => {
    openEntrySocket("one");
    start().closes(1006);
    const refused = start();
    refused.opens(false);
    refused.closes(4001);
    const inAddress = start();
    expect(new URL(inAddress.url).searchParams.get("token")).toBe("one");
    expect(new URL(inAddress.url).searchParams.get("room")).toBe("chamber");
    expect(inAddress.protocols).toEqual([]);
    // The login itself is not valid: no more attempts.
    inAddress.opens();
    inAddress.closes(4001);
    expect(closes).toEqual([[1006, true], [4001, true], [4001, false]]);
  });

  it("does not connect again when a server that read the header refuses the login", () => {
    const game = start();
    game.opens();
    game.closes(4001);
    expect(closes).toEqual([[4001, false]]);
    expect(start().url).not.toContain("token");
  });

  describe("when the network changed while it waited", () => {
    const probe = (): FakeSocket | undefined =>
      FakeSocket.all.find((s) => s.path === "/ws" && s.protocols.length === 0);
    const enter = async (): Promise<FakeSocket> => {
      vi.useFakeTimers();
      openEntrySocket("one");
      FakeSocket.all[0]!.opens();
      const entry = start();
      await vi.advanceTimersByTimeAsync(2500);
      return entry;
    };

    it("is given up when the server answers on a new connection only", async () => {
      await enter();
      probe()!.opens();
      await vi.advanceTimersByTimeAsync(2400);
      expect(closes).toEqual([]);
      await vi.advanceTimersByTimeAsync(200);
      expect(closes).toEqual([[1006, true]]);
    });

    it("stays when it answers after all", async () => {
      const entry = await enter();
      probe()!.opens();
      await vi.advanceTimersByTimeAsync(1000);
      entry.says({ type: "bigMessageNext", chars: 9 });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(closes).toEqual([]);
    });

    it("stays while the server answers nowhere", async () => {
      await enter();
      await vi.advanceTimersByTimeAsync(20_000);
      expect(closes).toEqual([]);
    });
  });
});
