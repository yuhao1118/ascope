import { readLayout } from "../commands/files.js";
import { layout } from "../advantagescope/layout.js";
import { types, modes } from "../core/catalog.js";
import fs from "node:fs";
import path from "node:path";
import { discover, identity, launchArgs, matchesLaunch, stateRoot } from "./platform.js";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { query, hubTargets, Client, connection, type Target } from "../cdp/client.js";
import { Failure, type Options, type Remaining } from "../core/result.js";
import { probe, version } from "../advantagescope/hub.js";

const root = stateRoot();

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
function matches(owner: Owner, profile: string, current = identity(owner.pid)) {
  return (
    !!current &&
    current === owner.identity &&
    profile === owner.profile &&
    matchesLaunch(current, owner.exe, profile)
  );
}
export async function windows(port: number, left: Remaining) {
  const entries: Target[] = await query(port, "list", left);
  const hubs = hubTargets(entries, port);
  return {
    hubs,
    satellites: hubTargets(entries, port, true),
    welcome: entries.some((e) => e.url?.endsWith("/betaWelcome.html")),
  };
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
    const current = identity(record.pid);
    if (!current) {
      if (command === "doctor" || command === "app status" || command === "app stop" || start)
        fs.unlinkSync(file);
      else connection("Managed process is no longer running");
    } else {
      if (
        !matches(record, profile, current) ||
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
  if (start && opts.layout && (owner || fs.existsSync(profile)))
    throw new Failure("SESSION_CONFLICT", "Use --layout only with a new --session NAME");
  if (start && !owner) {
    const exe = discover(appPath);
    const assets = opts.assets ? fs.realpathSync(String(opts.assets)) : undefined;
    if (assets && !fs.statSync(assets).isDirectory())
      throw new Failure("ASSETS", "Expected an assets directory", 7);
    let initial;
    if (opts.layout) {
      initial = readLayout(String(opts.layout));
      const inspected = layout({
        command: "layout inspect",
        words: [],
        opts,
        types,
        modes,
        settings: {},
        prefixes: [],
        timeout: 0,
        layout: initial,
      });
      if (
        "error" in inspected ||
        initial.version !== version ||
        initial.hubs.length + initial.satellites.length > 24 ||
        [...initial.hubs, ...initial.satellites].some(
          (v) =>
            ![v.x, v.y, v.width, v.height].every(Number.isSafeInteger) ||
            v.width < 100 ||
            v.height < 100 ||
            v.width > 16384 ||
            v.height > 16384,
        )
      )
        throw new Failure("INVALID_LAYOUT", "Expected a valid same-version layout with window bounds", 7);
    }
    fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
    if (initial)
      fs.writeFileSync(
        path.join(profile, "state-" + version.replaceAll(".", "_") + ".json"),
        JSON.stringify({ hubs: initial.hubs, satellites: initial.satellites }),
        { flag: "wx", mode: 0o600 },
      );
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
    const child = spawn(exe, launchArgs(profile), {
      env: { ...process.env, TMPDIR: scratch + path.sep, TEMP: scratch, TMP: scratch },
      stdio: "ignore",
      detached: true,
    });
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
            const { hubs, satellites } = await windows(port, left);
            if (
              hubs.length &&
              (!initial ||
                (hubs.length === initial.hubs.length && satellites.length === initial.satellites.length))
            ) {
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
      if (!matches(owner, profile, owner.identity)) connection("Cannot verify launched process");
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
  const { hubs, satellites, welcome } = await windows(port, left);
  const summary = {
    running: true,
    session: attached ? null : name,
    managed: !attached,
    port,
    welcome,
    windows: hubs.map(({ id, title }) => ({ id, title })),
  };
  if (command === "window list" && opts.all) {
    const list = [];
    for (const target of [...hubs, ...satellites]) {
      const c = await Client.connect(target, left);
      try {
        const meta = await c.call(() => {
          const w = window as any;
          return {
            x: w.screenX,
            y: w.screenY,
            width: w.outerWidth,
            height: w.outerHeight,
            linkedTabs: w.tabs?.activeSatellites,
          };
        });
        list.push({
          id: target.id,
          kind: hubs.includes(target) ? "hub" : "satellite",
          title: target.title,
          ...meta,
        });
      } finally {
        c.close();
      }
    }
    return { ...summary, windows: list };
  }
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
  return { hubs, satellites, port, profile: owner?.profile };
}
