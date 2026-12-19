import type { Request } from "./protocol.js";

// Called in the renderer. Keep temporary mode/address overrides synchronous.
export function changeSource({ command, words, opts, modes }: Request, n: any) {
  const w = window as any;
  const previous = w.__ascopeLive;
  const unsupported = (message: string) => ({ error: "UNSUPPORTED", message });
  if (!Array.isArray(n.historicalSources) || typeof n.isExporting !== "boolean")
    return unsupported("Native source state unavailable");
  if (n.isExporting || w.__ascopeExport) return { error: "BUSY", message: "Export in progress" };
  if (command === "source open" || command === "source add") {
    if ((n.publisher && !n.publisher.stopped) || w.sidebar.isTuningMode)
      return { error: "PROTECTED", message: "Stop tuning or publishing first" };
    const merge = command === "source add";
    if (merge && (!n.historicalSources.length || n.liveActive))
      return { error: "NO_SOURCE", message: "Open a historical log first" };
    const count = words.length + (merge ? n.historicalSources.length : 0);
    const old = n.historicalSources.map((v: any) => v.source.UUID);
    w.messagePort.onmessage({ data: { name: "open-files", data: { files: words, merge } } });
    delete w.__ascopeLive;
    return {
      count,
      old,
      merge,
      filenames: words.map((name) => name.split(w.platform === "win32" ? "\\" : "/").at(-1)),
    };
  }

  if (command === "source disconnect") {
    if (!n.liveActive || !previous || n.liveSource !== previous.source)
      return unsupported("Only a connection started here by ascope can be stopped");
    n.liveSource.stop();
    if (n.liveSource.status !== 4) return { error: "NOT_APPLIED", message: "Source did not stop" };
    w.tuner = null;
    w.selection.setLiveDisconnected();
    n.setWindowTitle(previous.plan.address, "Disconnected");
    return { state: "stopped", connection: previous.plan, cached: true };
  }

  const prefs = w.preferences;
  const retry = command === "source reconnect";
  if (retry && (!previous || previous.source !== n.liveSource))
    return unsupported("No previous CLI connection in this Hub");
  const sim = retry ? previous.plan.target === "sim" : command === "source sim";
  const mode = retry ? previous.plan.mode : (opts.mode ?? prefs.liveMode);
  if (!modes.includes(mode) || typeof n.getRobotAddress !== "function")
    return unsupported("Unknown live mode");
  if (sim && !opts.mode && !retry && !["nt4", "nt4-akit"].includes(mode))
    return unsupported("Choose an explicit simulator --mode");
  const overrides = {
    ...prefs,
    liveMode: mode,
    systemcoreStaticAddress: opts.systemcore ?? (opts.address || retry ? "" : prefs.systemcoreStaticAddress),
    robotAddress: retry ? previous.plan.address : (opts.address ?? prefs.robotAddress),
  };
  const address = sim ? "127.0.0.1" : n.getRobotAddress(overrides, w.platform);
  if (!/^[a-z0-9][a-z0-9.-]{0,252}$/i.test(address))
    return { error: "USAGE", message: "Expected an IPv4 address or hostname" };
  const plan = {
    target: sim ? "sim" : "robot",
    mode,
    address,
    subscription: prefs.liveSubscribeMode,
    port: mode === "rlog" ? prefs.rlogPort : undefined,
  };
  if (opts["dry-run"]) return { ...plan, dryRun: true, willReplace: true };
  if (w.sidebar.isTuningMode || (n.publisher && !n.publisher.stopped))
    return { error: "PROTECTED", message: "Stop tuning or publishing in the GUI first" };
  try {
    w.preferences = overrides;
    w.messagePort.onmessage({ data: { name: "start-live", data: plan.target } });
  } finally {
    w.preferences = prefs;
  }
  return { plan };
}

// AdvantageScope replaces live sources asynchronously. Match the address before associating the connection plan.
export function attachLive(plan: { address: string }, n: any) {
  const w = window as any;
  if (!n.liveActive || n.liveSource?.address !== plan.address) return false;
  w.__ascopeLive = { source: n.liveSource, plan };
  return true;
}

// Reset the time selection only if the entire expected set of logs is still open after loading.
export function finishOpen(expected: string[], n: any) {
  if (
    n.historicalSources.length !== expected.length ||
    n.historicalSources.some((entry: any, i: number) => entry.source.UUID !== expected[i]) ||
    n.liveActive
  )
    return false;
  const s = (window as any).selection;
  s.pause();
  s.goIdle();
  return true;
}
