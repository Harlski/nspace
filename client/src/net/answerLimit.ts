/** After this long no answer comes any more: the connection died without a word. */
const ANSWER_LIMIT_MS = 15_000;

/** For a request that may be made twice. An old browser without it goes on waiting. */
export const answerLimit = (): AbortSignal | undefined => AbortSignal.timeout?.(ANSWER_LIMIT_MS);
