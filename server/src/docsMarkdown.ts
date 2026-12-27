/**
 * Markdown to HTML for the public docs (`docsPages.ts`): headings, paragraphs, lists, tables, quotes,
 * images and code. For files of this repository only. Everything is escaped, HTML is not passed on.
 *
 * Two additions: a ```flow block (`title | text` for each step) becomes a row of steps, and a table
 * cell that is only Yes, No or Not yet becomes a badge.
 */
export type DocHeading = { id: string; text: string };
export type RenderedDoc = { title: string; html: string; headings: DocHeading[] };

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Same ids as GitHub, so that links to a heading work in both places. */
export const headingId = (text: string): string =>
  text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");

function inline(s: string): string {
  // Code is put aside first: nothing inside it is formatted.
  const code: string[] = [];
  return esc(s.replace(/`([^`]+)`/g, (_all, c: string) => `\u0001${code.push(`<code>${esc(c)}</code>`) - 1}\u0001`))
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy"/>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, text: string, href: string) =>
      /^(https?:\/\/|\/|#)/.test(href)
        ? `<a href="${href}"${href.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${text}</a>`
        : text
    )
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\u0001(\d+)\u0001/g, (_all, n: string) => code[Number(n)]!);
}

/** Cells of a table row. A bar inside code belongs to the cell. */
const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .replace(/`[^`]*`/g, (c) => c.replace(/\|/g, "\u0000"))
    .split("|")
    .map((c) => c.replace(/\u0000/g, "|").trim());

const BADGES: Record<string, string> = { Yes: "yes", No: "no", "Not yet": "later" };

function table(rows: string[]): string {
  const [head, , ...body] = rows.map(cells);
  const row = (tag: "th" | "td", r: string[]): string =>
    `<tr>${r.map((c) => `<${tag}>${BADGES[c] ? `<span class="doc-badge doc-badge--${BADGES[c]}">${c}</span>` : inline(c)}</${tag}>`).join("")}</tr>`;
  const headHtml = head!.some(Boolean) ? `<thead>${row("th", head!)}</thead>` : "";
  return `<div class="doc-table"><table>${headHtml}<tbody>${body.map((r) => row("td", r)).join("")}</tbody></table></div>`;
}

function flow(lines: string[]): string {
  const steps = lines.filter((l) => l.trim()).map((l) => {
    const [title, ...text] = l.split("|");
    return `<li><strong>${inline(title!.trim())}</strong><span>${inline(text.join("|").trim())}</span></li>`;
  });
  return `<ol class="doc-flow">${steps.join("")}</ol>`;
}

const LIST = /^(?:([-*])|\d+\.)\s+(.*)$/;
const STARTS_BLOCK = /^(#{1,4}\s|```|>|\||[-*]\s|\d+\.\s)/;

export function renderDoc(markdown: string): RenderedDoc {
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const out: string[] = [];
  const headings: DocHeading[] = [];
  let title = "";
  let i = 0;
  const takeWhile = (test: (l: string) => boolean): string[] => {
    const from = i;
    while (i < lines.length && test(lines[i]!)) i++;
    return lines.slice(from, i);
  };
  while (i < lines.length) {
    const line = lines[i]!;
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (!line.trim()) {
      i++;
    } else if (heading) {
      const level = heading[1]!.length;
      const text = heading[2]!.replace(/`/g, "");
      if (level === 1) title = text;
      if (level === 2) headings.push({ id: headingId(text), text });
      out.push(`<h${level} id="${headingId(text)}">${inline(heading[2]!)}</h${level}>`);
      i++;
    } else if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      i++;
      const code = takeWhile((l) => !l.startsWith("```"));
      i++;
      out.push(lang === "flow" ? flow(code) : `<div class="doc-code"><pre><code>${esc(code.join("\n"))}</code></pre></div>`);
    } else if (line.startsWith("|")) {
      out.push(table(takeWhile((l) => l.startsWith("|"))));
    } else if (line.startsWith(">")) {
      out.push(`<blockquote><p>${inline(takeWhile((l) => l.startsWith(">")).map((l) => l.replace(/^>\s?/, "")).join(" "))}</p></blockquote>`);
    } else if (LIST.test(line)) {
      const tag = LIST.exec(line)![1] ? "ul" : "ol";
      const items = takeWhile((l) => LIST.test(l)).map((l) => `<li>${inline(LIST.exec(l)![2]!)}</li>`);
      out.push(`<${tag}>${items.join("")}</${tag}>`);
    } else {
      const first = lines[i++]!;
      const text = [first, ...takeWhile((l) => l.trim() !== "" && !STARTS_BLOCK.test(l))].join(" ");
      out.push(/^!\[[^\]]*\]\([^)]+\)$/.test(text.trim()) ? `<figure>${inline(text.trim())}</figure>` : `<p>${inline(text)}</p>`);
    }
  }
  return { title, html: out.join("\n"), headings };
}
