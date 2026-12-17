import { extensions } from "../core/catalog.js";
import fs from "node:fs";
import path from "node:path";
import { Failure, usage } from "../core/result.js";

export function readLog(filename: string) {
  const name = fs.realpathSync(filename);
  if (!extensions.includes(path.extname(name).slice(1)) || !fs.statSync(name).isFile())
    usage("Expected a supported log: " + extensions.join(", "));
  if (!name.endsWith(".wpilog")) return name;
  const fd = fs.openSync(name, "r");
  try {
    const head = Buffer.alloc(12);
    if (fs.readSync(fd, head) !== 12 || head.toString("ascii", 0, 6) !== "WPILOG")
      throw new Failure("INVALID_LOG", "Missing WPILOG header", 7);
    return name;
  } finally {
    fs.closeSync(fd);
  }
}

export function readLayout(name: string) {
  const stat = fs.statSync(name);
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024)
    throw new Failure("INVALID_LAYOUT", "Expected a JSON file under 4 MiB", 7);
  try {
    return JSON.parse(fs.readFileSync(name, "utf8"), (key, value) => {
      if (["__proto__", "constructor", "prototype"].includes(key)) throw Error();
      return value;
    });
  } catch {
    throw new Failure("INVALID_LAYOUT", "Invalid JSON layout", 7);
  }
}

export function save(name: string, bytes: Buffer | string, overwrite: boolean, extension?: string) {
  const output = path.resolve(name);
  const ext = extension ?? (typeof bytes === "string" ? ".json" : ".png");
  if (!output.endsWith(ext)) usage("Expected " + ext + " output");
  if (overwrite) {
    const existing = fs.lstatSync(output, { throwIfNoEntry: false });
    if (existing && (!existing.isFile() || existing.nlink !== 1))
      throw new Failure("FILE_ERROR", "Expected a regular output file", 7);
  }
  fs.writeFileSync(output, bytes, { flag: overwrite ? "w" : "wx" });
  return output;
}
