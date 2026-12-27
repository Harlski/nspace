import type { Express, RequestHandler } from "express";

/**
 * Express 4 does not look at the promise of an async handler: an error in one ended the process
 * instead of the request. Call this before any route is added; such an error then gets the same
 * answer as one in an ordinary handler.
 */
export function answerAsyncErrors(app: Express): void {
  for (const method of ["get", "post", "put", "patch", "delete"] as const) {
    const add = app[method].bind(app) as (...args: unknown[]) => unknown;
    const wrapped = (...args: unknown[]): unknown =>
      add(...args.map((a) => (typeof a === "function" ? guarded(a as RequestHandler) : a)));
    app[method] = wrapped as never;
  }
}

function guarded(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    const result: unknown = handler(req, res, next);
    if (result instanceof Promise) result.catch(next);
  };
}
