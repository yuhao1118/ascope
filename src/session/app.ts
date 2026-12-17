import fs from "node:fs";
import path from "node:path";
import { discover, stateRoot } from "./platform.js";
import { Client } from "../cdp/client.js";
import { connection } from "../cdp/discovery.js";
import { Failure, type Options, type Remaining } from "../core/result.js";
import { probe, version } from "../advantagescope/protocol.js";
import { readOwner, stop } from "./owner.js";
import { launch } from "./launch.js";
import { listWindows, windows } from "./windows.js";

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

export async function session(command: string, opts: Options, left: Remaining) {
  const name = String(opts.session ?? "default");
  const dir = path.join(root, "sessions", name),
    profile = path.join(dir, "profile");
  const file = path.join(dir, "owner.json");
  const appPath = String(opts.app ?? process.env.ASCOPE_APP ?? "");
  const attached = !!opts.port;
  const start = command === "app start";
  let owner = attached ? undefined : await readOwner(file, profile, command, left);
  const reused = !!owner;
  if (command === "app stop") return stop(owner, profile, file, name, left);
  if (start && owner) {
    if (
      (appPath && discover(appPath) !== owner.exe) ||
      (opts.assets && fs.realpathSync(String(opts.assets)) !== owner.assets)
    )
      throw new Failure("SESSION_CONFLICT", "Application or assets differ. Use another --session.");
  }
  if (start && opts.layout && (owner || fs.existsSync(profile)))
    throw new Failure("SESSION_CONFLICT", "Use --layout only with a new --session NAME");
  if (start && !owner) owner = await launch(appPath, profile, file, opts, left);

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
  if (command === "window list" && opts.all)
    return { ...summary, windows: await listWindows(hubs, satellites, left) };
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
