import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Test files run at the same time, so each needs a port of its own. */
async function freePort(): Promise<number> {
  const probe = net.createServer().listen(0, "127.0.0.1");
  await new Promise((r) => probe.once("listening", r));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((r) => probe.close(r));
  return port;
}

export type RealServer = { child: ChildProcess; host: string; secret: string; stop: () => void };

/** The real server in a copy of its folder, with empty data and a free port. */
export async function startRealServer(name: string): Promise<RealServer> {
  const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const repo = path.join(serverDir, "..");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`));
  const secret = `${name}-test-secret`;
  fs.cpSync(path.join(serverDir, "src"), path.join(root, "server", "src"), { recursive: true });
  fs.copyFileSync(path.join(serverDir, "package.json"), path.join(root, "server", "package.json"));
  for (const dir of ["node_modules", "packages", "addons"]) {
    fs.symlinkSync(fs.realpathSync(path.join(repo, dir)), path.join(root, dir));
  }
  const child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "src/index.ts"], {
    cwd: path.join(root, "server"),
    env: { PATH: process.env.PATH, HOME: root, HOST: "127.0.0.1", PORT: String(await freePort()), JWT_SECRET: secret },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  const host = await new Promise<string>((resolve, reject) => {
    const onData = (d: Buffer): void => {
      log += d;
      const port = /listening on \S*?:(\d+)/.exec(log)?.[1];
      if (port) resolve(`127.0.0.1:${port}`);
    };
    child.stdout!.on("data", onData);
    child.stderr!.on("data", onData);
    child.on("exit", () => reject(new Error(`server did not start:\n${log}`)));
  });
  return {
    child,
    host,
    secret,
    stop: () => {
      child.kill("SIGKILL");
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}
