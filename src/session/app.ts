import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { query, hubTargets, Client, connection, type Target } from "../cdp/client.js";
import { Failure, type Options, type Remaining } from "../core/result.js";
import { probe, version } from "../advantagescope/hub.js";

const root = path.join(os.homedir(), "Library/Application Support/ascope");
function list(parent: string) {
  return fs.existsSync(parent) ? fs.readdirSync(parent).map((f) => path.join(parent, f)) : [];
}
export function discover(input?: string) {
  const wpilib = list(path.join(os.homedir(), "wpilib")).map((dir) => path.join(dir, "advantagescope"));
  const dirs = ["/Applications", path.join(os.homedir(), "Applications"), ...wpilib];
  const candidates = input
    ? [path.resolve(input)]
    : dirs.flatMap(list).filter((d) => /\/AdvantageScope[^/]*\.app$/.test(d));
  const apps = new Set<string>();
  for (const app of candidates) {
    const exe = app.endsWith(".app") ? path.join(app, "Contents/MacOS/AdvantageScope") : app;
    if (!/^AdvantageScope( \(WPILib\))?$/.test(path.basename(exe))) continue;
    try {
      fs.accessSync(exe, fs.constants.X_OK);
      if (fs.statSync(exe).isFile() && fs.statSync(path.join(exe, "../../Resources/app.asar")).isFile())
        apps.add(fs.realpathSync(exe));
    } catch {
      continue;
    }
  }
  if (apps.size !== 1)
    throw new Failure(
      "APP_PATH",
      apps.size
        ? "Multiple installations: " + [...apps].join(", ")
        : "No complete installation found. Checked " + (candidates.join(", ") || dirs.join(", ")),
      3,
      "Use --app /path/to/AdvantageScope.app or ASCOPE_APP. If incomplete, extract the WPILib archive to a separate folder.",
    );
  return [...apps][0];
}

export function lock(name: string) {
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const file = path.join(root, name + ".lock");
  try {
    fs.writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    throw new Failure(
      "BUSY",
      "Session in use",
      5,
      "Wait for the active command. If interrupted, verify the PID in " +
        file +
        " before removing the stale lock.",
      true,
    );
  }
  return () => fs.unlinkSync(file);
}
type Owner = {
  pid: number;
  exe: string;
  profile: string;
  identity: string;
  port: number;
  browser: string;
  assets?: string;
};
function identity(pid: number) {
  if (!Number.isSafeInteger(pid) || pid < 2) return "";
  try {
    return execFileSync("/bin/ps", ["-ww", "-p", String(pid), "-o", "lstart=,command="], {
      encoding: "utf8",
    }).trim();
  } catch {
    return "";
  }
}
function matches(owner: Owner, profile: string) {
  const current = identity(owner.pid);
  return (
    current &&
    current === owner.identity &&
    profile === owner.profile &&
    current.includes(
      owner.exe +
        " --user-data-dir=" +
        profile +
        " --remote-debugging-address=127.0.0.1 --remote-debugging-port=0",
    )
  );
}
export async function windows(port: number, left: Remaining) {
  const entries: Target[] = await query(port, "list", left);
  const hubs = hubTargets(entries, port);
  return { hubs, welcome: entries.some((e) => e.url?.endsWith("/betaWelcome.html")) };
}
export async function session(command: string, opts: Options, left: Remaining) {
  const name = String(opts.session ?? "default");
  const dir = path.join(root, "sessions", name),
    profile = path.join(dir, "profile");
  const file = path.join(dir, "owner.json"),
    portFile = path.join(profile, "DevToolsActivePort");
  const appPath = String(opts.app ?? process.env.ASCOPE_APP ?? "");
  const attached = !!opts.port;
  const start = command === "app start";
  let owner: Owner | undefined;
  let reused = false;
  if (!attached && fs.existsSync(file)) {
    const record = JSON.parse(fs.readFileSync(file, "utf8")) as Owner;
    if (!identity(record.pid)) {
      if (command === "doctor" || command === "app status" || command === "app stop" || start)
        fs.unlinkSync(file);
      else connection("Managed process is no longer running");
    } else {
      if (
        !matches(record, profile) ||
        !Number.isInteger(record.port) ||
        record.port < 1 ||
        record.port > 65535
      )
        connection("Process identity changed. Use a fresh session.");
      const remote = await query(record.port, "version", left);
      if (!record.browser || remote.webSocketDebuggerUrl !== record.browser)
        connection("DevTools instance changed");
      owner = record;
      reused = true;
    }
  }
  if (command === "app stop") {
    if (!owner) return { running: false };
    if (!matches(owner, profile)) connection("Process changed");
    process.kill(owner.pid, "SIGTERM");
    while (identity(owner.pid)) {
      left();
      await wait(60);
    }
    try {
      const endpoint = await query(owner.port, "version", left);
      if (endpoint.webSocketDebuggerUrl === owner.browser)
        throw new Failure("STILL_RUNNING", "Owned endpoint remains open", 3);
    } catch (error) {
      if (!(error instanceof Failure) || error.code !== "CONNECTION") throw error;
    }
    fs.unlinkSync(file);
    return { running: false, session: name };
  }
  if (start && owner) {
    if (
      (appPath && discover(appPath) !== owner.exe) ||
      (opts.assets && fs.realpathSync(String(opts.assets)) !== owner.assets)
    )
      throw new Failure("SESSION_CONFLICT", "Application or assets differ. Use another --session.");
  }
  if (start && !owner) {
    const exe = discover(appPath);
    const assets = opts.assets ? fs.realpathSync(String(opts.assets)) : undefined;
    if (assets && !fs.statSync(assets).isDirectory())
      throw new Failure("ASSETS", "Expected an assets directory", 7);
    fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
    const scratch = path.join(dir, "tmp");
    fs.mkdirSync(scratch, { recursive: true, mode: 0o700 });
    const prefs = path.join(profile, "prefs.json");
    const settings = fs.existsSync(prefs) ? JSON.parse(fs.readFileSync(prefs, "utf8")) : {};
    if (assets)
      fs.writeFileSync(prefs, JSON.stringify({ ...settings, userAssetsFolder: assets }), {
        mode: 0o600,
      });
    if (fs.existsSync(portFile)) fs.unlinkSync(portFile);
    left();
    const child = spawn(
      exe,
      [
        "--user-data-dir=" + profile,
        "--remote-debugging-address=127.0.0.1",
        "--remote-debugging-port=0",
      ],
      { env: { ...process.env, TMPDIR: scratch + "/" }, stdio: "ignore", detached: true },
    );
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", reject);
    });
    child.unref();
    try {
      const pid = child.pid!;
      let port = 0,
        browser = "";
      while (true) {
        left();
        if (child.exitCode !== null || child.signalCode) connection("Application exited during launch");
        if (fs.existsSync(portFile)) {
          const [n, token] = fs.readFileSync(portFile, "utf8").split(/\r?\n/);
          if (Number(n) > 0 && token?.startsWith("/devtools/browser/")) {
            port = Number(n);
            browser = "ws://127.0.0.1:" + port + token;
            if ((await query(port, "version", left)).webSocketDebuggerUrl !== browser)
              connection("Unexpected browser endpoint");
            const { hubs } = await windows(port, left);
            if (hubs.length) {
              const client = await Client.connect(hubs[0], left);
              try {
                if ((await client.call(probe))?.ready) break;
              } finally {
                client.close();
              }
            }
          }
        }
        await wait(100);
      }
      owner = {
        pid,
        exe,
        profile,
        identity: identity(pid),
        port,
        browser,
        assets: assets ?? settings.userAssetsFolder ?? undefined,
      };
      if (!matches(owner, profile)) connection("Cannot verify launched process");
      fs.writeFileSync(file + ".new", JSON.stringify(owner), { mode: 0o600 });
      fs.renameSync(file + ".new", file);
    } catch (err) {
      if (child.exitCode === null && !child.signalCode) child.kill("SIGTERM");
      throw err;
    }
  }
  if (command === "doctor" && !owner && !attached)
    return { node: process.version, app: discover(appPath), running: false, supported: version };
  if (!owner && !attached) {
    if (command === "app status") return { running: false, session: name };
    connection("Session " + name + " is not running");
  }
  const port = owner?.port ?? Number(opts.port);
  const { hubs, welcome } = await windows(port, left);
  const summary = {
    running: true,
    session: attached ? null : name,
    managed: !attached,
    port,
    welcome,
    windows: hubs.map(({ id, title }) => ({ id, title })),
  };
  if (command === "window list" || command === "app status") return summary;
  if (command === "doctor" || start) {
    const diagnostics = [];
    for (const hub of hubs) {
      const client = await Client.connect(hub, left);
      try {
        const info = await client.call(probe);
        diagnostics.push({ id: hub.id, ...info, compatible: info?.ready && info.version === version });
      } finally {
        client.close();
      }
    }
    if (!diagnostics.length) connection("No AdvantageScope Hub");
    return {
      ...summary,
      app: opts.app ? discover(appPath) : owner?.exe,
      reused,
      node: process.version,
      supported: version,
      diagnostics,
    };
  }
  return { hubs, port };
}
