import type { Plugin } from "vite";
import { NIMIQ_ICON_IDS } from "./src/ui/nimiqIconIds.js";

type IconSet = { prefix: string; icons: Record<string, unknown> };

/** `nimiq-icons/icons.json` with only the icons that are used; fails on one that does not exist. */
export function pickNimiqIcons(json: string): string {
  const { prefix, icons } = JSON.parse(json) as IconSet;
  const missing = NIMIQ_ICON_IDS.filter((id) => !icons[id]);
  if (missing.length > 0) throw new Error(`nimiq-icons has no ${missing.join(", ")}`);
  return JSON.stringify({ prefix, icons: Object.fromEntries(NIMIQ_ICON_IDS.map((id) => [id, icons[id]])) });
}

/** The whole set is some 400 kB and the client draws a handful of its icons. */
export function nimiqIconsPlugin(): Plugin {
  return {
    name: "nspace-nimiq-icons",
    enforce: "pre",
    transform(code, id) {
      return id.split("?")[0]!.endsWith("/nimiq-icons/icons.json")
        ? { code: pickNimiqIcons(code), map: null }
        : undefined;
    },
  };
}
