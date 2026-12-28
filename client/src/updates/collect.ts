import { compareSemverDesc } from "../patchnotes/collectPatchnotes.js";

/**
 * Update cards: the pictures made for each release. The release console writes them to
 * `patchnote/versions/<version>/cards/` with a `cards.json` that lists them in order.
 * A card with `in` belongs to one place only: admin work is left to the patch notes page.
 */
export type UpdateCard = {
  /** File name without its ending: how the server knows the card. */
  id: string;
  src: string;
  title: string;
  line: string;
};
export type GameUpdate = { version: string; date: string | null; cards: UpdateCard[] };

export type UpdatePlace = "game" | "patchnotes";

type CardsFile = { date?: unknown; cards?: unknown };

const DIR_RE = /[/\\]versions[/\\](\d+\.\d+\.\d+[a-z]*)[/\\]cards[/\\]/i;
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** `lists`: cards.json per path. `images`: picture URL per path. Newest release first. */
export function collectUpdates(
  lists: Record<string, unknown>,
  images: Record<string, string>,
  place: UpdatePlace
): GameUpdate[] {
  const out: GameUpdate[] = [];
  for (const [path, raw] of Object.entries(lists)) {
    const version = DIR_RE.exec(path)?.[1];
    const file = raw as CardsFile | null;
    if (!version || !Array.isArray(file?.cards)) continue;
    const dir = path.slice(0, path.lastIndexOf("/") + 1);
    const cards = (file.cards as Record<string, unknown>[]).flatMap((c) => {
      if (c?.in && c.in !== place) return [];
      const file = text(c?.file);
      const src = images[dir + file];
      return src ? [{ id: file.replace(/\.\w+$/, ""), src, title: text(c.title), line: text(c.line) }] : [];
    });
    if (cards.length) out.push({ version, date: text(file.date) || null, cards });
  }
  return out.sort((a, b) => compareSemverDesc(a.version, b.version));
}

/** The card that shows everything at once. It has no line of its own. */
export function isOverview(u: GameUpdate, card: UpdateCard): boolean {
  return u.cards.length > 1 && u.cards[0] === card && !card.line;
}

/** What a release is about, for a list: its features, without the overview in front of them. */
export function updateSummary(u: GameUpdate): string {
  const features = u.cards.length > 1 ? u.cards.slice(1) : u.cards;
  return features.map((c) => c.title).filter(Boolean).join(", ");
}
