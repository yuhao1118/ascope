import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { stateRoot } from "../session/platform.js";

export const root = path.resolve(import.meta.dirname, "../..");
export const bundled = path.join(root, "skills/ascope");
export const state = stateRoot();

export function readRecord<T>(name: string): T | undefined {
  const file = path.join(state, name);
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export function saveRecord(name: string, value: unknown) {
  fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  const tmp = path.join(state, randomUUID() + ".tmp");
  try {
    fs.writeFileSync(tmp, JSON.stringify(value), { flag: "wx", mode: 0o600 });
    fs.renameSync(tmp, path.join(state, name));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function manifest(dir = root) {
  return JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
}
