import assert from "node:assert/strict";
import test from "node:test";
import { Filter } from "bad-words";
import { censorChat, isProfane, isProfaneSignText } from "../src/profanityFilter.js";

/** The library as it ships, which tests one word at a time. */
const library = new Filter();
library.addWords("nimslut", "nimporn");

/** The library's own expressions, compiled once so that many texts can be compared. */
const perWord = library.list.map(
  (word) => new RegExp(`\\b${word.replace(/(\W)/g, "\\$1")}\\b`, "i")
);
const perWordIsProfane = (text: string): boolean => perWord.some((re) => re.test(text));

let seed = 7;
const rnd = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;

const LEET: Record<string, string> = { a: "@", s: "$", i: "1", o: "0", e: "3", t: "+" };
const VARIANTS: ((w: string) => string)[] = [
  (w) => w,
  (w) => w.toUpperCase(),
  (w) => `${w}x`,
  (w) => `x${w}`,
  (w) => `_${w}_`,
  (w) => `-${w}!`,
  (w) => `ä${w}ß`,
  (w) => `${w}́`,
  (w) => `${w}1`,
  (w) => `hi ${w} there`,
  (w) => `a\n${w}\tb`,
  (w) => [...w].join(" "),
  (w) => [...w].join("."),
  (w) => `${w.slice(0, 2)}​${w.slice(2)}`,
  (w) => w.replace(/[asioet]/gi, (c) => LEET[c.toLowerCase()]!),
  // Full-width letters, and letters that only fold to ASCII under Unicode case rules.
  (w) => w.replace(/[a-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)),
  (w) => w.replace(/k/gi, "K").replace(/s/gi, "ſ"),
  (w) => w.slice(0, -1),
  (w) => w.slice(1),
  (w) => w + w,
];
const CHARS = [..."abcdefghiklmnoprstuwyABCSTU013457 _-.*@$!;+(\n'éßſKя漢🙂́​"];

function randomText(): string {
  const parts = Array.from({ length: 1 + rnd(7) }, () =>
    rnd(3) === 0
      ? VARIANTS[rnd(VARIANTS.length)]!(library.list[rnd(library.list.length)]!)
      : Array.from({ length: rnd(9) }, () => CHARS[rnd(CHARS.length)]).join("")
  );
  return parts.join([" ", "", "_", ". ", "\n"][rnd(5)]);
}

test("every listed word gets the library's verdict in every spelling variant", () => {
  let hits = 0;
  for (const word of library.list) {
    for (const [i, variant] of VARIANTS.entries()) {
      const text = variant(word);
      const expected = perWordIsProfane(text);
      if (expected) hits++;
      assert.equal(isProfane(text), expected, `variant ${i} of ${JSON.stringify(word)}`);
    }
  }
  assert.ok(hits > library.list.length);
});

test("random text gets the library's verdict", () => {
  let hits = 0;
  for (let i = 0; i < 10_000; i++) {
    const text = randomText();
    const expected = perWordIsProfane(text);
    if (expected) hits++;
    assert.equal(isProfane(text), expected, JSON.stringify(text));
  }
  assert.ok(hits > 500 && hits < 9_500, `${hits} hits`);
});

/** The wanted result, worked out one entry at a time: listed spans masked, the rest as typed. */
function expectedCensor(text: string): { wasFiltered: boolean; censored: string } {
  if (!perWordIsProfane(text)) return { wasFiltered: false, censored: text };
  const masked = new Set<number>();
  for (const word of perWord) {
    const re = new RegExp(word.source, "gi");
    for (let m = re.exec(text); m; m = re.exec(text)) {
      for (let i = m.index; i < m.index + m[0].length; i++) masked.add(i);
      re.lastIndex = m.index + 1;
    }
  }
  for (const m of text.matchAll(/[a-z0-9]+/gi)) {
    if (!perWordIsProfane(m[0])) continue;
    for (let i = m.index; i < m.index + m[0].length; i++) masked.add(i);
  }
  const censored = text
    .split("")
    .map((c, i) => (masked.has(i) && /\S/.test(c) ? "*" : c))
    .join("");
  return { wasFiltered: true, censored };
}

test("every listed entry is masked and the text around it stays as typed", () => {
  const before = "my_name  🙂\n\t";
  const after = " (so_long)​  é\n";
  for (const word of library.list) {
    // Entries that end or start with a symbol count only next to a letter.
    const head = /^\w/.test(word) ? before : `${before}q`;
    const tail = /\w$/.test(word) ? after : `q${after}`;
    const text = head + word + tail;
    const out = censorChat(text);
    assert.equal(out.wasFiltered, true, word);
    assert.equal(out.censored, head + word.replace(/\S/g, "*") + tail, word);
    assert.equal(isProfane(out.censored), false, word);
  }
});

test("single listed words are masked as the library masks them", () => {
  for (const word of library.list.filter((w) => /^[a-z0-9]+$/i.test(w))) {
    for (const text of [word, `so ${word.toUpperCase()}, then`, `${word}! ${word}`]) {
      library.splitRegex.lastIndex = 0;
      assert.equal(censorChat(text).censored, library.clean(text), text);
    }
  }
});

test("random text: what is flagged is masked, the rest is untouched", () => {
  for (let i = 0; i < 3_000; i++) {
    const text = randomText();
    const { wasFiltered, censored } = censorChat(text);
    assert.deepEqual({ wasFiltered, censored }, expectedCensor(text), JSON.stringify(text));
    assert.equal(isProfane(censored), false, JSON.stringify(text));
  }
});

test("a long post full of listed entries takes a number of steps in line with its length", () => {
  const entries = library.list.filter((w) => /^\w.*\w$/.test(w));
  const post = (length: number): string => {
    let text = "";
    for (let i = 0; text.length < length; i++) text += `${entries[(i * 31) % entries.length]} `;
    return text.slice(0, length);
  };
  const exec = RegExp.prototype.exec;
  const steps = (text: string): number => {
    let n = 0;
    RegExp.prototype.exec = function (this: RegExp, s: string) {
      n++;
      return exec.call(this, s);
    };
    try {
      censorChat(text);
    } finally {
      RegExp.prototype.exec = exec;
    }
    return n;
  };
  const text = post(2_000);
  assert.deepEqual(censorChat(text).censored, expectedCensor(text).censored);
  const short = steps(text);
  const long = steps(post(20_000));
  assert.ok(short > 100 && short < 2 * text.length, `${short} steps`);
  assert.ok(long < short * 12, `${short} steps, then ${long}`);
});

test("a text is censored the same whatever came before it", () => {
  const texts = Array.from({ length: 60 }, randomText);
  const expected = texts.map(expectedCensor);
  assert.ok(expected.filter((e) => e.wasFiltered).length > 10);
  for (let i = 0; i < 20_000; i++) {
    const at = rnd(texts.length);
    const { wasFiltered, censored } = censorChat(texts[at]!);
    assert.deepEqual({ wasFiltered, censored }, expected[at], JSON.stringify(texts[at]));
  }
});

test("name and sign checks do not depend on earlier texts", () => {
  const texts = Array.from({ length: 300 }, randomText);
  const signs = texts.map(isProfaneSignText);
  const plain = texts.map(perWordIsProfane);
  for (let i = 0; i < 5_000; i++) {
    const at = rnd(texts.length);
    censorChat(texts[rnd(texts.length)]!);
    assert.equal(isProfaneSignText(texts[at]!), signs[at], JSON.stringify(texts[at]));
    assert.equal(isProfane(texts[at]!), plain[at], JSON.stringify(texts[at]));
  }
});
