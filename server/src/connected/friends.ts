/**
 * Friends and parties. Friends are kept in the database; parties only live in memory and end with
 * the last member. Nobody is ever moved by somebody else: a party call is a question, and going
 * is a message of the player's own (`friendsTravel`), checked like any other room change.
 */
import { randomUUID } from "node:crypto";
import { Address } from "@nimiq/core";
import type { OnlinePlayerWire } from "../onlinePlayers.js";
import { formatWalletAddressGrouped } from "../walletAddresses.js";
import {
  addRequest,
  ARRIVAL_ALERTS,
  AVAILABILITIES,
  clearDecline,
  countLinks,
  decline,
  deleteRequest,
  friendKey,
  hasRequest,
  isDeclined,
  isFavourite,
  link,
  linked,
  linksOf,
  requestsFrom,
  requestsTo,
  saveSettings,
  setFavourite,
  settingsOf,
  unlink,
  type FriendsSettings,
} from "./friendsStore.js";

export const MAX_FRIENDS = 200;
export const MAX_REQUESTS_OUT = 20;
export const MAX_REQUESTS_IN = 100;
export const MAX_REQUESTS_PER_HOUR = 20;
export const MAX_PARTY = 8;
export const MAX_INVITES_IN = 5;
export const INVITE_MS = 2 * 60_000;
export const MEET_MS = 60_000;
/** A lost connection keeps its place in the party for this long. */
export const PARTY_GRACE_MS = 2 * 60_000;
/** Somebody who was away for less than this did not "arrive". */
export const ARRIVAL_AWAY_MS = 5 * 60_000;
const ARRIVAL_REST_MS = 10 * 60_000;
/** After a restart everybody reconnects at once. */
const STARTUP_QUIET_MS = 2 * 60_000;
const INVITE_REST_MS = 60_000;
const MEET_REST_MS = 20_000;
const HOUR_MS = 60 * 60_000;
const MAX_PEOPLE = 100;
/** Messages one player may send in a row, and how fast they come back. */
const BURST = 12;
const REFILL_PER_MS = 2 / 1000;

export type PersonWire = { address: string; name: string };
export type FriendWire = PersonWire & {
  favourite: boolean;
  status: "online" | "busy" | "offline";
  /** Public room they are in and may be visited; null for everything else. */
  place: string | null;
  here: boolean;
  canGo: boolean;
  /** The game of the Experience Hall they are in, when this player can come to it. `waits`: for others to play with. */
  game?: string;
  waits?: true;
};
export type OnlinePersonWire = PersonWire & {
  place: string | null;
  here: boolean;
};
export type PartyMemberWire = PersonWire & { leader: boolean; online: boolean; here: boolean };
export type PartyWire = {
  leader: string;
  members: PartyMemberWire[];
  /** Asked and not answered yet. */
  invited: PersonWire[];
  /** Public room the leader is in; null when it cannot be shared or visited. */
  place: string | null;
  destination: string;
  canTravel: boolean;
};
export type PartyInviteWire = { id: string; from: PersonWire; size: number; expiresInMs: number };

/** Every message this feature sends. Mirrored in `client/src/connected/friends.ts`. */
export type FriendsMessage =
  | {
      type: "friendsState";
      friends: FriendWire[];
      incoming: PersonWire[];
      outgoing: PersonWire[];
      settings: FriendsSettings;
      party: PartyWire | null;
      invites: PartyInviteWire[];
    }
  | { type: "friendsPeople"; people: OnlinePersonWire[] }
  /** `key` is a Message Catalog key. */
  | { type: "friendsNotice"; key: string; tone: "ok" | "warn"; name?: string }
  | { type: "friendsRequest"; from: PersonWire }
  | { type: "friendsArrival"; friend: PersonWire }
  | { type: "friendsMeet"; leader: PersonWire; place: string; destination: string; expiresInMs: number };

export type FriendsPresence = { address: string; displayName: string; roomId: string };

export type FriendsHost = {
  /** Friends are open to this player (`access.ts`). */
  open(wallet: string): boolean;
  /** Real players, without stream observers and hidden admins. */
  online(): readonly FriendsPresence[];
  nameOf(wallet: string): string;
  /** Name of a room anybody may walk into and `viewer` may follow a player into, else null. */
  publicRoomName(roomId: string, viewer: string): string | null;
  /** Also true for a hidden admin, who does get their own list. */
  connected(wallet: string): boolean;
  /** `by` blocked `who` (`playerBlocks.ts`). The blocked one must not be able to tell. */
  blocked(by: string, who: string): boolean;
  send(wallet: string, msg: FriendsMessage): void;
  /** The game of the Experience Hall that `wallet` is in and `viewer` may come to. */
  gameOf?(wallet: string, viewer: string): { id: string; waits: boolean } | null;
  now?(): number;
};

type Member = { joinedAt: number; awaySince: number | null };
type Party = { id: string; destination: string; leader: string; members: Map<string, Member> };
type Invite = { id: string; party: Party; from: string; to: string; expiresAt: number };
type Online = Map<string, FriendsPresence>;

/** For other features, e.g. homes open to friends. Takes addresses in any form; guests have no friends. */
export function areFriends(a: string, b: string): boolean {
  const x = friendKey(a);
  const y = friendKey(b);
  return x !== "" && y !== "" && x !== y && linked(x, y);
}

function realWallet(key: string): boolean {
  try {
    Address.fromUserFriendlyAddress(key);
    return true;
  } catch {
    return false;
  }
}

export function createFriendsService(host: FriendsHost) {
  const now = (): number => host.now?.() ?? Date.now();
  const startedAt = now();
  const partyOf = new Map<string, Party>();
  const invites = new Map<string, Invite>();
  const lastAway = new Map<string, number>();
  /** Things that may not happen again before a time. */
  const rests = new Map<string, number>();
  const buckets = new Map<string, { left: number; at: number }>();
  const asked = new Map<string, number[]>();

  const person = (wallet: string): PersonWire => ({ address: formatWalletAddressGrouped(wallet), name: host.nameOf(wallet) });

  function onlineNow(): Online {
    const out: Online = new Map();
    for (const p of host.online()) {
      const key = friendKey(p.address);
      if (key) out.set(key, p);
    }
    return out;
  }

  function resting(key: string): boolean {
    return (rests.get(key) ?? 0) > now();
  }

  /** True once per `ms`. */
  function once(key: string, ms: number): boolean {
    if (resting(key)) return false;
    rests.set(key, now() + ms);
    return true;
  }

  function spend(wallet: string): boolean {
    const t = now();
    const b = buckets.get(wallet) ?? { left: BURST, at: t };
    b.left = Math.min(BURST, b.left + Math.max(0, t - b.at) * REFILL_PER_MS);
    b.at = t;
    buckets.set(wallet, b);
    if (b.left < 1) return false;
    b.left -= 1;
    return true;
  }

  function notice(wallet: string, key: string, tone: "ok" | "warn" = "warn", about?: string): void {
    if (host.open(wallet)) host.send(wallet, { type: "friendsNotice", key: `friends.notice.${key}`, tone, ...(about ? { name: host.nameOf(about) } : {}) });
  }

  // Who may see and visit whom.

  function seesOnline(target: string, viewer: string): boolean {
    if (target === viewer) return true;
    const { availability } = settingsOf(target);
    return availability === "friends" ? linked(target, viewer) : availability !== "hidden";
  }

  function mayVisitKey(target: string, viewer: string): boolean {
    if (target === viewer) return true;
    const { availability } = settingsOf(target);
    return availability === "open" || (availability === "friends" && linked(target, viewer));
  }

  const keptApart = (a: string, b: string): boolean => host.blocked(a, b) || host.blocked(b, a);

  /** For games: may `viewer` ask them, only see them, or neither? Then they look like somebody who is not there. */
  function between(viewerAddress: string, targetAddress: string): "ask" | "see" | null {
    const viewer = friendKey(viewerAddress);
    const target = friendKey(targetAddress);
    // Guests have no settings, and nobody has blocked them.
    if (!viewer || !target) return "ask";
    if (keptApart(viewer, target)) return null;
    if (mayVisitKey(target, viewer)) return "ask";
    return seesOnline(target, viewer) ? "see" : null;
  }

  /** Friends who are here now, and whoever is in the same party, by the address they are connected with. */
  function company(address: string): string[] {
    const me = friendKey(address);
    if (!me || !host.open(me)) return [];
    const all = new Set([...linksOf(me).map((l) => l.friend), ...(partyOf.get(me)?.members.keys() ?? [])]);
    all.delete(me);
    if (!all.size) return [];
    const online = onlineNow();
    return [...all].flatMap((w) => (online.has(w) && host.open(w) ? [online.get(w)!.address] : []));
  }

  /** `hidden` must look the same as somebody who is not there. */
  function visitProblem(targetAddress: string, viewerAddress: string): "hidden" | "closed" | null {
    const target = friendKey(targetAddress);
    if (!target) return null;
    const viewer = friendKey(viewerAddress);
    if (mayVisitKey(target, viewer)) return null;
    return seesOnline(target, viewer) ? "closed" : "hidden";
  }

  /** The Online menu, without the players who hide from this viewer and without a way to those who are closed. */
  function screenOnline(viewer: string, rows: readonly OnlinePlayerWire[]): OnlinePlayerWire[] {
    return rows
      .flatMap((row) => {
        const problem = row.self || !row.address ? null : visitProblem(row.address, viewer);
        if (!problem) return [row];
        // In the same room they are plain to see.
        if (row.here) return [{ ...row, canJoin: false }];
        return problem === "hidden" ? [] : [{ ...row, roomName: null, canJoin: false }];
      })
      .sort((a, b) => Number(b.self) - Number(a.self) || Number(b.canJoin) - Number(a.canJoin) || Number(b.here) - Number(a.here));
  }

  // What a player gets to see.

  /** Asked for many friends at once, and most of them stand in a few rooms. */
  function placesFor(viewer: string): (roomId: string) => string | null {
    const known = new Map<string, string | null>();
    return (roomId) => {
      let name = known.get(roomId);
      if (name === undefined) known.set(roomId, (name = host.publicRoomName(roomId, viewer)));
      return name;
    };
  }

  function friendRow(viewer: string, friend: string, favourite: boolean, online: Online, placeOf: (roomId: string) => string | null): FriendWire {
    const at = host.open(friend) ? online.get(friend) : undefined;
    const here = at !== undefined && at.roomId === online.get(viewer)?.roomId;
    if (!at || (!here && !seesOnline(friend, viewer))) {
      return { ...person(friend), favourite, status: "offline", place: null, here: false, canGo: false };
    }
    // Blocked, either way: like somebody in a private room.
    const visits = mayVisitKey(friend, viewer) && !keptApart(friend, viewer);
    const place = visits ? placeOf(at.roomId) : null;
    const game = visits && !here ? host.gameOf?.(at.address, online.get(viewer)?.address ?? viewer) : null;
    return {
      ...person(friend),
      favourite,
      status: settingsOf(friend).availability === "busy" ? "busy" : "online",
      place,
      here,
      canGo: place !== null && !here,
      ...(game ? { game: game.id, ...(game.waits ? { waits: true as const } : {}) } : {}),
    };
  }

  /** Where the leader can be met, for one member. */
  function meetingPlace(party: Party, viewer: string, online: Online): string | null {
    const at = online.get(party.leader);
    if (!at) return null;
    const { availability } = settingsOf(party.leader);
    if (availability === "busy" || availability === "hidden" || keptApart(party.leader, viewer)) return null;
    return host.publicRoomName(at.roomId, viewer);
  }

  function partyWire(party: Party, viewer: string, online: Online): PartyWire {
    const myRoom = online.get(viewer)?.roomId;
    const members = [...party.members.keys()].map((w) => {
      const at = online.get(w);
      return { ...person(w), leader: w === party.leader, online: at !== undefined, here: at !== undefined && at.roomId === myRoom };
    });
    const place = meetingPlace(party, viewer, online);
    return {
      leader: formatWalletAddressGrouped(party.leader),
      members,
      invited: [...invites.values()].filter((i) => i.party === party && i.expiresAt > now()).map((i) => person(i.to)),
      place,
      destination: place === null ? "" : party.destination,
      canTravel: place !== null && viewer !== party.leader && online.get(party.leader)?.roomId !== myRoom,
    };
  }

  const inviteWire = (i: Invite): PartyInviteWire => ({
    id: i.id,
    from: person(i.from),
    size: i.party.members.size,
    expiresInMs: Math.max(0, i.expiresAt - now()),
  });

  function sendState(wallet: string, online: Online = onlineNow()): void {
    if (!host.open(wallet)) return;
    const placeOf = placesFor(wallet);
    const party = partyOf.get(wallet);
    const rank = (f: FriendWire): number => (f.status === "offline" ? 2 : 0) + (f.favourite ? 0 : 1);
    host.send(wallet, {
      type: "friendsState",
      friends: linksOf(wallet)
        .map((l) => friendRow(wallet, l.friend, l.favourite, online, placeOf))
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
      incoming: requestsTo(wallet, now()).filter((from) => !host.blocked(wallet, from)).map(person),
      outgoing: requestsFrom(wallet, now()).map(person),
      settings: settingsOf(wallet),
      party: party ? partyWire(party, wallet, online) : null,
      invites: [...invites.values()].filter((i) => i.to === wallet && i.expiresAt > now()).map(inviteWire),
    });
  }

  function sendStateTo(wallets: Iterable<string>): void {
    const online = onlineNow();
    for (const w of new Set(wallets)) if (host.connected(w)) sendState(w, online);
  }

  function sendPeople(wallet: string): void {
    const online = onlineNow();
    const placeOf = placesFor(wallet);
    const myRoom = online.get(wallet)?.roomId;
    const people: OnlinePersonWire[] = [];
    for (const [key, at] of online) {
      const here = at.roomId === myRoom;
      if (key === wallet || !host.open(key) || (!here && !seesOnline(key, wallet))) continue;
      people.push({
        address: formatWalletAddressGrouped(key),
        name: at.displayName,
        here,
        place: mayVisitKey(key, wallet) && !keptApart(key, wallet) ? placeOf(at.roomId) : null,
      });
    }
    people.sort((a, b) => Number(b.here) - Number(a.here) || a.name.localeCompare(b.name));
    host.send(wallet, { type: "friendsPeople", people: people.slice(0, MAX_PEOPLE) });
  }

  // Friends.

  function befriend(me: string, other: string): void {
    if (countLinks(me) >= MAX_FRIENDS) return notice(me, "full");
    if (countLinks(other) >= MAX_FRIENDS) return notice(me, "cannotAsk");
    link(me, other, now());
    notice(me, "nowFriends", "ok", other);
    if (onlineNow().has(other)) notice(other, "nowFriends", "ok", me);
    sendStateTo([me, other]);
  }

  function add(me: string, other: string): void {
    if (!other) return notice(me, "badAddress");
    if (other === me) return notice(me, "self");
    if (linked(me, other)) return notice(me, "already", "warn", other);
    if (host.blocked(me, other)) return notice(me, "cannotAsk");
    const t = now();
    // They had asked already: this is a yes.
    if (hasRequest(other, me, t) && !host.blocked(other, me)) return befriend(me, other);
    if (hasRequest(me, other, t)) return notice(me, "asked", "warn", other);
    const online = onlineNow().has(other);
    if (!online && !realWallet(other)) return notice(me, "badAddress");
    if (countLinks(me) >= MAX_FRIENDS) return notice(me, "full");
    if (requestsFrom(me, t).length >= MAX_REQUESTS_OUT) return notice(me, "tooManyRequests");
    const recent = (asked.get(me) ?? []).filter((at) => at > t - HOUR_MS);
    if (recent.length >= MAX_REQUESTS_PER_HOUR) return notice(me, "slow");
    // One answer for every no, so nobody learns which it was.
    if (host.blocked(other, me) || !host.open(other) || !settingsOf(other).requests || isDeclined(me, other, t) || requestsTo(other, t).length >= MAX_REQUESTS_IN) {
      return notice(me, "cannotAsk");
    }
    asked.set(me, [...recent, t]);
    addRequest(me, other, t);
    clearDecline(other, me);
    notice(me, "requestSent", "ok", other);
    sendStateTo([me, other]);
    // Asking, taking it back and asking again must not ring every time.
    if (online && settingsOf(other).availability !== "busy" && once(`ask:${me}:${other}`, HOUR_MS)) {
      host.send(other, { type: "friendsRequest", from: person(me) });
    }
  }

  function remove(me: string, other: string): void {
    if (!unlink(me, other)) return;
    decline(other, me, now());
    for (const i of [...invites.values()]) {
      if ((i.from === me && i.to === other) || (i.from === other && i.to === me)) dropInvite(i);
    }
    sendStateTo([me, other]);
  }

  function changeSettings(me: string, msg: Record<string, unknown>): void {
    const s = settingsOf(me);
    const availability = AVAILABILITIES.find((v) => v === msg.availability);
    const arrivals = ARRIVAL_ALERTS.find((v) => v === msg.arrivals);
    saveSettings(me, {
      availability: availability ?? s.availability,
      requests: typeof msg.requests === "boolean" ? msg.requests : s.requests,
      arrivals: arrivals ?? s.arrivals,
    });
    sendStateTo([me, ...(partyOf.get(me)?.members.keys() ?? [])]);
  }

  // Parties.

  const pendingIn = (party: Party): Invite[] => [...invites.values()].filter((i) => i.party === party);

  /** Everybody who has to hear about a change in this party. */
  const audience = (party: Party): string[] => [...party.members.keys(), ...pendingIn(party).map((i) => i.to)];

  function dropInvite(i: Invite): void {
    if (!invites.delete(i.id)) return;
    const told = [i.to, ...i.party.members.keys()];
    settle(i.party);
    sendStateTo(told);
  }

  /** A party of one with nobody asked is over, and a party always has a leader. */
  function settle(party: Party): void {
    if (party.members.size === 0 || (party.members.size === 1 && pendingIn(party).length === 0)) {
      for (const w of party.members.keys()) if (partyOf.get(w) === party) partyOf.delete(w);
      party.members.clear();
      for (const i of pendingIn(party)) invites.delete(i.id);
      return;
    }
    if (party.members.has(party.leader)) return;
    const next = [...party.members].sort(
      ([, a], [, b]) => Number(a.awaySince !== null) - Number(b.awaySince !== null) || a.joinedAt - b.joinedAt
    )[0]!;
    party.leader = next[0];
    party.destination = randomUUID();
  }

  function leaveParty(wallet: string): void {
    const party = partyOf.get(wallet);
    if (!party) return;
    const told = [wallet, ...audience(party)];
    party.members.delete(wallet);
    partyOf.delete(wallet);
    for (const i of pendingIn(party)) if (i.from === wallet) invites.delete(i.id);
    settle(party);
    sendStateTo(told);
  }

  function invite(me: string, other: string): void {
    if (!other || other === me || !linked(me, other)) return notice(me, "friendsOnly");
    const online = onlineNow();
    // A hidden admin must not show up through a party.
    if (!online.has(me)) return notice(me, "unavailable");
    const mine = partyOf.get(me);
    if (mine && mine.leader !== me) return notice(me, "leaderOnly");
    if (mine?.members.has(other)) return notice(me, "inParty", "warn", other);
    const { availability } = settingsOf(other);
    if (!online.has(other) || !host.open(other) || availability === "hidden") return notice(me, "offline", "warn", other);
    if (availability === "busy" || keptApart(me, other)) return notice(me, "busy", "warn", other);
    if (mine && pendingIn(mine).some((i) => i.to === other)) return notice(me, "invited", "warn", other);
    if (mine && mine.members.size + pendingIn(mine).length >= MAX_PARTY) return notice(me, "partyFull");
    if ([...invites.values()].filter((i) => i.to === other).length >= MAX_INVITES_IN) return notice(me, "busy", "warn", other);
    if (!once(`invite:${me}:${other}`, INVITE_REST_MS)) return notice(me, "slow");
    let party = mine;
    if (!party) {
      party = { id: randomUUID(), destination: randomUUID(), leader: me, members: new Map([[me, { joinedAt: now(), awaySince: null }]]) };
      partyOf.set(me, party);
    }
    const i: Invite = { id: randomUUID(), party, from: me, to: other, expiresAt: now() + INVITE_MS };
    invites.set(i.id, i);
    notice(me, "inviteSent", "ok", other);
    // Their client asks them as soon as it sees the invite in here.
    sendStateTo([other, ...party.members.keys()]);
  }

  function answerInvite(me: string, id: unknown, yes: boolean): void {
    const i = typeof id === "string" ? invites.get(id) : undefined;
    if (!i || i.to !== me || i.expiresAt <= now()) {
      if (yes) notice(me, "inviteGone");
      return sendStateTo([me]);
    }
    if (!yes) return dropInvite(i);
    if (!onlineNow().has(me)) return notice(me, "unavailable");
    if (!linked(me, i.from) || !i.party.members.has(i.from)) {
      notice(me, "inviteGone");
      return dropInvite(i);
    }
    if (i.party.members.size >= MAX_PARTY) return notice(me, "partyFull");
    invites.delete(i.id);
    leaveParty(me);
    i.party.members.set(me, { joinedAt: now(), awaySince: null });
    partyOf.set(me, i.party);
    for (const w of i.party.members.keys()) if (w !== me) notice(w, "joined", "ok", me);
    sendStateTo(audience(i.party));
  }

  function kick(me: string, other: string): void {
    const party = partyOf.get(me);
    if (!party || party.leader !== me || other === me || !party.members.has(other)) return;
    leaveParty(other);
    if (onlineNow().has(other)) notice(other, "kicked");
  }

  /** The leader asks the others to come. Each of them decides, and nothing happens without an answer. */
  function meet(me: string): void {
    const party = partyOf.get(me);
    if (!party || party.leader !== me) return notice(me, "leaderOnly");
    const online = onlineNow();
    if (meetingPlace(party, me, online) === null) return notice(me, "notPublic");
    if (resting(`meet:${party.id}`)) return notice(me, "slow");
    const room = online.get(me)!.roomId;
    let sent = 0;
    for (const w of party.members.keys()) {
      const at = online.get(w);
      if (w === me || !at || at.roomId === room || settingsOf(w).availability === "busy" || keptApart(w, me)) continue;
      const place = meetingPlace(party, w, online);
      if (place === null) continue;
      host.send(w, { type: "friendsMeet", leader: person(me), place, destination: party.destination, expiresInMs: MEET_MS });
      sent += 1;
    }
    if (sent === 0) return notice(me, "nobodyToCall");
    once(`meet:${party.id}`, MEET_REST_MS);
    notice(me, "called", "ok");
  }

  /**
   * A member goes to their leader, now. `place` is the room name they said yes to: if the leader went
   * on meanwhile, they are asked again instead of ending up somewhere else. Returns the leader's
   * address as connected; the caller does all the usual checks of a room change.
   */
  function travel(address: string, place: unknown, destination?: unknown): string | null {
    const me = friendKey(address);
    if (!me || !host.open(me)) return null;
    const no = (key: string): null => {
      notice(me, key);
      sendState(me);
      return null;
    };
    if (!spend(me)) return no("slow");
    const party = partyOf.get(me);
    if (!party) return no("noParty");
    if (party.leader === me) return null;
    const online = onlineNow();
    const at = meetingPlace(party, me, online);
    if (at === null) return no("cannotMeet");
    if (at !== place || party.destination !== destination) return no("leaderMoved");
    return online.get(party.leader)!.address;
  }

  // Coming and going.

  function connected(address: string): void {
    const me = friendKey(address);
    if (!me) return;
    const online = onlineNow();
    const party = partyOf.get(me);
    const member = party?.members.get(me);
    if (party && member && online.has(me)) {
      member.awaySince = null;
      sendStateTo(audience(party));
    }
    sendState(me, online);
    const t = now();
    const away = lastAway.get(me);
    lastAway.delete(me);
    if (!online.has(me) || !host.open(me) || t - startedAt < STARTUP_QUIET_MS) return;
    if (away !== undefined && t - away < ARRIVAL_AWAY_MS) return;
    const { availability } = settingsOf(me);
    if (availability === "hidden" || availability === "busy" || !once(`arrive:${me}`, ARRIVAL_REST_MS)) return;
    for (const { friend } of linksOf(me)) {
      if (!online.has(friend) || !host.open(friend) || keptApart(friend, me)) continue;
      const theirs = settingsOf(friend);
      if (theirs.availability === "busy" || theirs.arrivals === "off") continue;
      if (theirs.arrivals === "favourites" && !isFavourite(friend, me)) continue;
      host.send(friend, { type: "friendsArrival", friend: person(me) });
    }
  }

  /** Also for an admin who becomes invisible. */
  function disconnected(address: string): void {
    const me = friendKey(address);
    if (!me) return;
    lastAway.set(me, now());
    const party = partyOf.get(me);
    const member = party?.members.get(me);
    if (!party || !member) return;
    if (party.leader === me) party.destination = randomUUID();
    member.awaySince = now();
    sendStateTo(audience(party));
  }

  function moved(address: string): void {
    const me = friendKey(address);
    const party = partyOf.get(me);
    // Two public rooms can share a name. Bind every offer to this stay, without sending a room id.
    if (party?.leader === me) party.destination = randomUUID();
    if (party) sendStateTo(party.members.keys());
  }

  /** Friends were opened or closed for some players (`access.ts`): nobody stays in a party without them. */
  function accessChanged(): void {
    for (const i of [...invites.values()]) if (!host.open(i.to) || !host.open(i.from)) dropInvite(i);
    for (const wallet of [...partyOf.keys()]) if (!host.open(wallet)) leaveParty(wallet);
  }

  function sweep(): void {
    const t = now();
    for (const i of [...invites.values()]) if (i.expiresAt <= t) dropInvite(i);
    for (const [wallet, party] of [...partyOf]) {
      const away = party.members.get(wallet)?.awaySince ?? null;
      if (away !== null && t - away >= PARTY_GRACE_MS) leaveParty(wallet);
    }
    for (const [k, until] of rests) if (until <= t) rests.delete(k);
    for (const [k, at] of lastAway) if (t - at >= ARRIVAL_AWAY_MS) lastAway.delete(k);
    for (const [k, b] of buckets) if (t - b.at > 60_000) buckets.delete(k);
    for (const [k, times] of asked) if (times.every((at) => at <= t - HOUR_MS)) asked.delete(k);
  }

  /** One message of a player. False when it is none of ours. `friendsTravel` goes through {@link travel}. */
  function handle(address: string, msg: Record<string, unknown>): boolean {
    if (typeof msg.type !== "string" || !msg.type.startsWith("friends")) return false;
    const me = friendKey(address);
    if (!me || !host.open(me)) return true;
    if (!spend(me)) {
      if (msg.type !== "friendsList" && msg.type !== "friendsPeople" && once(`slow:${me}`, 3000)) notice(me, "slow");
      return true;
    }
    const other = friendKey(msg.address);
    switch (msg.type) {
      case "friendsList":
        sendState(me);
        break;
      case "friendsPeople":
        sendPeople(me);
        break;
      case "friendsAdd":
        add(me, other);
        break;
      case "friendsAccept":
        if (hasRequest(other, me, now()) && !keptApart(me, other)) befriend(me, other);
        else sendState(me);
        break;
      case "friendsDecline":
        if (deleteRequest(other, me)) decline(other, me, now());
        sendStateTo([me, other]);
        break;
      case "friendsCancel":
        deleteRequest(me, other);
        sendStateTo([me, other]);
        break;
      case "friendsRemove":
        remove(me, other);
        break;
      case "friendsFavourite":
        setFavourite(me, other, msg.on === true);
        sendState(me);
        break;
      case "friendsSettings":
        changeSettings(me, msg);
        break;
      case "friendsInvite":
        invite(me, other);
        break;
      case "friendsInviteAccept":
        answerInvite(me, msg.id, true);
        break;
      case "friendsInviteDecline":
        answerInvite(me, msg.id, false);
        break;
      case "friendsInviteCancel": {
        const i = [...invites.values()].find((v) => v.to === other && v.party.leader === me);
        if (i) dropInvite(i);
        break;
      }
      case "friendsLeave":
        leaveParty(me);
        break;
      case "friendsKick":
        kick(me, other);
        break;
      case "friendsMeet":
        meet(me);
        break;
    }
    return true;
  }

  /** Send a player their list as it is now. */
  const refresh = (address: string): void => sendState(friendKey(address));

  return { handle, travel, between, company, visitProblem, screenOnline, connected, disconnected, moved, sweep, accessChanged, refresh };
}
