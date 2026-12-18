import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { Failure, failure, type Options } from "../core/result.js";
import { lock } from "../session/app.js";
import { installSkill, syncSkill } from "../commands/skill.js";
import { globalPrefix, install } from "./npm.js";
import { compatibility, latest, tarball } from "./registry.js";
import { manifest, readRecord, root, saveRecord, state } from "./state.js";

const settings = "updates-" + createHash("sha256").update(root).digest("hex") + ".json";
const successDelay = 6 * 3600_000;
const failureDelay = 15 * 60_000;
type Settings = { enabled: boolean; checked?: number; failed?: boolean; version?: string };

function busy(file?: string): never {
  throw new Failure(
    "BUSY",
    file ? "Update blocked by " + file : "A managed session is active",
    5,
    file
      ? "Wait for the command to finish. After an interruption, confirm both ascope and its npm install have exited before removing the indicated lock."
      : "Retry after the managed session finishes",
    true,
  );
}

function sessionMayBeActive(file: string) {
  let pid: number;
  try {
    pid = JSON.parse(fs.readFileSync(file, "utf8")).pid;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
  if (!Number.isSafeInteger(pid) || pid <= 0) return true;

  // Only ignore a session when the OS confirms its process exited.
  // Leave the record for the session's own recovery path.
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function requireIdle() {
  const active = fs.readdirSync(state).find((name) => /^(session-|reader-).*\.lock$/.test(name));
  if (active) busy(path.join(state, active));

  const sessions = path.join(state, "sessions");
  if (
    fs.existsSync(sessions) &&
    fs.readdirSync(sessions).some((name) => sessionMayBeActive(path.join(sessions, name, "owner.json")))
  )
    busy();
}

// Publish writer intent before checking readers. Readers take their lock before checking intent.
function exclusive(commit: () => void) {
  const release = lock("replace");
  try {
    requireIdle();
    commit();
  } finally {
    release();
  }
}

export function checkWriter() {
  const file = path.join(state, "replace.lock");
  if (fs.existsSync(file)) busy(file);
}

export function registerSkill() {
  const release = lock("update");
  try {
    return installSkill();
  } finally {
    release();
  }
}

function offline() {
  return [process.env.ASCOPE_OFFLINE, process.env.npm_config_offline, process.env.NPM_CONFIG_OFFLINE].some(
    (value) => value && !/^(false|0)$/i.test(value),
  );
}

export function due(config: Settings | undefined, version: string, now: number) {
  if (config?.enabled !== true) return false;
  const age = now - Number(config.checked);
  return (
    config.version !== version ||
    !Number.isFinite(age) ||
    age < 0 ||
    age >= (config.failed ? failureDelay : successDelay)
  );
}

export async function autoUpdate(opts: Options, remaining: number) {
  if (opts.port || process.env.CI || offline() || process.env.ASCOPE_AUTO_UPDATE === "0" || remaining < 3000)
    return;
  try {
    const config = readRecord<Settings>(settings);
    if (config?.enabled !== true) return;
    if (!due(config, manifest().version, Date.now())) return { status: config.failed ? "backoff" : "cached" };
    return await update({ timeout: String(Math.min(5000, Math.floor(remaining / 3))) }, true);
  } catch (error) {
    const { code } = failure(error);
    return { status: code === "BUSY" ? "deferred" : "failed", code };
  }
}

export async function update(opts: Options, automatic = false) {
  const release = lock("update");
  try {
    const current: string = manifest().version;
    if (opts.disable) {
      saveRecord(settings, { enabled: false });
      return { status: "disabled", current, enabled: false };
    }
    const config = readRecord<Settings>(settings);
    if (automatic && !due(config, current, Date.now())) return { status: "skipped" };
    const until = performance.now() + Number(opts.timeout ?? 15000);
    const left = () => until - performance.now();
    if (offline()) throw new Failure("OFFLINE", "Updates are disabled in offline mode", 4);
    if (automatic) requireIdle();
    let enabled = config?.enabled === true;
    try {
      const prefix = globalPrefix(left());
      if (opts.enable) {
        saveRecord(settings, { enabled: true });
        enabled = true;
      }
      const pkg = await latest(left());
      const status = compatibility(pkg, current);
      const result = { current, latest: pkg.version, enabled, status };
      if (opts.check) return result;
      if (status === "available") {
        requireIdle();
        const bytes = await tarball(pkg, left());
        install(bytes, prefix, current, pkg.version, left, exclusive);
        result.status = "updated";
        result.current = pkg.version;
      }
      let skill;
      try {
        skill = syncSkill();
      } catch (error) {
        throw new Failure(
          "SKILL_SYNC",
          "CLI " + result.current + " installed. Skill sync failed: " + failure(error).message,
          7,
          "Review the user skill, then retry ascope update",
        );
      }
      if (enabled) saveRecord(settings, { enabled, version: result.current, checked: Date.now() });
      return { ...result, skill };
    } catch (error) {
      const reason = failure(error);
      if (enabled && !opts.check && reason.code !== "BUSY")
        saveRecord(settings, { enabled, version: current, checked: Date.now(), failed: true });
      if (opts.enable && enabled)
        throw new Failure(
          reason.code,
          "Automatic updates enabled. " + reason.message,
          reason.exit,
          reason.hint,
          reason.retryable,
        );
      throw reason;
    }
  } finally {
    release();
  }
}
