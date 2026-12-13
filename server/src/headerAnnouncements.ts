/**
 * Header Announcements: short-lived lines that take over the in-game header marquee
 * (first producer: Nimiq Live draw winners through `/api/integrations/v1/events`).
 *
 * Live clients get each one pushed over the game WebSocket. This store keeps the ones
 * still running so a client that connects or polls mid-announcement still sees it.
 * Remaining time is sent instead of an absolute expiry, so client clock skew does not matter.
 */

export const HEADER_ANNOUNCEMENT_MAX_ACTIVE = 5;

export type HeaderAnnouncement = {
  id: string;
  text: string;
  durationMs: number;
};

export type ActiveHeaderAnnouncement = {
  id: string;
  text: string;
  remainingMs: number;
};

export function createHeaderAnnouncementStore(nowMs: () => number = Date.now) {
  let entries: Array<HeaderAnnouncement & { expiresAtMs: number }> = [];

  function prune(now: number): void {
    entries = entries.filter((e) => e.expiresAtMs > now);
  }

  return {
    add(a: HeaderAnnouncement): void {
      const now = nowMs();
      prune(now);
      entries.push({ ...a, expiresAtMs: now + a.durationMs });
      if (entries.length > HEADER_ANNOUNCEMENT_MAX_ACTIVE) {
        entries = entries.slice(-HEADER_ANNOUNCEMENT_MAX_ACTIVE);
      }
    },
    active(): ActiveHeaderAnnouncement[] {
      const now = nowMs();
      prune(now);
      return entries.map((e) => ({
        id: e.id,
        text: e.text,
        remainingMs: e.expiresAtMs - now,
      }));
    },
  };
}

export const headerAnnouncements = createHeaderAnnouncementStore();
