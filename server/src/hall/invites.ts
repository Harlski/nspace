/**
 * Who invites whom to a game with others. The one who raised an invite starts the game. Everybody in it is in
 * the same lobby, so nobody has to be waited for.
 */

import type { HallRules } from "./shared/rules.js";

/** What stays as it is when the same people play again. */
export type Party = {
  /** What a link to it says. */
  readonly code: string;
  rules: HallRules;
  /** Whoever was taken out by the owner does not come in again. */
  readonly removed: Set<string>;
  /** Guests who came with the link. They may be in it also while it is not open to all guests. */
  readonly linked: Set<string>;
};

export type Invite<Place> = {
  readonly id: number;
  /** The lobby they are all in. */
  readonly at: Place;
  /** The first one owns it. */
  readonly members: string[];
  /** Whoever has no account may come in too. Only its owner says so. */
  guests: boolean;
  readonly party: Party;
  /** Since when there have been enough to start. */
  enough: number | null;
};

export class Invites<Place> {
  private readonly all = new Map<number, Invite<Place>>();
  private readonly of = new Map<string, Invite<Place>>();
  private nextId = 1;

  raise(at: Place, members: readonly string[], party: Party, guests = false): Invite<Place> {
    for (const a of members) this.leave(a);
    const invite: Invite<Place> = { id: this.nextId++, at, members: [...members], guests, party, enough: null };
    this.all.set(invite.id, invite);
    for (const a of members) this.of.set(a, invite);
    return invite;
  }

  join(invite: Invite<Place>, address: string): void {
    this.leave(address);
    invite.members.push(address);
    this.of.set(address, invite);
  }

  /** When the owner goes, the next one has it. It is gone with the last one. */
  leave(address: string): Invite<Place> | null {
    const invite = this.of.get(address);
    if (!invite) return null;
    this.of.delete(address);
    invite.members.splice(invite.members.indexOf(address), 1);
    if (!invite.members.length) this.all.delete(invite.id);
    return invite;
  }

  /** To somebody else of those who are in it. */
  pass(invite: Invite<Place>, to: string): void {
    const i = invite.members.indexOf(to);
    if (i > 0) invite.members.unshift(...invite.members.splice(i, 1));
  }

  /** The game starts, or it is not open any more. */
  close(invite: Invite<Place>): void {
    for (const a of invite.members) this.of.delete(a);
    this.all.delete(invite.id);
  }

  /** Somebody goes on under another address, and keeps their place. */
  swap(from: string, to: string): Invite<Place> | null {
    const invite = this.of.get(from);
    if (!invite || this.of.has(to)) return null;
    this.of.delete(from);
    this.of.set(to, invite);
    invite.members[invite.members.indexOf(from)] = to;
    return invite;
  }

  byCode(code: string): Invite<Place> | null {
    return [...this.all.values()].find((i) => i.party.code === code) ?? null;
  }

  byId(id: unknown): Invite<Place> | null {
    return (typeof id === "number" && this.all.get(id)) || null;
  }
  with(address: string): Invite<Place> | undefined {
    return this.of.get(address);
  }
  /** The oldest first. */
  open(): Iterable<Invite<Place>> {
    return this.all.values();
  }
}
