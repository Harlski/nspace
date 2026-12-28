/**
 * On a phone the chat makes room for a game and comes back after it. What the player does with the
 * chat in the meantime counts more, and none of this is remembered for the next visit.
 */
export type FoldingChat = {
  isClosed: () => boolean;
  isTyping: () => boolean;
  set: (closed: boolean) => void;
};

export function chatFold(chat: FoldingChat) {
  let now: "no" | "after typing" | "folded" = "no";
  const fold = (): void => {
    now = "folded";
    chat.set(true);
  };
  return {
    start(): void {
      if (now !== "no" || chat.isClosed()) return;
      // Closing the chat would take the keyboard away in the middle of a word.
      if (chat.isTyping()) now = "after typing";
      else fold();
    },
    stoppedTyping(): void {
      if (now === "after typing") fold();
    },
    /** The player opened or closed the chat. */
    byPlayer(): void {
      now = "no";
    },
    end(): void {
      const was = now;
      now = "no";
      if (was === "folded") chat.set(false);
    },
    isFolded: (): boolean => now === "folded",
  };
}
