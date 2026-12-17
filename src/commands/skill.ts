import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Failure, type Options } from "../core/result.js";

const bundled = fileURLToPath(new URL("../../skills/ascope", import.meta.url));

function sameTree(a: string, b: string): boolean {
  const stat = fs.lstatSync(b);
  if (stat.isSymbolicLink()) return false;
  if (fs.statSync(a).isFile()) return stat.isFile() && fs.readFileSync(a).equals(fs.readFileSync(b));
  if (!stat.isDirectory()) return false;
  const entries = fs.readdirSync(a);
  return (
    JSON.stringify(entries.sort()) === JSON.stringify(fs.readdirSync(b).sort()) &&
    entries.every((f) => sameTree(path.join(a, f), path.join(b, f)))
  );
}

export function skill(command: string, opts: Options) {
  if (command === "skill path") return bundled;
  let dir = path.resolve(opts.user ? os.homedir() : String(opts.project));
  for (const part of ["", ".agents", "skills", "ascope"]) {
    dir = path.join(dir, part);
    const info = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (info && (!info.isDirectory() || info.isSymbolicLink()))
      throw new Failure("CONFLICT", "Unsafe destination " + dir, 7);
    if (part === "ascope" && info) {
      if (!sameTree(bundled, dir))
        throw new Failure("CONFLICT", "An existing skill differs. Review " + dir, 7);
      return { path: dir, installed: false, unchanged: true };
    }
    // Node 24 的 cpSync 会拒绝已存在的目标目录，只预建父目录。
    if (!info && part && part !== "ascope") fs.mkdirSync(dir);
    if (!info && !part) throw new Failure("FILE_ERROR", "Choose an existing project directory", 7);
  }
  fs.cpSync(bundled, dir, { recursive: true, force: false, errorOnExist: true });
  return { path: dir, installed: true };
}
