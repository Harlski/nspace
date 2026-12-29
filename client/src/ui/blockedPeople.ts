/**
 * Who you blocked. The server decides and keeps the list; this is what it last said. Null while
 * nobody can block: switched off, an admin (they see everything), or no answer yet.
 */
import { t } from "@nspace/i18n";
import type { ConfirmRequest } from "./confirmDialog.js";

export type BlockedPerson = { address: string; name: string };

/** `MAX_BLOCKED` of the server's `playerBlocks.ts`. */
const MAX_BLOCKED = 200;

type Host = {
  /** False when the connection is down. */
  send: (address: string, on: boolean) => boolean;
  notice: (text: string) => void;
  confirm: (request: ConfirmRequest) => Promise<boolean>;
  isAdmin: (address: string) => boolean;
  selfIsGuest: () => boolean;
};

const keyOf = (address: string): string => address.replace(/\s+/g, "").toUpperCase();
const isGuest = (key: string): boolean => key.startsWith("GUEST:");

let host: Host | null = null;
let people: readonly BlockedPerson[] | null = null;
let keys = new Set<string>();
/** What we asked for and have no answer to, oldest first. */
const asked = new Map<string, { name: string; on: boolean }>();
/** The next list is the first one of this connection. What it does not have, never got there. */
let reconnected = false;
const listeners = new Set<() => void>();

export function setBlockedHost(h: Host | null): void {
  host = h;
  asked.clear();
  take(null);
}

function take(list: readonly BlockedPerson[] | null): void {
  people = list;
  keys = new Set(list?.map((p) => keyOf(p.address)));
  for (const fn of listeners) fn();
}

export const blockedPeople = (): readonly BlockedPerson[] | null => people;
export const hasBlocked = (address: string): boolean => keys.has(keyOf(address));
/** Waiting for the server's answer. */
export const blockPending = (address: string): boolean => asked.has(keyOf(address));

export function onBlockedPeople(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** Whether to show "Block" for this player. */
export function canBlock(address: string, name: string): boolean {
  const key = keyOf(address);
  return (
    people !== null &&
    (isGuest(key) || /^NQ[0-9A-Z]{34}$/.test(key)) &&
    !name.trimStart().startsWith("[NPC]") &&
    host?.isAdmin(address) === false
  );
}

/** Asks first. It counts, and is said, once the server's list has them. */
export async function blockPerson(address: string, name: string): Promise<void> {
  const forNow = isGuest(keyOf(address)) || host?.selfIsGuest() === true;
  const sure = await host?.confirm({
    title: t("block.ask", { name }),
    message: [t("block.askText", { go: t("online.go") }), ...(forNow ? [t("block.askVisit")] : []), t("block.askUndo")].join(" "),
    confirmLabel: t("block.block"),
  });
  if (sure) change(address, name, true);
}

export function unblockPerson(address: string, name: string): void {
  change(address, name, false);
}

function change(address: string, name: string, on: boolean): void {
  if (!host) return;
  if (!host.send(address, on)) return host.notice(t("privacy.failed"));
  asked.set(keyOf(address), { name, on });
  for (const fn of listeners) fn();
}

/** `blockedPeople` from the server: after every change, and with every new connection. */
export function blockedPeopleArrived(list: readonly BlockedPerson[] | null): void {
  const got = new Set(list?.map((p) => keyOf(p.address)));
  for (const [key, { name, on }] of [...asked]) {
    const done = list !== null && got.has(key) === on;
    if (!done && list !== null && !reconnected) continue;
    asked.delete(key);
    host?.notice(done ? t(on ? "block.done" : "block.undone", { name }) : t("privacy.failed"));
  }
  reconnected = false;
  take(list);
}

/** A new connection. The server may not have this switched on any more. */
export function blockedPeopleUnknown(): void {
  reconnected = true;
  take(null);
}

/** An `error` from the server. False when it is about something else. */
export function blockRefused(code: string): boolean {
  if (!["block_failed", "block_admin", "block_full"].includes(code)) return false;
  // They are answered in order.
  for (const key of asked.keys()) {
    asked.delete(key);
    break;
  }
  host?.notice(
    code === "block_admin" ? t("block.admin") : code === "block_full" ? t("block.full", { max: String(MAX_BLOCKED) }) : t("privacy.failed")
  );
  for (const fn of listeners) fn();
  return true;
}
