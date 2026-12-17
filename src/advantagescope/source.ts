import type { Request } from "./hub.js";
import type { Client } from "../cdp/client.js";
import { hub } from "./hub.js";
import { setTimeout as delay } from "node:timers/promises";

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

export async function startSource(client: Client, request: Request) {
  const pending = await client.native(changeSource, request);
  if (pending.error || pending.dryRun || pending.state) return pending;
  if (pending.plan) {
    const attached = await client.native((plan: any, n: any) => {
      const w = window as any;
      if (!n.liveActive || n.liveSource?.address !== plan.address) return false;
      w.__ascopeLive = { source: n.liveSource, plan };
      return true;
    }, pending.plan);
    if (!attached)
      return { error: "SOURCE_CHANGED", message: "Live target did not match. Check source status" };
  }
  const end = performance.now() + request.timeout - 100;
  while (performance.now() < end) {
    const state = await client.native(hub, request);
    if (state.state === "error")
      return { error: "SOURCE_ERROR", message: "Application reported a source error. Inspect source list" };
    if (pending.plan) {
      if (!state.connection?.target) return { error: "SOURCE_CHANGED", message: "Connection changed" };
      if (state.state === "connected" && state.liveSec !== null) return state;
    } else if (state.sources.length === pending.count && state.state === "indexed") {
      const ids = state.sources.map((s: any) => s.id);
      if (
        (pending.merge && pending.old.some((id: string, i: number) => id !== ids[i])) ||
        (!pending.merge && ids.some((id: string) => pending.old.includes(id)))
      )
        return { error: "SOURCE_CHANGED", message: "Unexpected log set" };
      const files = state.sources.slice(pending.merge ? pending.old.length : 0);
      if (files.some((entry: any, i: number) => entry.name !== pending.filenames[i]))
        return { error: "SOURCE_CHANGED", message: "File list changed while loading" };
      if (
        !(await client.native((expected: string[], n: any) => {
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
        }, ids))
      )
        return { error: "SOURCE_CHANGED", message: "Source changed before completion" };
      return state;
    }
    await delay(80);
  }
  return {
    error: "TIMEOUT",
    message:
      "Source not ready. Check source status. A live connection may keep searching until source disconnect.",
  };
}
