import fs from "node:fs";
import path from "node:path";
import type { Client } from "../cdp/client.js";
import type { Request } from "../advantagescope/protocol.js";
import { Failure, usage } from "../core/result.js";

export async function exportData(client: Client, request: Request) {
  const { opts, words } = request;
  const format = String(opts.format),
    mode = String(opts.sampling ?? "changes");
  if (!["csv-table", "csv-list", "wpilog", "mcap"].includes(format))
    usage("Select csv-table, csv-list, wpilog or mcap");
  if (mode === "akit")
    usage(
      "Beta 2 removed akit export. Use --sampling samples for recorded samples and AdvantageKit loop cycles",
    );
  if (
    !["changes", "fixed", "samples"].includes(mode) ||
    (!opts.sampling && opts["period-ms"]) ||
    (mode === "fixed" && format !== "csv-table") ||
    (mode === "fixed" ? !(Number(opts["period-ms"]) > 0) : !!opts["period-ms"])
  )
    usage("Use changes or samples for any format, or fixed with csv-table and --period-ms");
  const target = path.resolve(words[0]);
  if (!target.endsWith("." + (format.startsWith("csv") ? "csv" : format)))
    usage("Output extension must match --format");
  const prior = fs.lstatSync(target, { throwIfNoEntry: false });
  if (prior && (!opts.overwrite || !prior.isFile() || prior.nlink !== 1))
    throw new Failure("FILE_ERROR", "Output exists or is not a regular file", 7);
  const dir = fs.mkdtempSync(path.join(path.dirname(target), ".ascope-"));
  const temp = path.join(dir, "export");
  let id: string | undefined;
  try {
    const result = await client.native("encode", request);
    if (result.error) return result;
    id = result.id;
    const fd = fs.openSync(temp, "wx", 0o600);
    try {
      for (let offset = 0; offset < result.size; offset += 512 * 1024) {
        const data = await client.call(
          (id: string, start: number) => {
            const job = (window as any).__ascopeExport;
            if (job?.id !== id) return null;
            const chunk = job.bytes.subarray(start, start + 512 * 1024);
            let str = "";
            for (let i = 0; i < chunk.length; i += 16384)
              str += String.fromCharCode(...chunk.subarray(i, i + 16384));
            return btoa(str);
          },
          id,
          offset,
        );
        if (!data) throw new Failure("EXPORT_FAILED", "Encoder data expired");
        const bytes = Buffer.from(data, "base64");
        if (!offset) {
          const header =
            format === "mcap"
              ? Buffer.from("894d434150300d0a", "hex")
              : Buffer.from(format === "wpilog" ? "WPILOG" : "Timestamp");
          if (!bytes.subarray(0, header.length).equals(header))
            throw new Failure("EXPORT_FAILED", "Unexpected file header");
        }
        fs.writeFileSync(fd, bytes);
        if (!opts.json)
          process.stderr.write("Exported " + (offset + bytes.length) + " / " + result.size + " bytes\n");
      }
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (!result.size || fs.statSync(temp).size !== result.size)
      throw new Failure("EXPORT_FAILED", "Incomplete file");
    if (opts.overwrite) fs.renameSync(temp, target);
    else fs.linkSync(temp, target);
    return { path: target, bytes: result.size, warnings: result.warnings, options: result.options };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    if (id)
      await client
        .call((id: string) => {
          const w = window as any;
          if (w.__ascopeExport?.id === id) delete w.__ascopeExport;
        }, id)
        .catch(() => {});
  }
}
