/**
 * What may leave the server for an AI service, and in what form (ADR 0033).
 *
 * Nobody's wallet ever does. Players are called P1, P2 … . A player who does not want their name
 * and messages to go to an AI service is only that: their name and messages are taken out here,
 * before anything is sent. The AI service is never given them and asked to look away.
 *
 * It fails closed. `seal` refuses any text that did not go through `own` or `words`, so a field
 * that is added later cannot slip past by accident.
 */
import { clean, nameFinder, replaceName, squeeze, WALLET, withoutNumber } from "../nameFinder.js";

const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}/giu;
const LEFT_OUT = "[left out]";
const MAX_TEXT = 500;

export class HandoffError extends Error {}

export type HandoffDeps = {
  /** Every name a player is or was known by. */
  namesOf: (wallet: string) => string[];
  /** True when name and messages must stay here. */
  isHidden: (wallet: string) => boolean;
  /** Everybody who chose that, whether they are in this hand-off or not: others may name them. */
  allHidden: () => string[];
};

export type HandedPlayer = { id: string; name?: string };

type Hidden = { wallet: string; finders: RegExp[]; squeezed: string[] };

const keyOf = (wallet: string): string => wallet.replace(/\s+/g, "").toUpperCase();

export class Handoff {
  private readonly ids = new Map<string, string>();
  private readonly wallets = new Map<string, string>();
  private readonly hidden: Hidden[];
  private readonly checked = new Set<string>();

  constructor(private readonly deps: HandoffDeps, alsoHidden: Iterable<string> = []) {
    const wallets = new Map([...deps.allHidden(), ...alsoHidden].map((w) => [keyOf(w), w]));
    this.hidden = [...wallets.values()].map((wallet) => {
      const names = deps.namesOf(wallet).filter((n) => n.trim());
      return {
        wallet,
        finders: names.flatMap((n) => nameFinder(n) ?? []),
        // Shorter ones turn up inside ordinary words.
        squeezed: names.map(squeeze).flatMap((n) => [n, withoutNumber(n)].filter((x) => x.length >= (x === n ? 4 : 6))),
      };
    });
  }

  /** Who a player is in this hand-off. The name is only there when it may be. */
  player(wallet: string): HandedPlayer {
    const id = this.idOf(wallet);
    if (this.deps.isHidden(wallet)) return { id };
    const name = this.words(this.deps.namesOf(wallet)[0] ?? "");
    return name && name !== LEFT_OUT && !name.startsWith("[") ? { id, name } : { id };
  }

  /** The id alone, for places that do not need a name. */
  idOf(wallet: string): string {
    const key = keyOf(wallet);
    let id = this.ids.get(key);
    if (!id) {
      id = `P${this.ids.size + 1}`;
      this.ids.set(key, id);
      this.wallets.set(id, wallet);
      this.checked.add(id);
    }
    return id;
  }

  /** Whether what this player wrote may be handed on. */
  mayQuote(wallet: string): boolean {
    return !this.deps.isHidden(wallet);
  }

  /** Text of our own: labels and kinds from the code, never anything a player wrote. */
  own(text: string): string {
    this.checked.add(text);
    return text;
  }

  /** Anything that a player may have written: messages, names of rooms, reasons that quote them. */
  words(text: string): string {
    let out = clean(text).replace(WALLET, "[wallet]").replace(EMAIL, "[email]");
    for (const h of this.hidden) {
      const id = this.ids.get(keyOf(h.wallet));
      for (const f of h.finders) out = replaceName(out, f, id ?? "[player]");
    }
    // Written so that the search above missed it: rather lose the line than let the name through.
    const rest = squeeze(out.replace(/\[(?:player|wallet|email)\]|\bP\d+\b/gu, " "));
    if (this.hidden.some((h) => h.squeezed.some((n) => rest.includes(n)))) out = LEFT_OUT;
    out = out.slice(0, MAX_TEXT);
    this.checked.add(out);
    return out;
  }

  /** The payload as text. Throws instead of handing on something nobody looked at. */
  seal(payload: unknown): string {
    const look = (v: unknown, where: string): void => {
      if (typeof v === "string") {
        if (!this.checked.has(v)) throw new HandoffError(`unchecked text at ${where}`);
        if (v.search(WALLET) !== -1) throw new HandoffError(`wallet at ${where}`);
      } else if (Array.isArray(v)) v.forEach((x, i) => look(x, `${where}[${i}]`));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) look(x, `${where}.${k}`);
    };
    look(payload, "payload");
    return JSON.stringify(payload);
  }

  /** Who the ids stand for, to put the names back into the answer for the admin. */
  people(): Record<string, string> {
    return Object.fromEntries(this.wallets);
  }
}

/** The answer with names where the ids were. */
export function putNamesBack<T>(answer: T, nameOf: (id: string) => string | null): T {
  if (typeof answer === "string") return answer.replace(/\bP\d+\b/g, (id) => nameOf(id) ?? id) as T;
  if (Array.isArray(answer)) return answer.map((x) => putNamesBack(x, nameOf)) as T;
  if (answer && typeof answer === "object") {
    return Object.fromEntries(Object.entries(answer).map(([k, v]) => [k, putNamesBack(v, nameOf)])) as T;
  }
  return answer;
}
