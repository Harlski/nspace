import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type RealServer = {
  child: ChildProcess;
  host: string;
  secret: string;
  /** Shuts it down as a deploy does and starts it again on the same data, with another port. */
  restart: () => Promise<void>;
  stop: () => void;
};

/** The real server in a copy of its folder, with empty data and a port of its own. `settings`: as saved in `/admin/settings`. */
export async function startRealServer(name: string, settings?: object): Promise<RealServer> {
  const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const repo = path.join(serverDir, "..");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`));
  const secret = `${name}-test-secret`;
  fs.cpSync(path.join(serverDir, "src"), path.join(root, "server", "src"), { recursive: true });
  fs.copyFileSync(path.join(serverDir, "package.json"), path.join(root, "server", "package.json"));
  for (const dir of ["node_modules", "packages", "addons"]) {
    fs.symlinkSync(fs.realpathSync(path.join(repo, dir)), path.join(root, dir));
  }
  if (settings) {
    fs.mkdirSync(path.join(root, "server", "data"));
    fs.writeFileSync(path.join(root, "server", "data", "admin-runtime-settings.json"), JSON.stringify({ settings }));
  }
  const start = async (): Promise<{ child: ChildProcess; host: string }> => {
    const child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "src/index.ts"], {
      cwd: path.join(root, "server"),
      env: { PATH: process.env.PATH, HOME: root, HOST: "127.0.0.1", PORT: "0", JWT_SECRET: secret },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let log = "";
    const host = await new Promise<string>((resolve, reject) => {
      const onData = (d: Buffer): void => {
        log = (log + d).slice(-16_000);
        const port = /listening on \S*?:(\d+)/.exec(log)?.[1];
        if (port) resolve(`127.0.0.1:${port}`);
      };
      child.stdout!.on("data", onData);
      child.stderr!.on("data", onData);
      child.on("exit", () => reject(new Error(`server did not start:\n${log}`)));
    });
    return { child, host };
  };
  const server: RealServer = {
    ...(await start()),
    secret,
    restart: async () => {
      const stopped = once(server.child, "exit");
      server.child.kill("SIGTERM");
      const [code] = await stopped;
      if (code !== 0) throw new Error("the server did not shut down cleanly");
      Object.assign(server, await start());
    },
    stop: () => {
      server.child.kill("SIGKILL");
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
  return server;
}
