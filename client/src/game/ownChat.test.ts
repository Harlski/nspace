import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OwnChat, type OwnLine } from "./ownChat.js";

/** The log on screen, and what went out to the server. */
let log: string[];
/** As the HUD does: lines on their way stay below all others. */
const add = (entry: string): void => {
  const at = entry.endsWith("sending") ? -1 : log.findIndex((l) => l.endsWith("sending"));
  log.splice(at < 0 ? log.length : at, 0, entry);
};
let sent: { text: string; seq?: number }[];
let connected: boolean;
let bubble: string | null;
let chat: OwnChat;

beforeEach(() => {
  vi.useFakeTimers();
  log = [];
  sent = [];
  connected = true;
  bubble = null;
  chat = new OwnChat(() => (bubble = null));
  chat.entered("hub", 0);
});
afterEach(() => {
  chat.clear();
  vi.useRealTimers();
});

const line = (text: string, room: string | null = "hub"): OwnLine => ({
  room,
  send: (seq) => {
    if (connected) sent.push({ text, seq });
    return connected;
  },
  show: (state) => {
    const entry = `${text} ${state}`;
    add(entry);
    return () => {
      if (log.includes(entry)) log.splice(log.indexOf(entry), 1);
    };
  },
  bubble: room === null ? undefined : () => (bubble = text),
});
const lastSeq = (): number => sent.at(-1)!.seq!;
/** The server says the line that is on its way, in its own words. */
const serverSays = (words: string): void => {
  if (!chat.heard()) bubble = words;
  add(words);
  chat.answered(lastSeq(), true);
};

describe("own chat", () => {
  it("shows a line at once and gives way to the server's words", () => {
    chat.say(line("darn"));
    expect([log, bubble]).toEqual([["darn sending"], "darn"]);
    serverSays("****");
    expect([log, bubble]).toEqual([["****"], "****"]);
  });

  it("sends the second line when the server takes it, and only after the first is answered", () => {
    chat.say(line("one"));
    chat.say(line("two"));
    vi.advanceTimersByTime(849);
    expect(sent.map((s) => s.text)).toEqual(["one"]);
    vi.advanceTimersByTime(2000);
    expect(sent.map((s) => s.text)).toEqual(["one"]);
    serverSays("one");
    expect(sent.map((s) => s.text)).toEqual(["one", "two"]);
    serverSays("two");
    chat.say(line("three"));
    expect(sent).toHaveLength(2);
    vi.advanceTimersByTime(850);
    expect(sent.map((s) => s.text)).toEqual(["one", "two", "three"]);
  });

  it("keeps the newest words over the head while older ones come back", () => {
    chat.say(line("one"));
    chat.say(line("two"));
    serverSays("one");
    expect(bubble).toBe("two");
  });

  it("marks a refused line and takes the bubble away, but not that of a newer line", () => {
    chat.say(line("muted"));
    chat.answered(lastSeq(), false);
    expect([log, bubble]).toEqual([["muted notSent"], null]);
    vi.advanceTimersByTime(850);
    chat.say(line("bad"));
    chat.say(line("good"));
    chat.answered(lastSeq(), false);
    expect(bubble).toBe("good");
  });

  it("sends a line again that came too soon", () => {
    chat.say(line("one"));
    const seq = lastSeq();
    chat.answered(seq, false, 120);
    expect(log).toEqual(["one sending"]);
    vi.advanceTimersByTime(119);
    expect(sent).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sent[1]).toEqual({ text: "one", seq });
  });

  it("leaves the text in the field when many wait already", () => {
    const taken = ["1", "2", "3", "4", "5", "6"].map((t) => chat.say(line(t)));
    expect(taken).toEqual([true, true, true, true, true, false]);
    expect(log).toHaveLength(5);
  });

  it("lets a whisper wait for its turn like a line, without a bubble", () => {
    chat.say(line("hello"));
    chat.say(line("psst", null));
    serverSays("hello");
    expect(bubble).toBe("hello");
    vi.advanceTimersByTime(850);
    chat.answered(lastSeq(), false);
    expect([log, bubble]).toEqual([["hello", "psst notSent"], "hello"]);
  });
});

describe("own chat after a lost connection", () => {
  const comeBack = (room: string, last: number | undefined): void => {
    connected = false;
    chat.reconnecting();
    connected = true;
    // The new connection is open, but it is not known yet what the old one still delivered.
    chat.say(line("typed early"));
    expect(sent).toHaveLength(1);
    log = log.filter((l) => l.endsWith("sending"));
    chat.entered(room, last);
  };

  it("says a line again that the server did not get", () => {
    chat.say(line("one"));
    comeBack("hub", 0);
    vi.advanceTimersByTime(850);
    expect(sent.map((s) => s.text)).toEqual(["one", "one"]);
    expect(log).toEqual(["one sending", "typed early sending"]);
  });

  it("does not repeat a line that the server got", () => {
    chat.say(line("one"));
    comeBack("hub", lastSeq());
    vi.advanceTimersByTime(850);
    expect(sent.map((s) => s.text)).toEqual(["one", "typed early"]);
    expect(log).toEqual(["typed early sending"]);
  });

  it("keeps a whisper that arrived, which no list of recent lines has", () => {
    chat.say(line("psst", null));
    comeBack("hub", lastSeq());
    expect(log).toEqual(["psst said", "typed early sending"]);
  });

  it("does not say in another room what was meant for the last one, but goes on whispering", () => {
    chat.say(line("bye"));
    chat.say(line("psst", null));
    comeBack("home", 0);
    vi.advanceTimersByTime(850);
    expect(sent.map((s) => s.text)).toEqual(["bye", "psst"]);
    expect(log).toEqual(["bye notSent", "typed early notSent", "psst sending"]);
    expect(bubble).toBeNull();
  });

  it("does not say a line after a long time", () => {
    chat.say(line("one"));
    connected = false;
    vi.advanceTimersByTime(61_000);
    comeBack("hub", 0);
    expect(log).toEqual(["one notSent", "typed early sending"]);
  });

  it("goes back to the old way with a server that does not answer lines", () => {
    chat.reconnecting();
    chat.entered("hub", undefined);
    chat.say(line("one"));
    expect(sent.at(-1)).toEqual({ text: "one", seq: undefined });
    expect(log).toEqual([]);
  });
});

describe("own chat and a room change on the same connection", () => {
  it("waits for the line on its way and gives up the one still waiting", () => {
    chat.say(line("one"));
    chat.say(line("two"));
    chat.entered("home", 0);
    expect(log).toEqual(["two notSent", "one sending"]);
    serverSays("one");
    vi.advanceTimersByTime(5000);
    expect(sent.map((s) => s.text)).toEqual(["one"]);
  });
});
