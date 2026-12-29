/** Sound window > feedback: listen to each track and effect, rate it, and say what would make it better. */
import { t } from "@nspace/i18n";
import { canSendFeedback, loadMyAnswers, previewSound, sendAnswer, type SoundAnswer } from "./feedbackApi.js";
import {
  FEEDBACK_COMMENT_MAX,
  FEEDBACK_ITEMS,
  FEEDBACK_RATINGS,
  FEEDBACK_REASONS,
  type FeedbackItem,
} from "./feedbackCatalog.js";
import { getSoundSettings } from "./settings.js";

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  if (e instanceof HTMLButtonElement) e.type = "button";
  return e;
}
const pressed = (b: HTMLElement, on: boolean): void => b.setAttribute("aria-pressed", String(on));

export type SoundFeedbackView = {
  root: HTMLElement;
  show: () => void;
  hide: () => void;
  /** From one sound back to the list; false when the list is showing. */
  back: () => boolean;
  /** Name of the sound that is open, or empty. */
  title: () => string;
};

/** `onStep`: went from the list to one sound, or back. */
export function createSoundFeedbackView(onStep: () => void): SoundFeedbackView {
  const root = el("div", "sound-feedback");
  /** Unsent changes survive closing the window, until the page closes. */
  const drafts = new Map<string, SoundAnswer>();
  let saved = new Map<string, SoundAnswer>();
  let openId: string | null = null;
  let playing: { id: string; stop: () => void } | null = null;
  let rows = new Map<string, { sync: () => void; toggle: HTMLElement }>();
  /** Bumped on every show, so that a slow answer cannot draw into a later one. */
  let visit = 0;

  function stopPreview(): void {
    const was = playing;
    playing = null;
    was?.stop();
    if (was) rows.get(was.id)?.sync();
  }

  function togglePreview(item: FeedbackItem): void {
    const same = playing?.id === item.id;
    stopPreview();
    if (same || !item.sample) return;
    const stop = previewSound(item.sample, () => {
      if (playing?.stop !== stop) return;
      playing = null;
      rows.get(item.id)?.sync();
    });
    if (stop) playing = { id: item.id, stop };
    rows.get(item.id)?.sync();
  }

  /** One sound on its own, or the list. */
  function openItem(id: string | null): void {
    const last = openId;
    openId = id;
    root.classList.toggle("sound-feedback--one", id !== null);
    for (const each of [last, id]) if (each) rows.get(each)?.sync();
    onStep();
    if (last && !id) rows.get(last)?.toggle.focus();
  }

  function form(item: FeedbackItem, changed: () => void): HTMLElement {
    const box = el("div", "sound-feedback__form");
    const before = saved.get(item.id);
    const now: SoundAnswer = drafts.get(item.id) ?? { rating: before?.rating ?? null, reasons: [...(before?.reasons ?? [])], comment: before?.comment ?? "" };
    const status = el("span", "sound-feedback__status");
    status.setAttribute("role", "status");
    const send = el("button", "gw__btn gw__btn--primary", t(before ? "sound.feedback.update" : "sound.feedback.send"));
    const ready = (): boolean => (item.sample ? now.rating !== null : now.comment.trim() !== "");
    const edited = (): void => {
      drafts.set(item.id, now);
      status.textContent = "";
      send.disabled = !ready();
    };

    if (item.sample) {
      const ratings = el("div", "sound-feedback__ratings");
      ratings.setAttribute("role", "group");
      const buttons = FEEDBACK_RATINGS.map((r) => {
        const b = el("button", `sound-feedback__rating sound-feedback__rating--${r}`, t(`sound.feedback.${r}`));
        pressed(b, now.rating === r);
        b.addEventListener("click", () => {
          now.rating = r;
          for (const x of buttons) pressed(x, x === b);
          edited();
        });
        return b;
      });
      ratings.append(...buttons);
      const reasons = el("div", "sound-feedback__reasons");
      reasons.setAttribute("role", "group");
      for (const r of FEEDBACK_REASONS) {
        const b = el("button", "sound-feedback__reason", t(`sound.feedback.reason.${r}`));
        pressed(b, now.reasons.includes(r));
        b.addEventListener("click", () => {
          const on = !now.reasons.includes(r);
          now.reasons = on ? [...now.reasons, r] : now.reasons.filter((x) => x !== r);
          pressed(b, on);
          edited();
        });
        reasons.append(b);
      }
      box.append(ratings, reasons);
    }

    const comment = el("textarea", "sound-feedback__comment");
    comment.rows = 2;
    comment.maxLength = FEEDBACK_COMMENT_MAX;
    comment.placeholder = t(item.sample ? "sound.feedback.comment" : "sound.feedback.idea");
    comment.setAttribute("aria-label", comment.placeholder);
    comment.value = now.comment;
    comment.addEventListener("input", () => {
      now.comment = comment.value;
      edited();
    });
    // Typed letters are not game shortcuts.
    comment.addEventListener("keydown", (e) => e.stopPropagation());

    send.disabled = !ready();
    send.addEventListener("click", async () => {
      send.disabled = true;
      const channel = item.channel && getSoundSettings()[item.channel];
      const sent: SoundAnswer = { ...now, reasons: [...now.reasons], comment: now.comment.trim() };
      const result = await sendAnswer(item.id, { ...sent, volume: channel && channel.on ? channel.volume : null });
      send.disabled = false;
      if (result === "ok") {
        saved.set(item.id, sent);
        drafts.delete(item.id);
        send.textContent = t("sound.feedback.update");
        changed();
      }
      status.textContent = t(result === "ok" ? "sound.feedback.saved" : result === "busy" ? "sound.feedback.busy" : "common.error");
    });
    const foot = el("div", "sound-feedback__foot");
    foot.append(status, send);
    box.append(comment, foot);
    return box;
  }

  function row(item: FeedbackItem): HTMLElement {
    const box = el("div", "sound-feedback__item");
    const head = el("div", "sound-feedback__head");
    const name = t(`sound.item.${item.id}`);
    const play = el("button", "sound-feedback__play");
    const toggle = el("button", "sound-feedback__toggle");
    const mark = el("span", "sound-feedback__mark");
    toggle.append(el("span", "sound-feedback__name", name), mark);
    let body: HTMLElement | null = null;

    const sync = (): void => {
      const on = playing?.id === item.id;
      play.innerHTML = on ? STOP : PLAY;
      play.setAttribute("aria-label", t(on ? "sound.feedback.stop" : "sound.feedback.play", { name }));
      const mine = saved.get(item.id);
      mark.textContent = mine ? (mine.rating ? t(`sound.feedback.${mine.rating}`) : t("sound.feedback.saved")) : "";
      mark.dataset.rating = mine?.rating ?? "";
      const open = openId === item.id && canSendFeedback();
      toggle.setAttribute("aria-expanded", String(open));
      box.classList.toggle("sound-feedback__item--open", open);
      if (open && !body) box.append((body = form(item, sync)));
      else if (!open && body) {
        body.remove();
        body = null;
      }
    };
    play.addEventListener("click", () => togglePreview(item));
    toggle.addEventListener("click", () => openItem(openId === item.id ? null : item.id));
    toggle.disabled = !canSendFeedback();
    if (item.sample) head.append(play);
    head.append(toggle);
    box.append(head);
    rows.set(item.id, { sync, toggle });
    sync();
    return box;
  }

  function render(): void {
    rows = new Map();
    const section = (title: string | null, channel: FeedbackItem["channel"]): HTMLElement[] => [
      ...(title ? [el("h3", "sound-feedback__section", title)] : []),
      ...FEEDBACK_ITEMS.filter((i) => i.channel === channel).map(row),
    ];
    root.replaceChildren(
      el("p", "sound-feedback__lead", t("sound.feedback.lead")),
      el("p", "sound-feedback__note", t(canSendFeedback() ? "sound.feedback.credit" : "sound.feedback.guest")),
      ...section(t("sound.music"), "music"),
      ...section(t("sound.effects"), "effects"),
      ...section(t("sound.feedback.ideas"), null)
    );
  }

  return {
    root,
    show(): void {
      const mine = ++visit;
      openId = null;
      root.classList.remove("sound-feedback--one");
      render();
      if (!canSendFeedback()) return;
      void loadMyAnswers().then((answers) => {
        if (mine !== visit) return;
        // Anything sent while this was loading is newer.
        saved = new Map([...answers, ...saved]);
        // A form that is open already is filled in, unless something was typed there.
        const open = openId;
        if (open && !drafts.has(open)) {
          openId = null;
          rows.get(open)?.sync();
          openId = open;
        }
        for (const r of rows.values()) r.sync();
      });
    },
    hide(): void {
      visit++;
      stopPreview();
    },
    back(): boolean {
      if (!openId) return false;
      openItem(null);
      return true;
    },
    title: () => (openId ? t(`sound.item.${openId}`) : ""),
  };
}
