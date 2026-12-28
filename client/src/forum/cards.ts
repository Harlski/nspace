/**
 * What players think of the update cards: a row of reactions with a way to comment, the same in the
 * update viewer, in a release's forum topic and on `/patchnotes`.
 */
import "./cards.css";
import { t } from "@nspace/i18n";
import { isOverview, type GameUpdate, type UpdateCard } from "../updates/collect.js";
import { ForumError, type CardFeeling, type CardReaction, type ForumApi, type ReleaseTopic } from "./api.js";
import { errorText, h, icon, type Composer } from "./view.js";

const REACTIONS: ReadonlyArray<readonly [CardReaction, string]> = [
  ["love", "❤️"],
  ["fun", "🎉"],
  ["unsure", "🤔"],
  ["no", "👎"],
];

export type CardFeedback = {
  api: ForumApi;
  /** Goes to the comments on a release, ready to write about this card. */
  comment: (topic: ReleaseTopic, card: UpdateCard) => void;
  /** A signed-out visitor pressed a reaction. Without it they only see the counts. */
  signIn?: (topic: ReleaseTopic) => void;
};

/** The rows on screen, so the same card changes everywhere at once (the viewer opens on top of the topic). */
const redraws = new WeakMap<Element, (feeling: CardFeeling) => void>();

function changed(from: CardFeeling, to: CardReaction | null): CardFeeling {
  const counts = { ...from.counts };
  if (from.mine) counts[from.mine] = (counts[from.mine] ?? 1) - 1;
  if (to) counts[to] = (counts[to] ?? 0) + 1;
  return { counts, mine: to };
}

export function cardFeedbackRow(o: { topic: ReleaseTopic; card: UpdateCard; feedback: CardFeedback }): HTMLElement {
  const { topic, card, feedback } = o;
  const { api } = feedback;
  const key = `${topic.version}/${card.id}`;
  let busy = false;

  const buttons = REACTIONS.map(([kind, emoji]) => {
    const count = h("span.cr__count");
    const button = h(
      "button.cr__btn",
      { disabled: !api.signedIn() && !feedback.signIn, onclick: () => void press(kind) },
      h("span.cr__emoji", { "aria-hidden": "true" }, emoji),
      count
    );
    return { kind, button, count };
  });
  const commentLabel = h("span");
  const comment = h("button.cr__comment", { onclick: () => feedback.comment(topic, card) }, icon("comment", 16), commentLabel);
  const note = h("p.cr__note", { role: "alert", hidden: true });
  const row = h(
    "div.cr",
    { "data-card": key, role: "group", "aria-label": t("updates.react", { title: card.title }) },
    ...buttons.map((b) => b.button),
    !topic.locked && comment,
    note
  );

  function draw(feeling: CardFeeling): void {
    topic.cards[card.id] = feeling;
    for (const { kind, button, count } of buttons) {
      const n = feeling.counts[kind] ?? 0;
      const name = t(`updates.reaction.${kind}`);
      count.textContent = n ? String(n) : "";
      button.title = name;
      button.setAttribute("aria-label", n ? `${name}, ${n}` : name);
      button.setAttribute("aria-pressed", String(feeling.mine === kind));
    }
    // Somebody who just reacted has an opinion: ask for it.
    commentLabel.textContent = t(feeling.mine ? "updates.tellWhy" : "updates.comment");
    comment.classList.toggle("cr__comment--ask", feeling.mine !== null);
  }

  async function press(kind: CardReaction): Promise<void> {
    if (!api.signedIn()) return feedback.signIn?.(topic);
    if (busy) return;
    busy = true;
    note.hidden = true;
    const before = topic.cards[card.id]!;
    const mine = before.mine === kind ? null : kind;
    draw(changed(before, mine));
    try {
      const saved = await api.react(topic.version, card.id, mine);
      draw(saved);
      for (const el of document.querySelectorAll(".cr")) {
        if (el !== row && (el as HTMLElement).dataset.card === key) redraws.get(el)?.(saved);
      }
    } catch (err) {
      draw(before);
      const known = err instanceof ForumError && (err.code === "muted" || err.code === "sign_in");
      note.textContent = known ? errorText(err) : t("updates.notSaved");
      note.hidden = false;
    }
    busy = false;
  }

  draw(topic.cards[card.id] ?? { counts: {}, mine: null });
  redraws.set(row, draw);
  return row;
}

/** The cards at the top of a release's topic, in place of its first post. */
export function releaseCards(o: {
  update: GameUpdate;
  topic: ReleaseTopic;
  feedback: CardFeedback;
  openCard: (index: number) => void;
}): HTMLElement {
  return h(
    "div.cl",
    null,
    ...o.update.cards.map((card, i) => {
      const overview = isOverview(o.update, card);
      return h(
        overview ? "section.cl__card.cl__card--overview" : "section.cl__card",
        null,
        h(
          "button.cl__pic",
          { onclick: () => o.openCard(i) },
          h("img", { src: card.src, alt: card.title, width: 1600, height: 900, loading: "lazy", decoding: "async" })
        ),
        !overview && h("div.cl__text", null, h("b", null, card.title), h("span.cl__line", null, card.line)),
        cardFeedbackRow({ topic: o.topic, card, feedback: o.feedback })
      );
    })
  );
}

/** Starts a comment about one card. A comment on the overview is about the whole release. */
export function writeAbout(composer: Composer, update: GameUpdate, card: UpdateCard): void {
  if (isOverview(update, card)) composer.focus();
  else composer.insert(`> ${card.title}\n\n`);
}
