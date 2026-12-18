import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Failure } from "../core/result.js";

export function stateRoot(home = os.homedir(), env = process.env, platform = process.platform) {
  if (platform === "darwin") return path.join(home, "Library", "Application Support", "ascope");
  if (platform === "win32")
    return path.join(env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "ascope");
  const state = env.XDG_STATE_HOME;
  return path.join(state && path.isAbsolute(state) ? state : path.join(home, ".local", "state"), "ascope");
}

function entries(dir: string) {
  try {
    return fs.readdirSync(dir).map((file) => path.join(dir, file));
  } catch {
    return [];
  }
}

function searchPaths() {
  const home = os.homedir();
  const roots = [path.join(home, "wpilib")];
  const dirs: string[] = [];
  if (process.platform === "win32") {
    const env = process.env;
    if (env.PUBLIC) roots.push(path.join(env.PUBLIC, "wpilib"));
    const programs = path.join(env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "Programs");
    for (const base of [programs, env.ProgramFiles, env["ProgramFiles(x86)"]]) {
      if (base) dirs.push(path.join(base, "AdvantageScope"));
    }
  } else if (process.platform === "darwin") {
    dirs.push("/Applications", path.join(home, "Applications"));
  } else {
    dirs.push(
      "/opt/AdvantageScope",
      "/opt/advantagescope",
      "/usr/lib/advantagescope",
      "/usr/local/bin",
      "/usr/bin",
      path.join(home, ".local", "bin"),
    );
  }
  for (const root of roots) {
    for (const year of entries(root)) dirs.push(path.join(year, "advantagescope"));
  }
  return dirs;
}

function isLauncher(file: string, platform: NodeJS.Platform) {
  const name = path.basename(file);
  if (platform === "win32") return /^AdvantageScope( \(WPILib\))?\.exe$/i.test(name);
  if (platform === "darwin") return /^AdvantageScope( \(WPILib\))?(\.app)?$/i.test(name);
  return /^advantagescope(-wpilib)?$/i.test(name);
}

export function discover(input?: string, platform = process.platform, dirs = input ? [] : searchPaths()) {
  const candidates = input ? [path.resolve(input)] : dirs.flatMap(entries);
  const apps = new Set<string>();
  for (const file of candidates) {
    if (!isLauncher(file, platform)) continue;
    const app =
      platform === "darwin" && file.endsWith(".app")
        ? path.join(file, "Contents", "MacOS", "AdvantageScope")
        : file;
    try {
      const exe = fs.realpathSync(app);
      fs.accessSync(exe, fs.constants.X_OK);
      const parent = path.dirname(exe);
      const resources =
        platform === "darwin" ? path.join(parent, "..", "Resources") : path.join(parent, "resources");
      if (fs.statSync(exe).isFile() && fs.statSync(path.join(resources, "app.asar")).isFile()) apps.add(exe);
    } catch {
      continue;
    }
  }
  if (apps.size !== 1)
    throw new Failure(
      "APP_PATH",
      apps.size
        ? "Multiple installations: " + [...apps].join(", ")
        : "No complete installation found. Checked " + (input || dirs.join(", ")),
      3,
      "Set --app or ASCOPE_APP to the AdvantageScope executable or macOS app bundle. Extract archives first.",
    );
  return [...apps][0];
}

// Record the start time and command line together to avoid stopping a different process after PID reuse.
export function identity(pid: number): string {
  if (!Number.isSafeInteger(pid) || pid < 2) return "";
  try {
    process.kill(pid, 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return "";
    throw new Failure("CONNECTION", "Cannot verify process " + pid, 3);
  }
  try {
    if (process.platform === "win32") {
      const shell = path.join(
        process.env.SystemRoot!,
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe",
      );
      const command = [
        "$ErrorActionPreference = 'Stop'",
        "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)",
        "$p = Get-CimInstance Win32_Process -Filter 'ProcessId = " + pid + "'",
        "if ($p) { $p.CreationDate.ToUniversalTime().Ticks.ToString() + ' ' + $p.CommandLine }",
      ].join("; ");
      return execFileSync(shell, ["-NoProfile", "-NonInteractive", "-Command", command], {
        windowsHide: true,
        encoding: "utf8",
        timeout: 5000,
      }).trim();
    }
    if (process.platform === "linux") {
      const dir = "/proc/" + pid;
      const stat = fs.readFileSync(dir + "/stat", "utf8");
      // comm can contain spaces or parentheses. Field 22 holds the process start time.
      const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      if (fields[0] === "Z") return "";
      const args = fs
        .readFileSync(dir + "/cmdline", "utf8")
        .split("\0")
        .join(" ")
        .trim();
      return fields[19] + " " + args;
    }
    return execFileSync("/bin/ps", ["-ww", "-p", String(pid), "-o", "lstart=,command="], {
      // In the C locale, ps escapes non-ASCII paths, so the same session can look different across terminals.
      env: { ...process.env, LC_ALL: "en_US.UTF-8" },
      encoding: "utf8",
    }).trim();
  } catch {
    // Process may exit between the initial existence check and ps/proc.
    try {
      process.kill(pid, 0);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ESRCH") return "";
    }
    throw new Failure("CONNECTION", "Cannot inspect process " + pid + ". Check OS permissions.", 3);
  }
}

export function launchArgs(profile: string) {
  return ["--user-data-dir=" + profile, "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0"];
}

export function matchesLaunch(current: string, exe: string, profile: string, platform = process.platform) {
  const line = platform === "win32" ? current.replaceAll('"', "") : current;
  return line.includes([exe, ...launchArgs(profile)].join(" "));
}
