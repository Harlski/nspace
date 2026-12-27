#!/usr/bin/env node
/**
 * Tools for makers of community games. See docs/addons/making-a-game.md
 *
 *   npm run addon:new -- my-game     copy the template to addons/my-game/
 *   npm run addon:dev -- my-game     play it against yourself in the browser
 *   npm run addon:check -- my-game   the checks a reviewer runs first (all games without a name)
 *   npm run addon:check -- --dir <repo>   check the addons/ folder of another checkout
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkFolder } from "./addon-check.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [command, ...rest] = process.argv.slice(2);
const flag = rest.indexOf("--dir");
const addonsDir = path.join(flag < 0 ? ROOT : path.resolve(rest[flag + 1] ?? "."), "addons");
const id = rest.find((a, i) => !a.startsWith("--") && (flag < 0 || i !== flag + 1));
const fail = (text) => {
  console.error(text);
  process.exit(1);
};
if (id && !/^[a-z][a-z0-9-]{2,31}$/.test(id)) fail("A name has 3 to 32 lowercase letters, digits or hyphens, and starts with a letter.");

if (command === "new") {
  if (!id || id === "sdk" || id === "template") fail("Usage: npm run addon:new -- my-game");
  const to = path.join(addonsDir, id);
  if (fs.existsSync(to)) fail(`addons/${id} exists already.`);
  fs.cpSync(path.join(ROOT, "addons/template"), to, { recursive: true });
  const file = path.join(to, "addon.json");
  const m = JSON.parse(fs.readFileSync(file, "utf8"));
  m.id = id;
  fs.writeFileSync(file, `${JSON.stringify(m, null, 2)}\n`);
  console.log(`addons/${id} is ready. Next: npm run addon:dev -- ${id}`);
} else if (command === "dev") {
  if (id && !fs.existsSync(path.join(addonsDir, id))) fail(`addons/${id} does not exist. Create it with: npm run addon:new -- ${id}`);
  const run = (cmd, args) => new Promise((done) => spawn(cmd, args, { cwd: ROOT, stdio: "inherit" }).on("exit", (code) => (code ? process.exit(code) : done())));
  await run("npm", ["run", "build:i18n"]);
  await run("npx", ["vite", "client", "--config", "client/vite.config.ts", "--host", "127.0.0.1", "--open", `/gamesLab.html${id ? `?game=${id}` : ""}`]);
} else if (command === "check") {
  const ids = id
    ? [id]
    : fs.readdirSync(addonsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "sdk").map((e) => e.name);
  let bad = 0;
  for (const name of ids) {
    const problems = await checkFolder(path.join(addonsDir, name), name);
    console.log(problems.length === 0 ? `ok    ${name}` : `FAIL  ${name}`);
    for (const p of problems) console.log(`      ${p}`);
    bad += problems.length;
  }
  if (bad) process.exit(1);
  console.log("These checks find mistakes. They do not prove that a game is safe: a person reads it, too.");
} else fail("Usage: npm run addon:new | addon:dev | addon:check -- <name>");
