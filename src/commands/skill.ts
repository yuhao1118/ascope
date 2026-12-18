import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { Failure } from "../core/result.js";
import { bundled, manifest, readRecord, root, saveRecord } from "../update/state.js";

const receipt = "skill.json";
type Receipt = { owner: string; version: string; digest: string; backup?: string };

function conflict(message: string): never {
  throw new Failure(
    "CONFLICT",
    message,
    7,
    "Review the user skill and back up local edits before reinstalling.",
  );
}

// Hash paths, entry types and contents. Never follow a link into another tree.
function digest(dir: string) {
  const hash = createHash("sha256");
  function visit(relative: string) {
    const file = path.join(dir, relative);
    const info = fs.lstatSync(file);
    hash.update(JSON.stringify([relative, info.isDirectory()]));
    if (info.isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) visit(path.join(relative, name));
    } else if (info.isFile()) {
      hash.update(createHash("sha256").update(fs.readFileSync(file)).digest());
    } else conflict("Unsafe skill entry " + file);
  }
  visit("");
  return hash.digest("hex");
}

function destination(create: boolean) {
  let dir = os.homedir();
  for (const part of ["", ".agents", "skills", "ascope"]) {
    dir = path.join(dir, part);
    const info = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (info && !info.isDirectory()) conflict("Unsafe destination " + dir);
    if (!info && part !== "ascope") {
      if (!create) return;
      if (!part) conflict("Missing home directory");
      fs.mkdirSync(dir, { mode: 0o700 });
    }
  }
  return dir;
}

function publish(dir: string, next: Receipt, previous?: Receipt) {
  const staging = fs.mkdtempSync(path.join(dir, "../../.ascope-"));
  const copy = path.join(staging, "new");
  const backup = path.join(staging, "previous");
  let preserve = false;
  try {
    fs.cpSync(bundled, copy, { recursive: true, force: false, errorOnExist: true });
    if (digest(copy) !== next.digest) conflict("Incomplete skill copy");
    if (previous) {
      saveRecord(receipt, { ...previous, backup });
      fs.renameSync(dir, backup);
      if (digest(backup) !== previous.digest) conflict("Skill changed during update");
    }
    fs.renameSync(copy, dir);
    saveRecord(receipt, next);
  } catch (error) {
    preserve = fs.existsSync(backup);
    if (previous && !fs.existsSync(dir) && preserve) {
      fs.renameSync(backup, dir);
      preserve = false;
      saveRecord(receipt, previous);
    }
    if (preserve) conflict("Skill backup retained at " + backup);
    throw error;
  } finally {
    if (!preserve) fs.rmSync(staging, { recursive: true, force: true });
  }
}

function source(): Receipt {
  if (!fs.lstatSync(path.join(bundled, "SKILL.md")).isFile()) conflict("Missing bundled skill");
  return { owner: root, version: manifest().version, digest: digest(bundled) };
}

export function installSkill() {
  const dir = destination(true)!;
  const next = source();
  const previous = readRecord<Receipt>(receipt);
  if (previous?.backup && fs.existsSync(previous.backup)) conflict("Review backup at " + previous.backup);
  if (fs.existsSync(dir)) {
    if (digest(dir) !== next.digest) conflict("An existing skill differs. Review " + dir);
    if (previous && previous.owner !== root) conflict("Skill managed by another installation");
    saveRecord(receipt, next);
    return { path: dir, installed: false, unchanged: true };
  }
  publish(dir, next);
  return { path: dir, installed: true };
}

// Only an explicit install may create or adopt a user skill.
export function syncSkill() {
  const previous = readRecord<Receipt>(receipt);
  if (!previous || previous.owner !== root) return "unmanaged";
  if (previous.backup && fs.existsSync(previous.backup)) conflict("Review backup at " + previous.backup);
  const dir = destination(false);
  if (!dir || !fs.existsSync(dir)) return "missing";
  if (digest(dir) !== previous.digest) return "modified";
  const next = source();
  if (next.digest === previous.digest) {
    if (next.version !== previous.version) saveRecord(receipt, next);
    return "current";
  }
  publish(dir, next, previous);
  return "updated";
}
