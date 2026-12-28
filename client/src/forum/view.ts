/** DOM pieces used by both the in-game panel and the `/forum` page. */
import { getSharedTranslator, t } from "@nspace/i18n";
import {
  FORUM_BODY_MAX,
  FORUM_CATEGORIES,
  FORUM_TITLE_MAX,
  ForumError,
  forumAvatarUrl,
  type ForumApi,
  type ForumAuthor,
  type ForumCategory,
  type ForumNotice,
  type ForumStatus,
  type ForumThread,
  type ForumWritten,
} from "./api.js";
import { parseForumBody, type ForumInline } from "./text.js";

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** `h("button.fm-btn", { onclick, title }, "Send")`. Strings always become text nodes. */
export function h<K extends keyof HTMLElementTagNameMap>(
  spec: K | `${K}.${string}`,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split(".");
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") {
      el.addEventListener(k.slice(2), v as EventListener);
    } else if (k in el && !k.startsWith("aria") && k !== "list") {
      (el as unknown as Props)[k] = v;
    } else {
      el.setAttribute(k, v === true ? "" : String(v));
    }
  }
  if (tag === "button" && !props?.type) (el as HTMLButtonElement).type = "button";
  el.append(...children.filter((c): c is Node | string => Boolean(c)));
  return el;
}

const ICONS = {
  forum: '<path d="M4 5.5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3.2v-3.2H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Z"/><path d="M19.5 9.5h.5a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2h-.8v2.6L16 18h-3.5"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  close: '<path d="m6.5 6.5 11 11m0-11-11 11"/>',
  expand: '<path d="M13.5 4.5h6v6M19.5 4.5l-8 8M10 6H6a1.5 1.5 0 0 0-1.5 1.5V18A1.5 1.5 0 0 0 6 19.5h10.5A1.5 1.5 0 0 0 18 18v-4"/>',
  heart: '<path d="M12 19.5S4.5 15.2 4.5 9.7A4 4 0 0 1 12 7.8a4 4 0 0 1 7.5 1.9c0 5.5-7.5 9.8-7.5 9.8Z"/>',
  reply: '<path d="M9.5 6.5 4.5 11.5l5 5M5 11.5h9a5 5 0 0 1 5 5v1"/>',
  comment: '<path d="M5.5 5.5h13a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 3.5v-3.5h-1A1.5 1.5 0 0 1 4 15V7a1.5 1.5 0 0 1 1.5-1.5Z"/>',
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5l1.5-1.5ZM10 20.5h4"/>',
  pin: '<path d="m14.5 4.5 5 5-3 1-3.5 3.5-.5 4-6.5-6.5 4-.5 3.5-3.5 1-3ZM9 15l-4.5 4.5"/>',
  lock: '<path d="M6.5 11h11v8.5h-11zM8.5 11V8.5a3.5 3.5 0 0 1 7 0V11"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  search: '<circle cx="11" cy="11" r="5.5"/><path d="m15.5 15.5 4 4"/>',
  mail: '<path d="M4.5 6.5h15v11h-15zM5 7l7 6 7-6"/>',
} as const;
export type ForumIcon = keyof typeof ICONS;

export function icon(name: ForumIcon, size = 18): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "fm-icon");
  // Constant markup from the table above, never user text.
  svg.innerHTML = ICONS[name];
  return svg;
}

export function avatar(author: ForumAuthor, size: number): HTMLImageElement {
  return h("img.fm-avatar", {
    src: forumAvatarUrl(author),
    alt: "",
    width: size,
    height: size,
    loading: "lazy",
    decoding: "async",
  });
}

export function categoryName(c: ForumCategory): string {
  return t(`forum.category.${c}`);
}

export function categoryTag(c: ForumCategory): HTMLElement {
  return h("span.fm-cat", { "data-cat": c }, categoryName(c));
}

export function statusTag(s: ForumStatus | null): HTMLElement | null {
  return s ? h("span.fm-status", { "data-status": s }, t(`forum.status.${s}`)) : null;
}

export function ago(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t("forum.justNow");
  const locale = getSharedTranslator().getLocale();
  if (s > 30 * 86_400) {
    const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
    return new Date(at).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
    });
  }
  const rtf = new Intl.RelativeTimeFormat(locale, { style: "narrow", numeric: "always" });
  if (s < 3600) return rtf.format(-Math.floor(s / 60), "minute");
  if (s < 86_400) return rtf.format(-Math.floor(s / 3600), "hour");
  return rtf.format(-Math.floor(s / 86_400), "day");
}

export function timeEl(at: number): HTMLElement {
  const locale = getSharedTranslator().getLocale();
  return h(
    "time",
    {
      dateTime: new Date(at).toISOString(),
      title: new Date(at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }),
    },
    ago(at)
  );
}

export function errorText(err: unknown): string {
  const code = err instanceof ForumError ? err.code : "internal";
  const key = `forum.error.${code}`;
  const known = getSharedTranslator().en(key);
  if (!known) return t("forum.error.internal");
  const seconds = err instanceof ForumError ? Math.max(1, Math.ceil(err.retryAfterMs / 1000)) : 1;
  return t(key, { seconds });
}

function inline(parts: ForumInline[], onMention?: (name: string) => void): Node[] {
  return parts.map((p) => {
    if (p.type === "link") {
      return h("a", { href: p.href, target: "_blank", rel: "noopener noreferrer nofollow ugc" }, p.text);
    }
    if (p.type === "mention") {
      return onMention
        ? h("button.fm-mention", { title: t("forum.viewProfile"), onclick: () => onMention(p.name) }, `@${p.name}`)
        : h("span.fm-mention", null, `@${p.name}`);
    }
    return document.createTextNode(p.text);
  });
}

/** With `onMention`, @names are buttons. */
export function bodyEl(body: string, onMention?: (name: string) => void): HTMLElement {
  const root = h("div.fm-body");
  for (const block of parseForumBody(body)) {
    const el = h(block.type === "quote" ? "blockquote" : "p");
    block.lines.forEach((line, i) => {
      if (i) el.append(h("br"));
      el.append(...inline(line, onMention));
    });
    root.append(el);
  }
  return root;
}

export function noticeText(n: ForumNotice): string {
  const others = n.count - 1;
  if (n.kind === "mention") return t("forum.notice.mention", { name: n.by });
  if (n.kind === "status") {
    return t("forum.notice.status", { status: n.status ? t(`forum.status.${n.status}`) : "" });
  }
  if (n.kind === "like") return t("forum.notice.like", { name: n.by, others });
  return t("forum.notice.reply", { name: n.by, count: n.count });
}

export function forumThreadPath(id: number, postId?: number | null): string {
  return `/forum/t/${id}${postId ? `#p${postId}` : ""}`;
}

/** Drafts survive closing the panel, a reload and a failed send, for this tab only. */
const draftKey = (key: string): string => `nspace_forum_draft:${key}`;
export function loadDraft(key: string): string {
  try {
    return sessionStorage.getItem(draftKey(key)) ?? "";
  } catch {
    return "";
  }
}
export function saveDraft(key: string, text: string): void {
  try {
    if (text.trim()) sessionStorage.setItem(draftKey(key), text);
    else sessionStorage.removeItem(draftKey(key));
  } catch {
    /* private mode */
  }
}

function autoGrow(area: HTMLTextAreaElement): void {
  area.style.height = "auto";
  if (area.scrollHeight) area.style.height = `${area.scrollHeight + 2}px`;
}

/** Runs one submit at a time, shows why it failed, and counts down a cooldown instead of nagging. */
function submitter(button: HTMLButtonElement, note: HTMLElement, label: string) {
  let busy = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const say = (msg: string): void => {
    note.textContent = msg;
    note.hidden = !msg;
  };
  function cooldown(err: ForumError): void {
    const until = Date.now() + err.retryAfterMs;
    if (timer) clearInterval(timer);
    const tick = (): void => {
      const left = until - Date.now();
      if (left <= 0 || !button.isConnected) {
        if (timer) clearInterval(timer);
        timer = null;
        button.disabled = false;
        say("");
        return;
      }
      button.disabled = true;
      say(errorText(new ForumError(err.code, left)));
    };
    tick();
    timer = setInterval(tick, 1000);
  }
  return {
    clear: () => {
      if (!timer) say("");
    },
    async run(work: () => Promise<void>): Promise<void> {
      if (busy || timer) return;
      busy = true;
      button.disabled = true;
      button.textContent = t("forum.sending");
      say("");
      try {
        await work();
        button.disabled = false;
      } catch (err) {
        button.disabled = false;
        if (err instanceof ForumError && err.code === "slow_down") cooldown(err);
        else say(errorText(err));
      } finally {
        busy = false;
        button.textContent = label;
      }
    },
  };
}

function counter(area: HTMLTextAreaElement, max: number): { el: HTMLElement; sync: () => void } {
  const el = h("span.fm-count", { hidden: true });
  return {
    el,
    sync: () => {
      // Only worth showing when the end is near.
      el.hidden = area.value.length < max * 0.8;
      el.textContent = `${area.value.length} / ${max}`;
    },
  };
}

export type Composer = { root: HTMLElement; focus: () => void; insert: (text: string) => void };

/** Text box with a send button. Resolving `send` clears it; throwing keeps the text. */
export function createComposer(o: {
  draft: string | null;
  initial?: string;
  placeholder: string;
  sendLabel: string;
  send: (text: string) => Promise<void>;
  onCancel?: () => void;
}): Composer {
  const area = h("textarea.fm-input", {
    rows: 1,
    maxLength: FORUM_BODY_MAX,
    placeholder: o.placeholder,
    "aria-label": o.placeholder,
    value: o.initial ?? (o.draft ? loadDraft(o.draft) : ""),
  });
  const send = h("button.fm-btn.fm-btn--primary", null, o.sendLabel);
  const note = h("p.fm-error", { role: "alert", hidden: true });
  const count = counter(area, FORUM_BODY_MAX);
  const submit = submitter(send, note, o.sendLabel);
  const go = (): void => {
    const text = area.value.trim();
    if (!text) {
      area.focus();
      return;
    }
    void submit.run(async () => {
      await o.send(text);
      area.value = "";
      if (o.draft) saveDraft(o.draft, "");
      autoGrow(area);
      count.sync();
    });
  };
  const changed = (): void => {
    autoGrow(area);
    count.sync();
    submit.clear();
    if (o.draft) saveDraft(o.draft, area.value);
  };
  area.addEventListener("input", changed);
  area.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      go();
    }
  });
  send.addEventListener("click", go);
  const root = h(
    "div.fm-composer",
    null,
    area,
    h(
      "div.fm-composer__row",
      null,
      note,
      count.el,
      o.onCancel && h("button.fm-btn", { onclick: o.onCancel }, t("common.cancel")),
      send
    )
  );
  requestAnimationFrame(() => autoGrow(area));
  return {
    root,
    focus: () => area.focus(),
    insert(text) {
      // Pressed twice: the quote is already waiting for an answer.
      if (area.value.trimEnd().endsWith(text.trimEnd())) return area.focus();
      area.value = area.value.trim() ? `${area.value.trimEnd()}\n\n${text}` : text;
      changed();
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
    },
  };
}

/** New topic: category, title with a look for existing topics, and the first post. */
export function createTopicForm(o: {
  api: ForumApi;
  admin: boolean;
  category: ForumCategory | null;
  onOpenThread: (id: number) => void;
  onPosted: (w: ForumWritten) => void;
}): HTMLElement {
  let category: ForumCategory | null = o.category === "news" && !o.admin ? null : o.category;
  const choices = FORUM_CATEGORIES.filter((c) => c !== "news" || o.admin);
  const hint = h("p.fm-hint");
  const chips = h(
    "div.fm-chips",
    { role: "radiogroup", "aria-label": t("forum.new.category") },
    ...choices.map((c) =>
      h(
        "button.fm-chip",
        {
          role: "radio",
          "data-cat": c,
          onclick: () => {
            category = c;
            syncChips();
            submit.clear();
          },
        },
        categoryName(c)
      )
    )
  );
  function syncChips(): void {
    for (const el of chips.children) {
      el.setAttribute("aria-checked", String((el as HTMLElement).dataset.cat === category));
    }
    hint.textContent = category ? t(`forum.new.hint.${category}`) : t("forum.new.pick");
  }

  const title = h("input.fm-input", {
    type: "text",
    maxLength: FORUM_TITLE_MAX,
    placeholder: t("forum.new.title"),
    "aria-label": t("forum.new.title"),
    value: loadDraft("new-title"),
  });
  const similar = h("div.fm-similar", { hidden: true });
  const area = h("textarea.fm-input.fm-input--tall", {
    rows: 4,
    maxLength: FORUM_BODY_MAX,
    placeholder: t("forum.new.body"),
    "aria-label": t("forum.new.body"),
    value: loadDraft("new-body"),
  });
  const send = h("button.fm-btn.fm-btn--primary", null, t("forum.new.post"));
  const note = h("p.fm-error", { role: "alert", hidden: true });
  const count = counter(area, FORUM_BODY_MAX);
  const submit = submitter(send, note, t("forum.new.post"));

  let timer: ReturnType<typeof setTimeout> | undefined;
  let seq = 0;
  async function lookForSimilar(): Promise<void> {
    const mine = ++seq;
    const text = title.value.trim();
    const found = text.length < 6 ? [] : (await o.api.similar(text).catch(() => ({ threads: [] }))).threads;
    if (mine !== seq) return;
    similar.hidden = found.length === 0;
    similar.replaceChildren(
      h("span.fm-similar__label", null, t("forum.new.similar")),
      ...found.map((s) =>
        h("button.fm-similar__item", { onclick: () => o.onOpenThread(s.id) }, h("span", null, s.title), statusTag(s.status))
      )
    );
  }
  title.addEventListener("input", () => {
    saveDraft("new-title", title.value);
    submit.clear();
    clearTimeout(timer);
    timer = setTimeout(() => void lookForSimilar(), 350);
  });
  title.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      area.focus();
    }
  });
  area.addEventListener("input", () => {
    saveDraft("new-body", area.value);
    autoGrow(area);
    count.sync();
    submit.clear();
  });
  const go = (): void => {
    void submit.run(async () => {
      if (!category) throw new ForumError("bad_category");
      const w = await o.api.createThread({ category, title: title.value, body: area.value });
      saveDraft("new-title", "");
      saveDraft("new-body", "");
      o.onPosted(w);
    });
  };
  area.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      go();
    }
  });
  send.addEventListener("click", go);
  syncChips();
  if (title.value) void lookForSimilar();
  requestAnimationFrame(() => autoGrow(area));
  return h("div.fm-topic-form", null, chips, hint, title, similar, area, h("div.fm-composer__row", null, note, count.el, send));
}

/** Small like button that updates at once and puts itself back if the server disagrees. */
export function likeButton(o: {
  likes: number;
  liked: boolean;
  own: boolean;
  signedIn: boolean;
  set: (on: boolean) => Promise<{ likes: number }>;
}): HTMLElement {
  let { likes, liked } = o;
  let busy = false;
  const num = h("span");
  const btn = h("button.fm-act.fm-like", { disabled: o.own || !o.signedIn }, icon("heart", 16), num);
  const sync = (): void => {
    num.textContent = likes ? String(likes) : "";
    btn.setAttribute("aria-pressed", String(liked));
    btn.setAttribute("aria-label", t("forum.likeCount", { count: likes }));
    btn.title = o.own ? t("forum.likeCount", { count: likes }) : t("forum.like");
  };
  btn.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    const before = { likes, liked };
    liked = !liked;
    likes += liked ? 1 : -1;
    sync();
    try {
      likes = (await o.set(liked)).likes;
    } catch (err) {
      ({ likes, liked } = before);
      btn.title = errorText(err);
    }
    busy = false;
    sync();
  });
  sync();
  return btn;
}

export function threadMeta(th: ForumThread): Node[] {
  return [
    categoryTag(th.category),
    h("span", null, th.replies ? th.lastBy : th.author.name),
    timeEl(th.lastPostAt),
    h(
      "span.fm-num",
      { title: t("forum.replyCount", { count: th.replies }) },
      icon("comment", 13),
      String(th.replies)
    ),
  ];
}

export function threadTitle(th: ForumThread): Node[] {
  return [
    ...(th.pinned ? [icon("pin", 14)] : []),
    ...(th.locked ? [icon("lock", 14)] : []),
    h("span", null, th.release ? t("updates.whatsNew", { version: th.release }) : th.title),
  ];
}

/** "3 new", "New", or nothing. */
export function threadFlag(th: ForumThread): HTMLElement | null {
  if (th.state !== "ok") return h("span.fm-flag.fm-flag--held", null, t(`forum.state.${th.state}`));
  if (th.unread) return h("span.fm-flag", null, t("forum.unreadCount", { count: th.unread }));
  return th.isNew ? h("span.fm-flag", null, t("forum.newFlag")) : null;
}

export function emptyState(text: string, action?: HTMLElement): HTMLElement {
  return h("div.fm-empty", null, h("p", null, text), action);
}

export function skeleton(rows: number): HTMLElement {
  return h(
    "div.fm-skeletons",
    { "aria-busy": "true", "aria-label": t("forum.loading") },
    ...Array.from({ length: rows }, () => h("div.fm-skeleton"))
  );
}
