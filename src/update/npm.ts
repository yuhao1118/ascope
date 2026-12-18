import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { Failure } from "../core/result.js";
import { compatibility, timeout } from "./registry.js";
import { manifest, root } from "./state.js";

const windows = process.platform === "win32";
const npm = path.resolve(
  path.dirname(process.execPath),
  windows ? "node_modules/npm/bin/npm-cli.js" : "../lib/node_modules/npm/bin/npm-cli.js",
);
const unsupported = () =>
  new Failure(
    "UNSUPPORTED",
    "Could not verify this global npm installation",
    4,
    "Use the npm paired with this Node installation. Project, npx and linked installs cannot self-update.",
  );

function runNode(args: string[], cwd: string, ms?: number) {
  if (ms !== undefined && ms <= 0) timeout();
  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    timeout: ms === undefined ? undefined : Math.ceil(ms),
  });
  if ((result.error as NodeJS.ErrnoException)?.code === "ETIMEDOUT") timeout();
  if (result.status !== 0) return;
  return result.stdout.trim();
}

export function globalPrefix(ms: number) {
  if (
    path.basename(root) !== "ascope" ||
    path.basename(path.dirname(root)) !== "node_modules" ||
    !fs.existsSync(npm)
  )
    throw unsupported();
  const prefix = runNode([npm, "prefix", "-g", "--offline", "--no-update-notifier"], os.tmpdir(), ms);
  if (!prefix || !path.isAbsolute(prefix)) throw unsupported();
  try {
    const base = fs.realpathSync(prefix);
    const target = path.join(base, windows ? "node_modules/ascope" : "lib/node_modules/ascope");
    if (root !== target || fs.lstatSync(target).isSymbolicLink() || fs.realpathSync(target) !== target)
      throw unsupported();
    if (windows) {
      const shim = path.join(base, "ascope.cmd");
      if (
        fs.lstatSync(shim).isSymbolicLink() ||
        !fs.readFileSync(shim, "utf8").includes("node_modules\\ascope\\dist\\cli.js")
      )
        throw unsupported();
    } else if (fs.realpathSync(path.join(base, "bin/ascope")) !== path.join(root, "dist/cli.js"))
      throw unsupported();
    return base;
  } catch {
    throw unsupported();
  }
}

function verify(dir: string, current: string, expected: string, ms: number) {
  const pkg = manifest(dir);
  if (
    pkg.version !== expected ||
    compatibility(pkg, current) !== "available" ||
    !fs.lstatSync(path.join(dir, "dist/cli.js")).isFile() ||
    !fs.lstatSync(path.join(dir, "skills/ascope/SKILL.md")).isFile() ||
    runNode([path.join(dir, "dist/cli.js"), "--version"], os.tmpdir(), ms) !== expected
  )
    throw new Failure("INVALID_RELEASE", "Unexpected installed package", 7);
}

// Prepare and verify an offline install first. Never interrupt npm while it replaces the global package.
export function install(
  bytes: Buffer,
  prefix: string,
  current: string,
  expected: string,
  left: () => number,
  exclusive: (commit: () => void) => void,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ascope-update-"));
  try {
    const file = path.join(dir, "ascope.tgz");
    fs.writeFileSync(file, bytes, { flag: "wx" });
    const args = [
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--no-update-notifier",
      "--engine-strict",
      "--no-save",
      "--package-lock=false",
      file,
    ];
    if (runNode([npm, ...args, "--global=false", "--prefix", dir], dir, left()) === undefined)
      throw new Failure("INSTALL", "Could not stage the new release", 7);
    verify(path.join(dir, "node_modules/ascope"), current, expected, left());
    if (left() < 500) timeout();
    exclusive(() => {
      if (globalPrefix(left()) !== prefix || manifest().version !== current)
        throw new Failure("CONFLICT", "Installation changed during update", 7);
      if (left() < 250) timeout();
      try {
        if (runNode([npm, ...args, "--global", "--prefix", prefix], dir) === undefined) throw new Error();
        verify(root, current, expected, 3000);
      } catch {
        throw new Failure(
          "INSTALL",
          "Could not verify the global upgrade",
          7,
          "Check ascope --version. If needed reinstall ascope@" +
            current +
            " with the same global npm prefix.",
        );
      }
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
