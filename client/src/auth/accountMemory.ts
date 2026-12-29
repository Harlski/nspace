/**
 * The last answer to one question a panel asks the server, kept while the page lives, so that the
 * panel can show it at once and ask again quietly. It belongs to one account: signing in or out,
 * and removing a saved account, drop everything (`forgetAccountMemory`).
 */
const memories = new Set<{ forget: () => void }>();

export function forgetAccountMemory(): void {
  for (const m of memories) m.forget();
}

export type AccountMemory<T> = {
  /** The last answer this account got, however old. */
  known: (token: string | null) => { data: T; at: number } | null;
  /** Answered less than `maxAgeMs` ago, and nothing changed since. */
  isFresh: (token: string | null, maxAgeMs: number) => boolean;
  /** An answer that is fresh in that sense. Everybody who asks at the same time shares one request. */
  get: (token: string, maxAgeMs: number) => Promise<T>;
  /**
   * Something changed on the server: what we have, and what is on its way, is out of date. Pass
   * `change` when the server said what changed, to have it in what is known until the next answer.
   */
  changed: (change?: (data: T) => T) => void;
};

export function createAccountMemory<T>(ask: (token: string) => Promise<T>): AccountMemory<T> {
  let last: { token: string; data: T; at: number; outdated: boolean } | null = null;
  let asking: { token: string; answer: Promise<T> } | null = null;
  /** Counted up when what we asked for earlier is out of date, or belongs to an account that is gone. */
  let changes = 0;
  let accounts = 0;

  const known: AccountMemory<T>["known"] = (token) =>
    last && last.token === token ? { data: last.data, at: last.at } : null;
  const isFresh: AccountMemory<T>["isFresh"] = (token, maxAgeMs) =>
    last !== null && last.token === token && !last.outdated && Date.now() - last.at < maxAgeMs;

  const get: AccountMemory<T>["get"] = (token, maxAgeMs) => {
    if (last && isFresh(token, maxAgeMs)) return Promise.resolve(last.data);
    if (asking?.token === token) return asking.answer;
    const [changesThen, accountsThen] = [changes, accounts];
    const mine = {
      token,
      answer: ask(token)
        .finally(() => {
          if (asking === mine) asking = null;
        })
        .then((data) => {
          if (accountsThen !== accounts) return data;
          // The server may have answered before the change: ask once more.
          if (changesThen !== changes) return get(token, maxAgeMs);
          last = { token, data, at: Date.now(), outdated: false };
          return data;
        }),
    };
    asking = mine;
    return mine.answer;
  };

  const changed: AccountMemory<T>["changed"] = (change = (data) => data) => {
    changes += 1;
    asking = null;
    if (last) last = { ...last, data: change(last.data), outdated: true };
  };
  memories.add({
    forget: () => {
      accounts += 1;
      asking = null;
      last = null;
    },
  });
  return { known, isFresh, get, changed };
}
