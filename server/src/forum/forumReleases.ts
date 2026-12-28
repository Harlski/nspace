/**
 * Release topics: every release with update cards has one forum topic, where players comment on it
 * and react to each card.
 *
 * The cards come from `patchnote/versions/<version>/cards/cards.json`, the same files the client
 * shows. The topic is written by {@link FORUM_SPACE_WALLET}, dated to the release, and stays out of
 * "new topics": the game already announces a release with its splash and the Updates tab.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { forumTextKey } from "./forumSpam.js";
import {
  ensureForumUser,
  FORUM_SPACE_WALLET,
  FORUM_TEAM_CATEGORY,
  forumDb,
  insertForumPost,
  recountForumThread,
  type ForumThreadRow,
} from "./forumStore.js";

export const CARD_REACTIONS = ["love", "fun", "unsure", "no"] as const;
export type CardReaction = (typeof CARD_REACTIONS)[number];

export type ReleaseCard = { id: string; title: string; line: string; players: boolean };
export type Release = { version: string; date: string; cards: ReleaseCard[] };

export type CardFeeling = { counts: Partial<Record<CardReaction, number>>; mine: CardReaction | null };
export type ReleaseTopic = {
  version: string;
  threadId: number;
  replies: number;
  /** The team closed the comments. Reactions stay open, like likes in any locked topic. */
  locked: boolean;
  /** Only cards somebody reacted to. */
  cards: Record<string, CardFeeling>;
};

const VERSIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../patchnote/versions");

/** Which cards exist, per version. Filled by {@link syncReleaseTopics}. */
const knownCards = new Map<string, Set<string>>();

export function isCardReaction(v: unknown): v is CardReaction {
  return typeof v === "string" && (CARD_REACTIONS as readonly string[]).includes(v);
}

/** Every release with cards, oldest first. A broken file only loses its own release. */
export function readReleases(dir = VERSIONS_DIR): Release[] {
  const text = (v: unknown): string => (typeof v === "string" ? v : "");
  const versions = fs.existsSync(dir) ? fs.readdirSync(dir).filter((v) => /^\d+\.\d+\.\d+[a-z]*$/i.test(v)) : [];
  return versions
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .flatMap((version) => {
      const file = path.join(dir, version, "cards", "cards.json");
      if (!fs.existsSync(file)) return [];
      try {
        const raw = JSON.parse(fs.readFileSync(file, "utf8")) as { date?: unknown; cards: Array<Record<string, unknown>> };
        const cards = raw.cards.map((c) => ({
          id: text(c.file).replace(/\.\w+$/, ""),
          title: text(c.title),
          line: text(c.line),
          players: c.in !== "patchnotes",
        }));
        return [{ version, date: text(raw.date), cards }];
      } catch (err) {
        console.error(`[forum] cannot read the cards of ${version}`, err);
        return [];
      }
    });
}

/** What the topic says in lists, in search, and to a client that does not have this release's cards. */
function topicText(cards: ReleaseCard[]): string {
  const shown = cards.filter((c) => c.players);
  const features = shown.length > 1 ? shown.slice(1) : shown;
  return features.map((c) => (c.line ? `${c.title}: ${c.line.replace(/\.$/, "")}.` : c.title)).join("\n");
}

/** Opens a topic for each release that has none, and follows corrections to the cards. */
export function syncReleaseTopics(releases: Release[], now = Date.now()): void {
  const db = forumDb();
  knownCards.clear();
  db.transaction(() => {
    for (const { version, date, cards } of releases) {
      const body = topicText(cards);
      if (!body) continue;
      knownCards.set(version, new Set(cards.map((c) => c.id)));
      const title = `What's new in ${version}`;
      const key = forumTextKey(title, body);
      const topic = topicOf(version);
      if (topic) {
        db.prepare("UPDATE posts SET body = ?, text_key = ? WHERE thread_id = ? AND is_first = 1 AND body != ?").run(
          body,
          key,
          topic.id,
          body
        );
        continue;
      }
      const at = Math.min(now, Date.parse(`${date}T12:00:00Z`) || now);
      ensureForumUser(FORUM_SPACE_WALLET, now);
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO threads (category, title, wallet, state, created_at, last_post_at, last_wallet, release)
           VALUES (?, ?, ?, 'ok', ?, ?, ?, ?)`
        )
        .run(FORUM_TEAM_CATEGORY, title, FORUM_SPACE_WALLET, at, at, FORUM_SPACE_WALLET, version);
      insertForumPost({
        threadId: Number(lastInsertRowid),
        wallet: FORUM_SPACE_WALLET,
        body,
        key,
        holdReason: null,
        first: true,
        now: at,
      });
    }
  })();
}

function topicOf(version: string): ForumThreadRow | null {
  return (forumDb().prepare("SELECT * FROM threads WHERE release = ?").get(version) as ForumThreadRow) ?? null;
}

export function listReleaseTopics(): Array<{ version: string; threadId: number; replies: number; reactions: number }> {
  return forumDb()
    .prepare(
      `SELECT t.release AS version, t.id AS threadId, t.replies,
              (SELECT COUNT(*) FROM card_reactions r WHERE r.thread_id = t.id) AS reactions
       FROM threads t WHERE t.release IS NOT NULL AND t.state = 'ok'`
    )
    .all() as Array<{ version: string; threadId: number; replies: number; reactions: number }>;
}

/** `wallet`: whose own reactions to mark, or null. */
export function getReleaseTopic(version: string, wallet: string | null): ReleaseTopic | null {
  const topic = topicOf(version);
  if (!topic || topic.state !== "ok") return null;
  const rows = forumDb()
    .prepare(
      `SELECT card, kind, COUNT(*) AS n, MAX(wallet = ?) AS mine
       FROM card_reactions WHERE thread_id = ? GROUP BY card, kind`
    )
    .all(wallet ?? "", topic.id) as Array<{ card: string; kind: CardReaction; n: number; mine: number }>;
  const cards: ReleaseTopic["cards"] = {};
  for (const r of rows) {
    const card = (cards[r.card] ??= { counts: {}, mine: null });
    card.counts[r.kind] = r.n;
    if (r.mine) card.mine = r.kind;
  }
  return { version, threadId: topic.id, replies: topic.replies, locked: Boolean(topic.locked), cards };
}

/** One reaction per player and card: another one replaces it, null takes it back. */
export function setCardReaction(
  version: string,
  card: string,
  wallet: string,
  reaction: CardReaction | null,
  now = Date.now()
): CardFeeling | null {
  const topic = topicOf(version);
  if (!topic || topic.state !== "ok" || !knownCards.get(version)?.has(card)) return null;
  const db = forumDb();
  db.transaction(() => {
    if (reaction) {
      db.prepare(
        `INSERT INTO card_reactions (thread_id, card, wallet, kind, at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (thread_id, card, wallet) DO UPDATE SET kind = excluded.kind, at = excluded.at`
      ).run(topic.id, card, wallet, reaction, now);
    } else {
      db.prepare("DELETE FROM card_reactions WHERE thread_id = ? AND card = ? AND wallet = ?").run(topic.id, card, wallet);
    }
    recountForumThread(topic.id);
  })();
  return getReleaseTopic(version, wallet)?.cards[card] ?? { counts: {}, mine: null };
}
