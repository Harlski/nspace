/**
 * Whether this page is the one that X loads into a post (docs/games-in-posts.md). The room has all of it there, and
 * whatever needs an account or another page opens in a tab of its own. Part of every page, so keep it small.
 */
export const inPost = (): boolean => location.pathname === "/play.html";

/** From the game to the page around it in the app of X: they want all of Nimiq Space (`around.ts`). */
export const OUT = "nspace:out";

/** All of Nimiq Space, in a tab of its own. A link, because those are looked after everywhere (`entry.ts`). */
export function openSpace(): void {
  const link = Object.assign(document.createElement("a"), { href: "/", target: "_blank", rel: "noopener" });
  document.body.append(link);
  link.click();
  link.remove();
}

/** With less of it on the screen, nobody looks at it any more. */
const SEEN = 0.2;

const listeners = new Set<(seen: boolean) => void>();
let onScreen = true;
let watching = false;
const isSeen = (): boolean => onScreen && !document.hidden;

/** Calls back whenever somebody scrolls the post away or comes back to it. The same counts for the tab. */
function onSeen(listener: (seen: boolean) => void): () => void {
  if (!watching) {
    watching = true;
    const tell = (): void => {
      for (const l of [...listeners]) l(isSeen());
    };
    document.addEventListener("visibilitychange", tell);
    // Also through the pages of X around it.
    new IntersectionObserver(([e]) => {
      onScreen = !e || e.intersectionRatio >= SEEN;
      tell();
    }, { threshold: [0, SEEN, 1] }).observe(document.documentElement);
  }
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Once, after nobody has looked at it for so long. */
export function onAway(ms: number, away: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tell = (seen: boolean): void => {
    clearTimeout(timer);
    timer = seen ? undefined : setTimeout(away, ms);
  };
  const stop = onSeen(tell);
  tell(isSeen());
  return () => {
    clearTimeout(timer);
    stop();
  };
}

/** As soon as somebody looks at it. */
export function seen(): Promise<void> {
  if (isSeen()) return Promise.resolve();
  return new Promise((done) => {
    const stop = onSeen((now) => {
      if (!now) return;
      stop();
      done();
    });
  });
}
