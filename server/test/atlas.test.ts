import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import { Atlas, ATLAS_LIMITS, type AtlasHost, type AtlasMessage, type AtlasSource } from "../src/connected/atlas.js";

const ANNA = "NQ07 ANNA0000000000000000000000000001";
const BEN = "NQ07 BEN00000000000000000000000000002";

const source = (id: string, more: Partial<AtlasSource> = {}): AtlasSource => ({
  id, name: id, kind: "player", ownerAddress: null, ownerName: "", width: 10, depth: 10,
  hueDeg: null, neutral: null, likes: 0, preview: true, ...more,
});

function world(db = new Database(":memory:")) {
  const w = {
    now: 1_000_000,
    closed: new Set<string>(),
    rooms: [source("hub", { kind: "core" }), source("a"), source("b")],
    gone: new Set<string>(),
    closedTo: new Map<string, string>(),
    links: new Map<string, string[]>(),
    people: new Map<string, number>(),
    at: new Map<string, string>([[ANNA, "hub"], [BEN, "a"]]),
    session: 1,
    earlier: new Set<string>(),
    counts: { rooms: 0, links: 0, players: 0 },
    sent: [] as Array<{ to: string; msg: AtlasMessage }>,
  };
  const host: AtlasHost = {
    now: () => w.now,
    open: (address) => !w.closed.has(address),
    rooms: () => (w.counts.rooms++, w.rooms),
    isListed: (id) => w.rooms.some((r) => r.id === id),
    mayFind: (id, address) => w.closedTo.get(id) !== address,
    exists: (id) => !w.gone.has(id),
    linksFrom: (id) => (w.counts.links++, w.links.get(id) ?? []),
    players: (id) => (w.counts.players++, w.people.get(id) ?? 0),
    activities: () => [],
    wasIn: (address, id) => w.earlier.has(`${address}|${id}`),
    whereIs: (address) => (w.at.has(address) ? { roomId: w.at.get(address)!, session: w.session } : null),
    send: (to, msg) => void w.sent.push({ to, msg }),
  };
  const atlas = new Atlas(db, host);
  const last = (to = ANNA) => w.sent.filter((s) => s.to === to).at(-1)?.msg;
  const full = (to = ANNA) => {
    const m = w.sent.filter((s) => s.to === to && s.msg.type === "atlas").at(-1)?.msg;
    assert.equal(m?.type, "atlas");
    return m as Extract<AtlasMessage, { type: "atlas" }>;
  };
  return { w, atlas, db, last, full };
}

test("a room that is not listed leaves no trace: not as a link, a crowd or the place you are", (t) => {
  const { w, atlas, full, last } = world();
  t.after(() => atlas.stop());
  w.links.set("a", ["secret", "b", "b", "a"]);
  w.people.set("secret", 5).set("a", 1);
  w.at.set(ANNA, "secret");
  atlas.entered(ANNA, "secret");
  atlas.handle(ANNA, { type: "atlasOpen" });
  assert.doesNotMatch(JSON.stringify(w.sent), /secret/);
  assert.equal(full().here, null);
  assert.deepEqual(full().rooms.find((r) => r.id === "a")!.links, ["b"]);
  assert.deepEqual(full().live, [{ id: "a", players: 1, activities: [] }]);
  w.now += 5_000;
  atlas.handle(ANNA, { type: "atlasSave", roomId: "secret", saved: true });
  assert.deepEqual(last(), { type: "atlasSaved", roomId: "secret", saved: false, ok: false, reason: "gone" });
});

test("a listed room that is closed to one wallet is only hidden from that wallet", (t) => {
  const { w, atlas, full } = world();
  t.after(() => atlas.stop());
  w.links.set("a", ["b"]);
  w.closedTo.set("b", ANNA);
  w.people.set("b", 3);
  for (const who of [ANNA, BEN]) atlas.handle(who, { type: "atlasOpen" });
  assert.doesNotMatch(JSON.stringify(full(ANNA)), /"b"/);
  assert.deepEqual(full(BEN).rooms.find((r) => r.id === "a")!.links, ["b"]);
  w.people.set("b", 4);
  w.now += ATLAS_LIMITS.liveMs;
  w.sent.length = 0;
  atlas.tick();
  assert.deepEqual(w.sent.map((s) => s.to), [BEN]);
});

test("islands keep their place, also after a restart, and a deleted room frees its own", (t) => {
  const first = world();
  first.atlas.handle(ANNA, { type: "atlasOpen" });
  const slots = (m: Extract<AtlasMessage, { type: "atlas" }>) => Object.fromEntries(m.rooms.map((r) => [r.id, r.slot]));
  assert.deepEqual(slots(first.full()), { hub: null, a: 0, b: 1 });
  first.atlas.stop();
  const second = world(first.db);
  t.after(() => second.atlas.stop());
  second.w.gone.add("a");
  second.w.rooms = [source("new"), source("b"), source("hub", { kind: "core" })];
  second.atlas.handle(ANNA, { type: "atlasOpen" });
  assert.deepEqual(slots(second.full()), { new: 0, b: 1, hub: null });
});

test("visits and bookmarks belong to a wallet and survive a restart", (t) => {
  const first = world();
  first.w.earlier.add(`${ANNA}|b`);
  first.atlas.entered(ANNA, "a");
  first.atlas.handle(ANNA, { type: "atlasOpen" });
  first.atlas.handle(ANNA, { type: "atlasSave", roomId: "b", saved: true });
  assert.deepEqual(first.full().visited.sort(), ["a", "b"]);
  first.atlas.stop();
  const second = world(first.db);
  t.after(() => second.atlas.stop());
  second.atlas.handle(ANNA.replace(/ /g, ""), { type: "atlasOpen" });
  second.w.at.set(ANNA.replace(/ /g, ""), "hub");
  second.atlas.handle(ANNA.replace(/ /g, ""), { type: "atlasOpen" });
  const mine = second.full(ANNA.replace(/ /g, ""));
  assert.deepEqual([mine.visited.sort(), mine.saved], [["a", "b"], ["b"]]);
  second.atlas.handle(BEN, { type: "atlasOpen" });
  assert.deepEqual([second.full(BEN).visited, second.full(BEN).saved], [[], []]);
});

test("guests may look but not save", (t) => {
  const { w, atlas, full, last, db } = world();
  t.after(() => atlas.stop());
  w.at.set("guest:1", "lounge");
  atlas.entered("guest:1", "a");
  atlas.handle("guest:1", { type: "atlasOpen" });
  assert.equal(full("guest:1").guest, true);
  atlas.handle("guest:1", { type: "atlasSave", roomId: "a", saved: true });
  assert.equal((last("guest:1") as { reason?: string }).reason, "guest");
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM atlas_visits").get() as { n: number }).n, 0);
});

test("only building makes a room newly built, and it is written down once a minute", (t) => {
  const { w, atlas, full, db } = world();
  t.after(() => atlas.stop());
  atlas.roomSaved("a", "claim");
  atlas.roomSaved("b", "placeBlock");
  const written = () => (db.prepare("SELECT built_at AS at FROM atlas_rooms WHERE room_id = 'b'").get() as { at: number }).at;
  const start = written();
  w.now += 10_000;
  atlas.roomSaved("b", "floor");
  assert.equal(written(), start);
  atlas.handle(ANNA, { type: "atlasOpen" });
  const built = Object.fromEntries(full().rooms.map((r) => [r.id, r.builtAt]));
  assert.deepEqual(built, { hub: null, a: null, b: w.now });
  w.now += ATLAS_LIMITS.builtWriteMs;
  atlas.roomSaved("b", "floor");
  assert.equal(written(), w.now);
});

test("the server does nothing for nobody, one pass for many, and says nothing twice", () => {
  const { w, atlas } = world();
  atlas.entered(ANNA, "a");
  assert.equal(w.counts.rooms, 0);
  for (let i = 0; i < 20; i++) atlas.handle(ANNA, { type: "atlasOpen" });
  assert.equal(w.sent.length, 1);
  atlas.handle(BEN, { type: "atlasOpen" });
  w.now += ATLAS_LIMITS.liveMs;
  atlas.tick();
  w.sent.length = 0;
  const { rooms, links, players } = w.counts;
  w.now += ATLAS_LIMITS.liveMs;
  atlas.tick();
  assert.equal(w.sent.length, 0);
  assert.deepEqual(w.counts, { rooms, links, players: players + 3 });
  w.now += ATLAS_LIMITS.roomsMs;
  atlas.tick();
  assert.equal(w.counts.links, links, "links are only looked up again after a change");
  atlas.handle(ANNA, { type: "atlasClose" });
  w.session = 2;
  atlas.tick();
  w.people.set("a", 9);
  w.now += ATLAS_LIMITS.liveMs;
  atlas.tick();
  assert.equal(w.sent.length, 0, "closed, or connected again: nobody is watching any more");
});

test("everybody with the map open hears about a new room, whoever caused the look", (t) => {
  const { w, atlas, full } = world();
  t.after(() => atlas.stop());
  atlas.handle(ANNA, { type: "atlasOpen" });
  w.rooms = [...w.rooms, source("c")];
  w.now += ATLAS_LIMITS.roomsMs;
  atlas.handle(BEN, { type: "atlasOpen" });
  atlas.tick();
  assert.ok(full(ANNA).rooms.some((r) => r.id === "c"));
});

test("making a room private removes it before the next map opens", (t) => {
  const { w, atlas, full } = world();
  t.after(() => atlas.stop());
  w.links.set("a", ["b"]);
  atlas.handle(ANNA, { type: "atlasOpen" });
  assert.ok(full().rooms.some(r => r.id === "b"));
  w.rooms = w.rooms.filter(r => r.id !== "b");
  atlas.catalogChanged();
  atlas.handle(BEN, { type: "atlasOpen" });
  assert.doesNotMatch(JSON.stringify(full(BEN)), /"b"/);
  atlas.tick();
  assert.doesNotMatch(JSON.stringify(full(ANNA)), /"b"/);
});

test("players the map is closed to get no answer, and nothing is written down about them", (t) => {
  const { w, atlas, db, full } = world();
  t.after(() => atlas.stop());
  const visits = () => (db.prepare("SELECT count(*) AS n FROM atlas_visits").get() as { n: number }).n;
  w.closed.add(ANNA);
  atlas.entered(ANNA, "a");
  atlas.handle(ANNA, { type: "atlasOpen" });
  atlas.handle(ANNA, { type: "atlasSave", roomId: "a", saved: true });
  assert.deepEqual([w.sent.length, visits()], [0, 0]);

  // Opened: the way it is now, also where a room changed while nobody listened.
  atlas.handle(BEN, { type: "atlasOpen" });
  assert.deepEqual(full(BEN).rooms.find((r) => r.id === "a")!.links, []);
  w.links.set("a", ["b"]);
  w.closed.clear();
  atlas.accessChanged();
  atlas.handle(ANNA, { type: "atlasOpen" });
  assert.deepEqual(full().rooms.find((r) => r.id === "a")!.links, ["b"]);

  // Closed while they look: no more news.
  w.closed.add(ANNA);
  atlas.accessChanged();
  w.sent.length = 0;
  w.people.set("b", 4);
  w.now += 60_000;
  atlas.tick();
  assert.deepEqual([...new Set(w.sent.map((s) => s.to))], [BEN]);
});
