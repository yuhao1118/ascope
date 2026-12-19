import { readLayout } from "../commands/files.js";
import { layout } from "../advantagescope/layout.js";
import { types, modes } from "../core/catalog.js";
import fs from "node:fs";
import path from "node:path";
import { discover, identity, launchArgs } from "./platform.js";
import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { Client } from "../cdp/client.js";
import { query, connection } from "../cdp/discovery.js";
import { Failure, type Options, type Remaining } from "../core/result.js";
import { probe, version } from "../advantagescope/protocol.js";
import { matches } from "./owner.js";
import { windows } from "./windows.js";

// The app reads configuration at launch. Validate the layout and window bounds offline first.
function prepareProfile(profile: string, opts: Options, assets?: string) {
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
  const prefs = path.join(profile, "prefs.json");
  const settings = fs.existsSync(prefs) ? JSON.parse(fs.readFileSync(prefs, "utf8")) : {};
  if (assets)
    fs.writeFileSync(prefs, JSON.stringify({ ...settings, userAssetsFolder: assets }), {
      mode: 0o600,
    });

  return { initial, settings };
}

export async function launch(appPath: string, profile: string, file: string, opts: Options, left: Remaining) {
  const portFile = path.join(profile, "DevToolsActivePort");
  const dir = path.dirname(profile);
  const exe = discover(appPath);
  const assets = opts.assets ? fs.realpathSync(String(opts.assets)) : undefined;
  if (assets && !fs.statSync(assets).isDirectory())
    throw new Failure("ASSETS", "Expected an assets directory", 7);
  const { initial, settings } = prepareProfile(profile, opts, assets);
  const scratch = path.join(dir, "tmp");
  fs.mkdirSync(scratch, { recursive: true, mode: 0o700 });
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

  // Write the owner file atomically once the endpoint, expected windows and probes are ready.
  try {
    const pid = child.pid!;
    const { port, browser } = await waitForHub(child, portFile, initial, left);
    const owner = {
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
    return owner;
  } catch (err) {
    if (child.exitCode === null && !child.signalCode) child.kill("SIGTERM");
    throw err;
  }
}

// Electron writes the debug port before creating windows. Both must belong to this launch.
async function waitForHub(
  child: ChildProcess,
  portFile: string,
  initial: { hubs: unknown[]; satellites: unknown[] } | undefined,
  left: Remaining,
) {
  while (true) {
    left();
    if (child.exitCode !== null || child.signalCode) connection("Application exited during launch");
    const endpoint = readEndpoint(portFile);
    if (endpoint) {
      const { port, browser } = endpoint;
      if ((await query(port, "version", left)).webSocketDebuggerUrl !== browser)
        connection("Unexpected browser endpoint");
      const { hubs, satellites } = await windows(port, left);
      const complete =
        !initial || (hubs.length === initial.hubs.length && satellites.length === initial.satellites.length);
      if (hubs.length && complete) {
        const client = await Client.connect(hubs[0], left);
        try {
          if ((await client.call(probe))?.ready) return endpoint;
        } finally {
          client.close();
        }
      }
    }
    await wait(100);
  }
}

function readEndpoint(portFile: string) {
  if (!fs.existsSync(portFile)) return;
  const [text, token] = fs.readFileSync(portFile, "utf8").split(/\r?\n/);
  const port = Number(text);
  if (!(port > 0) || !token?.startsWith("/devtools/browser/")) return;
  return { port, browser: "ws://127.0.0.1:" + port + token };
}
