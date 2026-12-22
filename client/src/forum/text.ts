/** Post text to safe pieces. Plain text in; no HTML is ever parsed, so there is nothing to escape. */

export type ForumInline =
  | { type: "text"; text: string }
  | { type: "link"; text: string; href: string }
  | { type: "mention"; name: string };

export type ForumBlock = { type: "quote" | "text"; lines: ForumInline[][] };

const TOKEN_RE = /(https?:\/\/[^\s<>"']+)|(^|[^\w@])@([a-zA-Z0-9]{1,12})(?!\w)/g;

/** Punctuation that ends a sentence, not the address; a closing bracket only when it has no partner. */
function trimUrl(url: string): string {
  let u = url.replace(/[.,;:!?…]+$/u, "");
  while (u.endsWith(")") && u.split(")").length > u.split("(").length) u = u.slice(0, -1);
  return u;
}

export function parseForumLine(line: string): ForumInline[] {
  const out: ForumInline[] = [];
  let last = 0;
  const text = (s: string): void => {
    if (s) out.push({ type: "text", text: s });
  };
  for (const m of line.matchAll(TOKEN_RE)) {
    const at = m.index;
    if (m[1]) {
      const url = trimUrl(m[1]);
      let href = "";
      try {
        const u = new URL(url);
        // "https://nimiq.com@evil.example" reads as one site and opens another.
        if (!u.username && !u.password) href = u.href;
      } catch {
        /* not an address after all */
      }
      if (!href) continue;
      text(line.slice(last, at));
      out.push({ type: "link", text: url, href });
      last = at + url.length;
    } else {
      const lead = m[2] ?? "";
      text(line.slice(last, at + lead.length));
      out.push({ type: "mention", name: m[3]! });
      last = at + m[0].length;
    }
  }
  text(line.slice(last));
  return out;
}

export function parseForumBody(body: string): ForumBlock[] {
  const blocks: ForumBlock[] = [];
  for (const raw of body.split("\n")) {
    const quoted = raw.startsWith(">");
    const type = quoted ? "quote" : "text";
    const line = quoted ? raw.replace(/^>\s?/, "") : raw;
    const tail = blocks[blocks.length - 1];
    if (tail?.type === type) tail.lines.push(parseForumLine(line));
    // A blank line around a quote is only there to end it.
    else if (line.trim() || quoted) blocks.push({ type, lines: [parseForumLine(line)] });
  }
  for (const b of blocks) while (b.lines.length > 1 && b.lines[b.lines.length - 1]!.length === 0) b.lines.pop();
  return blocks;
}

/** The start of a reply that quotes `body`: its own words only, cut to a few lines. */
export function quoteForReply(name: string, body: string): string {
  const own = body
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith(">"))
    .join(" ");
  const cut = own.length > 180 ? `${own.slice(0, 180).trimEnd()}…` : own;
  return `> ${name}: ${cut}\n\n`;
}
