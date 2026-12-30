import { isHallRunRoom } from "../../connected/hallTypes.js";
import { $, el } from "../dom.js";
import { field, openPanel, RangeField } from "../panel.js";
import type { Person } from "../people.js";
import type { Watching } from "../sessionView.js";
import { keepAwake } from "../smallScreen.js";
import { ClipCamera, MOVES, type Move } from "./camera.js";
import { Disguise } from "./disguise.js";
import { breathe, canEncode, CLIP, encodeClip } from "./encode.js";
import { drawTitle } from "./title.js";

const MAX_MS = 3 * 60_000;
/** The picture is drawn at half size with two dots for each: names stay as big as on a phone. */
const HOST = { width: CLIP.width / 2, height: CLIP.height / 2, dots: 2 } as const;
/** Blocks and pictures of players get this long to appear before the first picture is taken. */
const SETTLE_MS = 1500;
const MAX_SETTLE_MS = 20_000;

/** On a phone a saved file is hard to find again, so there it goes straight to the app it is for. */
function shareButton(file: File): HTMLElement[] {
  if (!matchMedia("(pointer: coarse)").matches || !navigator.canShare?.({ files: [file] })) return [];
  return [el("button", { type: "button", className: "rp-go", textContent: "Share the video", onclick: () => void navigator.share({ files: [file] }).catch(() => {}) })];
}

/** The Clip maker: an upright video of a time in a recorded room, with a camera of its own. */
export function openClipPanel(w: Watching, title: string): void {
  const { stage, timeline } = w;
  const disguise = new Disguise();
  const camera = new ClipCamera(stage.getView());
  const box = $("stage");
  const host = $("canvas");
  const words = el("canvas", { width: CLIP.width, height: CLIP.height, className: "rp-words" });
  const following = stage.follow;
  let speed = 1;
  let making: AbortController | null = null;

  // --- the upright picture
  const fit = (): void => {
    const k = Math.min((box.clientWidth - 24) / HOST.width, (box.clientHeight - 24) / HOST.height);
    box.style.setProperty("--clip-k", String(Math.max(0.1, k)));
  };
  const resized = new ResizeObserver(fit);
  box.classList.add("is-clip");
  box.append(words);
  resized.observe(box);
  fit();
  stage.setDots(HOST.dots);
  stage.setOverlays(false);

  const drawWords = (): void => {
    const g = words.getContext("2d")!;
    g.clearRect(0, 0, words.width, words.height);
    drawTitle(g, text.value, isHallRunRoom(timeline.partAt(w.time())?.roomId ?? ""));
  };

  // --- controls
  const text = el("input", { maxLength: 90, value: title, oninput: drawWords });
  const range = new RangeField({ t0: timeline.start, t1: timeline.end }, { start: timeline.start, now: w.time, seek: w.seek, maxMs: MAX_MS });
  const move = el("select", { onchange: () => (camera.move = move.value as Move) }, ...Object.entries(MOVES).map(([value, name]) => el("option", { value, textContent: name })));
  const faster = el("select", { onchange: () => w.setSpeed((speed = Number(faster.value))) }, ...[0.25, 0.5, 1, 2, 4, 8].map((n) => el("option", { value: String(n), textContent: `${n}×`, selected: n === 1 })));
  const follow = el("input", { type: "checkbox", checked: following, onchange: () => stage.setFollow(follow.checked) });
  const agreed = el("input", { type: "checkbox", checked: true, onchange: () => disguise.setShowAgreed(agreed.checked) });
  const agreedText = el("span", {});
  const preview = el("button", { type: "button", textContent: "Preview", onclick: () => {
    w.seek(range.value.t0);
    w.setPlaying(true);
  } });
  const make = el("button", { type: "button", className: "rp-go", textContent: "Make the video", onclick: () => void start() });
  const stop = el("button", { type: "button", textContent: "Stop", hidden: true, onclick: () => making?.abort() });
  const bar = el("progress", { max: 1, value: 0, hidden: true });
  const said = el("p", { className: "rp-said" });
  let link = "";

  /** How far into the Clip `t` is, 0–1. */
  const progress = (t: number): number => {
    const { t0, t1 } = range.value;
    return Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  };

  let agreedSig = "";
  const sayWhoAgreed = (people: ReadonlyMap<string, Person>): void => {
    const real = [...people.values()].filter((p) => !p.bot && !p.hidden);
    const names = real.filter((p) => p.inVideos).map((p) => p.name);
    const sig = `${real.length}|${names.join("|")}`;
    if (sig === agreedSig) return;
    agreedSig = sig;
    agreed.disabled = names.length === 0;
    agreedText.textContent = names.length === 0 ? "Nobody here agreed to show their name" : `Show the names and messages of those who agreed: ${names.join(", ")}`;
  };

  w.clip = {
    scene: (scene) => {
      sayWhoAgreed(scene.people);
      const out = disguise.scene(scene);
      stage.game.setPlayersWithoutNameTag(disguise.withoutName);
      return out;
    },
    alias: (address) => disguise.alias(address),
    beforeFrame: (t) => stage.setView(camera.at(progress(t), stage.getView())),
  };

  /** Draws the Clip picture by picture, however long each takes, on a clock of its own. */
  async function render(signal: AbortSignal, onProgress: (f: number) => void): Promise<Blob | null> {
    const { t0, t1 } = range.value;
    const frames = Math.max(1, Math.round(((t1 - t0) / speed / 1000) * CLIP.fps));
    const out = el("canvas", { width: CLIP.width, height: CLIP.height });
    const g = out.getContext("2d", { alpha: false })!;
    const picture = host.querySelector("canvas")!;
    const realNow = performance.now.bind(performance);
    const base = realNow();
    let clock = base;
    const step = async (t: number, ms: number): Promise<void> => {
      clock += ms;
      const waitedFrom = realNow();
      w.seek(t);
      while (!w.show(t, speed)) {
        if (signal.aborted) return;
        if (realNow() - waitedFrom > MAX_SETTLE_MS) throw new Error("the recording did not load");
        await breathe();
      }
      w.clip!.beforeFrame(t);
      stage.game.overlayView().requestFrame();
      stage.frame(ms / 1000);
    };
    // Everything in the game that moves by the clock of the page moves by the clock of the Clip.
    performance.now = () => clock;
    try {
      const from = realNow();
      do {
        await step(t0, 1000 / CLIP.fps);
        await breathe();
        if (signal.aborted) return null;
      } while (realNow() - from < SETTLE_MS || (!stage.game.overlayView().settled && realNow() - from < MAX_SETTLE_MS));
      return await encodeClip(
        out,
        frames,
        async (i) => {
          await step(t0 + (i * 1000 * speed) / CLIP.fps, 1000 / CLIP.fps);
          g.drawImage(picture, 0, 0, CLIP.width, CLIP.height);
          w.drawOver(g, CLIP.width, CLIP.height);
          g.drawImage(words, 0, 0);
        },
        onProgress,
        signal
      );
    } finally {
      performance.now = realNow;
    }
  }

  async function start(): Promise<void> {
    const { t0, t1 } = range.value;
    if (t1 - t0 > MAX_MS) {
      said.textContent = "That is too long for one Clip.";
      return;
    }
    making = new AbortController();
    const { signal } = making;
    const start = stage.getView();
    w.setPlaying(false);
    w.hold = true;
    keepAwake(true);
    form.inert = make.hidden = preview.hidden = true;
    stop.hidden = bar.hidden = false;
    said.textContent = "Drawing every picture. Leave this page open.";
    try {
      const video = await render(signal, (f) => (bar.value = f));
      if (link) URL.revokeObjectURL(link);
      if (video) {
        link = URL.createObjectURL(video);
        const name = `${text.value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "clip"}.mp4`;
        said.replaceChildren(
          el("a", { href: link, download: name, className: "rp-download", textContent: `Save the video (${Math.max(0.1, video.size / 1e6).toFixed(1)} MB)` }),
          ...shareButton(new File([video], name, { type: "video/mp4" })),
          " Watch all of it before you publish it: signs and other things players wrote in the room are in it. It has no sound."
        );
      } else said.textContent = "Stopped.";
    } catch (e) {
      console.error("[clip]", e);
      said.textContent = `Could not make the video: ${e instanceof Error ? e.message : "something went wrong"}.`;
    } finally {
      making = null;
      w.hold = false;
      keepAwake(false);
      form.inert = make.hidden = preview.hidden = false;
      stop.hidden = bar.hidden = true;
      bar.value = 0;
      stage.setView({ x: start.x, z: start.z });
      w.seek(t0);
    }
  }

  const form = el(
    "div",
    { className: "rp-form" },
    field("Title", text),
    range.root,
    field("Camera", move),
    field("Speed", faster),
    el("label", { className: "rp-check" }, follow, "Follow the player"),
    el("label", { className: "rp-check" }, agreed, agreedText),
    el("p", { className: "rp-hint", textContent: "The Clip begins with the view you see now. Drag and zoom to change it. Everybody else gets another picture, no name and no chat." })
  );
  const buttons = el("div", { className: "rp-buttons" }, preview, make, stop);
  void canEncode().then((can) => {
    if (can) return;
    make.disabled = true;
    said.textContent = "This browser cannot make videos. Use a recent Chrome or Edge.";
  });
  w.setSpeed(speed);
  drawWords();
  openPanel("Make a Clip", [form, buttons, bar, said], () => {
    making?.abort();
    w.clip = null;
    resized.disconnect();
    words.remove();
    box.classList.remove("is-clip");
    stage.game.setPlayersWithoutNameTag(new Set());
    stage.setOverlays(true);
    stage.setDots(null);
    if (link) URL.revokeObjectURL(link);
  });
}
