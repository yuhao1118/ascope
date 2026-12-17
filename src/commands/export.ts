import fs from "node:fs";
import path from "node:path";
import type { Client } from "../cdp/client.js";
import type { Request } from "../advantagescope/hub.js";
import { Failure, usage } from "../core/result.js";

// Use the application's encoder. No path or arbitrary IPC message is passed
// to Electron's main process. Transfer bounded chunks into a private file.
async function encode({ opts, prefixes, timeout }: Request, n: any) {
  const w = window as any,
    log = w.log;
  if (!n.WorkerManager || !n.setExporting)
    return { error: "UNSUPPORTED", message: "No compatible export worker" };
  if (n.isExporting || w.__ascopeExport) return { error: "BUSY", message: "An export is still active" };
  if (
    !(n.liveActive
      ? n.liveSource?.status === 2
      : n.historicalSources.length && n.historicalSources.every((e: any) => [3, 4].includes(e.source.status)))
  )
    return { error: "SOURCE_NOT_READY", message: "Open a log or connect first" };
  const options = {
    format: opts.format,
    samplingMode: opts.sampling ?? "changes",
    samplingPeriod: Number(opts["period-ms"] ?? 20),
    prefixes: prefixes.join(","),
    includeGenerated: !!opts["include-generated"],
  };
  if (
    options.samplingMode === "akit" &&
    !n.AKIT_TIMESTAMP_KEYS.some((k: string) => log.getFieldKeys().includes(k))
  )
    return { error: "NO_KEY", message: "No AdvantageKit timestamps" };
  const [start, end] = log.getTimestampRange();
  if (
    options.samplingMode === "fixed" &&
    (((end - start) * 1000) / options.samplingPeriod > 1e7 || start + options.samplingPeriod / 1000 <= start)
  )
    return { error: "TOO_LARGE", message: "Increase the sample period" };
  const job: any = { id: crypto.randomUUID(), progress: 0 };
  w.__ascopeExport = job;
  n.setExporting(true);
  let timer: number | undefined;
  let worker: any;
  try {
    const expire = new Promise((_, reject) => {
      timer = window.setTimeout(() => reject(Error("timeout")), timeout);
    });
    await Promise.race([Promise.all(n.historicalSources.map((v: any) => v.source.loadAllFields())), expire]);
    if (log !== w.log) throw Error("changed");
    const index = n.WorkerManager.globalRequestId;
    const task = n.WorkerManager.request(
      "../bundles/exportWorker.js",
      { options, log: log.toSerialized() },
      (v: number) => (job.progress = v),
    );
    worker = n.WorkerManager.workers[index];
    const data: any = await Promise.race([task, expire]);
    if (log !== w.log) throw Error("changed");
    job.bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
    const warnings =
      n.liveActive &&
      (w.preferences.liveSubscribeMode === "low-bandwidth" ||
        n.liveSource?.constructor.name.includes("Phoenix"))
        ? ["Live data may be incomplete"]
        : [];
    window.setTimeout(() => {
      if (w.__ascopeExport === job) delete w.__ascopeExport;
    }, 300000);
    return { id: job.id, size: job.bytes.length, warnings, options };
  } catch (e: any) {
    if (worker) worker.worker.terminate();
    if (worker)
      for (const key in n.WorkerManager.workers)
        if (n.WorkerManager.workers[key] === worker) delete n.WorkerManager.workers[key];
    delete w.__ascopeExport;
    return {
      error:
        e?.message === "timeout" ? "TIMEOUT" : e?.message === "changed" ? "SOURCE_CHANGED" : "EXPORT_FAILED",
      message: "Native export did not complete",
    };
  } finally {
    window.clearTimeout(timer);
    n.setExporting(false);
  }
}

export async function exportData(client: Client, request: Request) {
  const { opts, words } = request;
  const format = String(opts.format),
    mode = String(opts.sampling ?? "changes");
  if (!["csv-table", "csv-list", "wpilog", "mcap"].includes(format))
    usage("Select csv-table, csv-list, wpilog or mcap");
  if (
    !["changes", "fixed", "akit"].includes(mode) ||
    (!opts.sampling && opts["period-ms"]) ||
    (opts.sampling && format !== "csv-table") ||
    (mode === "fixed" ? !(Number(opts["period-ms"]) > 0) : !!opts["period-ms"])
  )
    usage("Only csv-table supports sampling. Use --period-ms with fixed");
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
    const result = await client.native(encode, request);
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
