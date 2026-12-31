/** What whoever invites can change about their game (`worlds/shared/rules.ts`), and how the others in it see that. */
import { t } from "@nspace/i18n";
import { button, el } from "./coursesDom.js";
import type { HallGameId } from "./hallTypes.js";
import { RULES, SEED_MAX, isCustom, plainSeed, readRules, ruleOf, type HallRules, type RuleKey } from "./worlds/shared/rules.js";

/** They are still typing. */
const TYPING_MS = 600;

const minutes = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export const ruleText = (key: RuleKey, value: number): string => (key === "pace" ? `×${(value / 100).toLocaleString()}` : key === "time" ? minutes(value) : String(value));

/** "Speed ×1.25", for everybody who is in the game. */
export function rulesSaid(game: HallGameId, rules: HallRules): string[] {
  const keys = Object.keys(RULES[game] ?? {}) as RuleKey[];
  return [
    ...keys.filter((k) => rules[k] !== undefined).map((k) => `${t(`hall.rule.${k}`)} ${ruleText(k, rules[k]!)}`),
    ...(rules.seed ? [`${t("hall.rule.seed")} ${rules.seed}`] : []),
  ];
}

export class RulesPanel {
  readonly root = el("div", "cwx-rules");
  private readonly rows = el("div", "cwx-rules__rows");
  private readonly seed = el("input", "cwx-rules__seed");
  private readonly says = el("p", "cwx-rules__says");
  private readonly usual: HTMLButtonElement;
  private game: HallGameId | null = null;
  /** As they are on this screen: a press shows at once. */
  private rules: HallRules = {};
  private typing = 0;

  constructor(private readonly set: (rules: HallRules) => void, done: () => void) {
    Object.assign(this.seed, { type: "text", maxLength: SEED_MAX, autocomplete: "off", spellcheck: false, enterKeyHint: "done" });
    this.seed.addEventListener("input", () => {
      const plain = plainSeed(this.seed.value);
      if (plain !== this.seed.value) this.seed.value = plain;
      window.clearTimeout(this.typing);
      this.typing = window.setTimeout(() => this.typed(), TYPING_MS);
    });
    this.seed.addEventListener("change", () => this.typed());
    this.seed.addEventListener("keydown", (e) => {
      // Nothing that is typed is for the game behind it.
      if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation();
      if (e.key === "Enter") this.seed.blur();
    });
    this.usual = button("usual", "cw-btn", t("hall.rules.usual"), () => this.say({}));
    this.root.append(
      this.rows,
      this.says,
      el("div", "cwx-in__buttons cwx-in__last", button("rules-done", "cw-btn cw-btn--primary", t("hall.rules.done"), () => {
        this.typed();
        done();
      }), this.usual)
    );
  }

  /** As the server says it. */
  show(game: HallGameId, rules: HallRules): void {
    if (this.game !== game) {
      this.game = game;
      this.rows.replaceChildren(
        ...(Object.keys(RULES[game] ?? {}) as RuleKey[]).map((key) => this.row(key)),
        el("label", "cwx-rule", el("span", "", el("strong", "", t("hall.rule.seed")), el("span", "", t("hall.rule.seed.about"))), this.seed)
      );
    }
    this.rules = rules;
    if (document.activeElement !== this.seed) this.seed.value = rules.seed ?? "";
    this.mark();
  }

  private row(key: RuleKey): HTMLElement {
    const choices = el("div", "cwx-rule__of", ...RULES[this.game!]![key]!.of.map((value) => {
      const b = button(`${key}-${value}`, "cwx-mode", ruleText(key, value), () => this.say({ ...this.rules, [key]: value }));
      b.setAttribute("role", "radio");
      return b;
    }));
    choices.setAttribute("role", "radiogroup");
    choices.setAttribute("aria-label", t(`hall.rule.${key}`));
    return el("div", "cwx-rule", el("strong", "", t(`hall.rule.${key}`)), choices);
  }

  private typed(): void {
    window.clearTimeout(this.typing);
    const seed = plainSeed(this.seed.value).trimEnd();
    if (seed !== (this.rules.seed ?? "")) this.say({ ...this.rules, seed });
  }
  private say(rules: HallRules): void {
    if (!this.game) return;
    window.clearTimeout(this.typing);
    this.rules = readRules(this.game, rules);
    if (!this.rules.seed && document.activeElement !== this.seed) this.seed.value = "";
    this.mark();
    this.set(this.rules);
  }

  private mark(): void {
    for (const b of this.rows.querySelectorAll<HTMLElement>("[role=radio]")) {
      const [key, value] = b.dataset.id!.split("-") as [RuleKey, string];
      b.setAttribute("aria-checked", String(ruleOf(this.game!, this.rules, key) === Number(value)));
    }
    const custom = isCustom(this.rules);
    this.usual.disabled = !custom;
    this.says.textContent = t(custom ? "hall.rules.forFun" : "hall.rules.about");
  }
}
