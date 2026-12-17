import type { Request } from "./protocol.js";

// Use the application's encoder. No path or arbitrary IPC message is passed
// to Electron's main process. Transfer bounded chunks into a private file.
export async function encode({ opts, prefixes, timeout }: Request, n: any) {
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
