import { askAboutVisit, ReplayError } from "./api.js";
import { el } from "./dom.js";
import { openPanel } from "./panel.js";
import { clock } from "./timeline.js";

const KINDS = { good: "◆", trouble: "!", notable: "·" } as const;

/** What the AI makes of this visit, with moments to jump to. */
export async function openAiPanel(session: string, day: string | null, goTo: (ms: number) => void): Promise<void> {
  const body = el("div", { className: "rp-ai" }, el("p", { textContent: "Reading the visit. This can take a minute…" }));
  let open = true;
  openPanel("What the AI makes of it", [body], () => (open = false));
  try {
    const { summary, moments, improve } = await askAboutVisit(session, day);
    if (!open) return;
    body.replaceChildren(
      el("p", { textContent: summary }),
      el(
        "ol",
        { className: "rp-events" },
        ...moments.map((m) =>
          el(
            "li",
            { className: `is-${m.kind}` },
            el(
              "button",
              { type: "button", onclick: () => goTo(m.at * 1000) },
              el("span", { textContent: clock(m.at * 1000) }),
              el("span", {}, el("i", { textContent: KINDS[m.kind] }), m.what)
            )
          )
        )
      ),
      ...(improve ? [el("p", {}, el("b", { textContent: "Could be better: " }), improve)] : []),
      el("p", { className: "rp-hint", textContent: "Written by an AI from the log of this visit. It can be wrong, so watch before you act on it." })
    );
  } catch (e) {
    body.replaceChildren(el("p", { textContent: e instanceof ReplayError ? e.message : "The AI service did not answer. Try again." }));
  }
}
