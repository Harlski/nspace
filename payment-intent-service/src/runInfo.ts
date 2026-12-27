import { readFileSync } from "node:fs";

/** The release this process was built from: the root package.json is copied into the image. */
const version = ((): string => {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: unknown };
    return typeof pkg.version === "string" ? pkg.version : "";
  } catch {
    return "";
  }
})();

/** For `/health`: Admin > System shows it, and warns when the game runs another version. */
export const runInfo = (): { version: string; uptimeSec: number } => ({ version, uptimeSec: Math.floor(process.uptime()) });
