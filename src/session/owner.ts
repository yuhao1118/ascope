import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { connection, query } from "../cdp/discovery.js";
import { Failure, type Remaining } from "../core/result.js";
import { identity, matchesLaunch } from "./platform.js";

export type Owner = {
  pid: number;
  exe: string;
  profile: string;
  identity: string;
  port: number;
  browser: string;
  assets?: string;
};

export function matches(owner: Owner, profile: string, current = identity(owner.pid)) {
  return (
    !!current &&
    current === owner.identity &&
    profile === owner.profile &&
    matchesLaunch(current, owner.exe, profile)
  );
}

// PIDs can be reused. Verify process identity, profile directory and debug endpoint together.
export async function readOwner(file: string, profile: string, command: string, left: Remaining) {
  if (!fs.existsSync(file)) return;
  const record = JSON.parse(fs.readFileSync(file, "utf8")) as Owner;
  const current = identity(record.pid);
  if (!current) {
    if (command === "doctor" || command === "app status" || command === "app stop" || command === "app start")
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
    return record;
  }
}

export async function stop(
  owner: Owner | undefined,
  profile: string,
  file: string,
  name: string,
  left: Remaining,
) {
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
