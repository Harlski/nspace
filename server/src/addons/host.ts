/**
 * Server addons: trusted modules from this repository that are switched on or off by name.
 *
 * An addon only observes. Its hooks receive labels and numbers, never the world, a player, a
 * connection or a message, and their results are ignored. An addon that throws is logged once
 * and switched off; the game goes on. With no addon running each hook is a loop over an empty
 * list. This module imports nothing from the game, so any module can call its hooks.
 */

export type ServerAddon = {
  /** Used in `SERVER_ADDONS` and in the admin route: lowercase letters, digits, `-`. */
  name: string;
  description: string;
  /** Begin with empty state. Also called when the addon is switched on again. */
  start?(): void;
  /** Release timers and memory. */
  stop?(): void;
  /** A piece of work took `ms`. Labels are fixed strings from the code, except `WS <message type>`. */
  onWork?(label: string, ms: number): void;
  /** One message from a client. `type` is client input: a plain word or `(other)`. */
  onMessageIn?(type: string, bytes: number): void;
  /** One message sent to `recipients` clients, `bytes` long for each. */
  onMessageOut?(type: string, bytes: number, recipients: number): void;
  /** JSON for admins. Must stay free of wallets, names and text written by players. */
  snapshot?(): unknown;
  /** Forget what was collected so far. */
  reset?(): void;
};

export type AddonState = "off" | "on" | "failed";

const known = new Map<string, { addon: ServerAddon; state: AddonState }>();
let running: readonly ServerAddon[] = [];

/** Run addon code. False when it threw, and the addon is then off. */
function guarded(addon: ServerAddon, run: () => void): boolean {
  try {
    run();
    return true;
  } catch (e) {
    running = running.filter((a) => a !== addon);
    known.get(addon.name)!.state = "failed";
    console.error(`[addons] ${addon.name} failed and is now off`, e);
    try {
      addon.stop?.();
    } catch {
      // One log line per failure is enough.
    }
    return false;
  }
}

export function registerAddon(addon: ServerAddon): void {
  if (known.has(addon.name)) throw new Error(`addon ${addon.name} is already registered`);
  known.set(addon.name, { addon, state: "off" });
}

export function listAddons(): { name: string; description: string; state: AddonState }[] {
  return [...known.values()].map(({ addon, state }) => ({
    name: addon.name,
    description: addon.description,
    state,
  }));
}

export function addonState(name: string): AddonState | null {
  return known.get(name)?.state ?? null;
}

/** Null for an unknown name, otherwise the state it ended up in. */
export function setAddonEnabled(name: string, enabled: boolean): AddonState | null {
  const entry = known.get(name);
  if (!entry) return null;
  const { addon } = entry;
  if (enabled && entry.state !== "on") {
    if (guarded(addon, () => addon.start?.())) {
      entry.state = "on";
      running = [...running, addon];
      console.log(`[addons] ${name} on`);
    }
  } else if (!enabled && entry.state === "on") {
    running = running.filter((a) => a !== addon);
    if (guarded(addon, () => addon.stop?.())) {
      entry.state = "off";
      console.log(`[addons] ${name} off`);
    }
  }
  return entry.state;
}

/** Switch on the names in a comma-separated list, such as the `SERVER_ADDONS` env var. */
export function enableAddons(list: string | undefined): void {
  for (const name of (list ?? "").split(",").map((s) => s.trim())) {
    if (name && setAddonEnabled(name, true) === null) {
      console.warn(`[addons] unknown addon "${name}" ignored; available: ${[...known.keys()].join(", ")}`);
    }
  }
}

/** Undefined unless the addon is on and has something to show. */
export function addonSnapshot(name: string): unknown {
  const entry = known.get(name);
  if (entry?.state !== "on") return undefined;
  let result: unknown;
  guarded(entry.addon, () => {
    result = entry.addon.snapshot?.();
  });
  return result;
}

export function resetAddon(name: string): void {
  const entry = known.get(name);
  if (entry?.state === "on") guarded(entry.addon, () => entry.addon.reset?.());
}

export function observeWork(label: string, ms: number): void {
  for (const a of running) guarded(a, () => a.onWork?.(label, ms));
}

export function observeMessageIn(type: string, bytes: number): void {
  for (const a of running) {
    guarded(a, () => a.onMessageIn?.(/^[A-Za-z_]{1,40}$/.test(type) ? type : "(other)", bytes));
  }
}

export function observeMessageOut(type: string, bytes: number, recipients: number): void {
  for (const a of running) guarded(a, () => a.onMessageOut?.(type, bytes, recipients));
}

/** The same function, with the time of each call reported to addons as `label`. */
export function observed<A extends unknown[], R>(label: string, fn: (...args: A) => R): (...args: A) => R {
  return (...args) => {
    if (running.length === 0) return fn(...args);
    const started = performance.now();
    try {
      return fn(...args);
    } finally {
      observeWork(label, performance.now() - started);
    }
  };
}
