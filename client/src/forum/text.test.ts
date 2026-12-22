import { describe, expect, it } from "vitest";
import { parseForumBody, parseForumLine, quoteForReply } from "./text.js";

describe("forum text", () => {
  it("links addresses without swallowing punctuation", () => {
    expect(parseForumLine("see https://nimiq.space/forum. ok")).toEqual([
      { type: "text", text: "see " },
      { type: "link", text: "https://nimiq.space/forum", href: "https://nimiq.space/forum" },
      { type: "text", text: ". ok" },
    ]);
    const wiki = parseForumLine("(https://a.com/x_(y))").find((p) => p.type === "link");
    expect(wiki).toMatchObject({ text: "https://a.com/x_(y)" });
  });

  it("never links script or disguised addresses", () => {
    for (const s of ["javascript:alert(1)", "https://nimiq.com@evil.example/x", "data:text/html,x"]) {
      expect(parseForumLine(s).some((p) => p.type === "link")).toBe(false);
      expect(parseForumLine(s).map((p) => (p.type === "text" ? p.text : "")).join("")).toBe(s);
    }
  });

  it("finds mentions but not email addresses", () => {
    expect(parseForumLine("hi @Bob, mail a@b.com").filter((p) => p.type === "mention")).toEqual([
      { type: "mention", name: "Bob" },
    ]);
    expect(parseForumLine("@a @b").filter((p) => p.type === "mention")).toHaveLength(2);
  });

  it("groups quotes and text", () => {
    const blocks = parseForumBody("> Ann: hello\n\nyes\nindeed");
    expect(blocks.map((b) => [b.type, b.lines.length])).toEqual([
      ["quote", 1],
      ["text", 2],
    ]);
  });

  it("quotes only the author's own words", () => {
    expect(quoteForReply("Ann", "> Bob: old\n\nnew words")).toBe("> Ann: new words\n\n");
  });
});
