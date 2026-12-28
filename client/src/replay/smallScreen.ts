import { $, SMALL_SCREEN } from "./dom.js";

/** What goes into the sheet behind "More" where the screen has no room for it. */
const PLACES = {
  sheetView: () => [$("everyone"), $("theirs"), $("top"), $("turnLeft"), $("turnRight")],
  sheetSet: () => [$("metric").parentElement!, $("skip").parentElement!],
  sheetDo: () => [$("mark"), $("clip"), $("askAi"), $("copy")],
} as const;
/** These are done with one tap, so the sheet goes away with it. */
const DONE_AFTER = ["mark", "clip", "askAi"];

/** Moves the controls of a visit into the sheet and back out, as the screen gets smaller or larger. */
export function wireSmallScreen(): void {
  const sheet = $<HTMLDialogElement>("sheet");
  const moves = Object.entries(PLACES).flatMap(([slot, all]) =>
    all().map((control) => {
      const home = document.createComment("");
      control.before(home);
      return { control, home, slot: $(slot) };
    })
  );
  const small = matchMedia(SMALL_SCREEN);
  const place = (): void => {
    if (!small.matches) sheet.close();
    for (const { control, home, slot } of moves) {
      if (small.matches) slot.append(control);
      else home.after(control);
    }
  };
  small.addEventListener("change", place);
  place();
  $("more").addEventListener("click", () => sheet.showModal());
  $("sheetClose").addEventListener("click", () => sheet.close());
  // All of the dialog is covered by what is in it, so a tap on the dialog itself was beside it.
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet || DONE_AFTER.includes((e.target as HTMLElement).id)) sheet.close();
  });
  for (const id of ["who", "now"]) {
    $(id).addEventListener("click", (e) => {
      if (!(e.target instanceof HTMLAnchorElement)) $(id).classList.toggle("is-open");
    });
  }
}

let lock: WakeLockSentinel | null = null;
let awake = false;

/** A phone turns its screen off after a while without a touch, and with it the replay. */
export function keepAwake(on: boolean): void {
  awake = on;
  if (!on) {
    void lock?.release().catch(() => {});
    lock = null;
  } else if (!lock) void take();
}

async function take(): Promise<void> {
  const got = await navigator.wakeLock?.request("screen").catch(() => null);
  if (!got) return;
  if (!awake || lock) return void got.release().catch(() => {});
  lock = got;
  got.addEventListener("release", () => {
    if (lock === got) lock = null;
  });
}

// The browser lets go of it whenever the page is out of sight.
document.addEventListener("visibilitychange", () => {
  if (awake && !lock && document.visibilityState === "visible") void take();
});
