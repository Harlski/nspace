/** The server repeats fewer (`CHAT_BACKLOG_MAX_LINES` in `rooms.ts`). */
const KEEP = 200;

/**
 * Room lines that are in the chat log. After a lost connection the server repeats the recent
 * ones, and only those that are not there yet are added.
 */
export class ShownLines {
  private readonly keys = new Set<string>();

  /** False if the line is there already. */
  add(line: { fromAddress: string; text: string; at: number }): boolean {
    const key = `${line.at} ${line.fromAddress} ${line.text}`;
    if (this.keys.has(key)) return false;
    this.keys.add(key);
    if (this.keys.size > KEEP) this.keys.delete(this.keys.values().next().value!);
    return true;
  }

  clear(): void {
    this.keys.clear();
  }
}
