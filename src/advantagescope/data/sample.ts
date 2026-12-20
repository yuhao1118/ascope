import { bounded } from "../bounded.js";
import type { Request } from "../protocol.js";
import { timestampBound } from "./timestamps.js";

// Sample every field at the same instant and report missing values per field.
export async function sampleFields({ words, opts, timeout }: Request, n: any) {
  const w = window as any,
    log = w.log,
    tabs = w.tabs;
  const keys: string[] = log.getFieldKeys();
  if (
    (n.liveActive && n.liveSource?.status !== 2) ||
    n.historicalSources.some((x: any) => ![3, 4].includes(x.source.status))
  )
    return { error: "SOURCE_NOT_READY", message: "Check source status" };
  const [originSec, end] = log.getTimestampRange();
  // In live follow the clock can advance between packets. Capture it once for all fields.
  const following = opts.at === undefined && n.liveActive && w.selection.getMode() === 3;
  let at: number;
  if (following) {
    at = w.selection.getCurrentLiveTime();
    if (!Number.isFinite(at)) return { error: "SOURCE_NOT_READY", message: "Live clock unavailable" };
  } else {
    at =
      opts.at === undefined
        ? (w.selection.getSelectedTime() ?? end)
        : Number(opts.at) + (opts.absolute ? 0 : originSec);
  }
  if (at < originSec || (!following && at > end))
    return { error: "OUT_OF_RANGE", message: "Outside source range" };
  // Extend only the synchronous historical decoder request, never live subscriptions.
  if (!opts.port && n.historicalSources.length) {
    const descriptor = Object.getOwnPropertyDescriptor(tabs, "getActiveFields");
    const active = tabs.getActiveFields();
    try {
      tabs.getActiveFields = () => new Set([...active, ...words.filter((k) => keys.includes(k))]);
      n.historicalSources.forEach(({ source }: any) => source.updateFieldRequest());
    } finally {
      if (descriptor) Object.defineProperty(tabs, "getActiveFields", descriptor);
      else delete tabs.getActiveFields;
    }
    const until = performance.now() + timeout;
    while (w.log === log && words.some((k) => w.getLoadingFields().has(k)) && performance.now() < until)
      await new Promise((resolve) => setTimeout(resolve, 40));
  }
  if (w.log !== log) return { error: "SOURCE_CHANGED", message: "Log replaced" };
  const items = words.map((key) => {
    if (!keys.includes(key)) return { key, reason: "NO_KEY" };
    if (w.getLoadingFields().has(key)) return { key, reason: "DATA_NOT_READY" };
    if ([0, 7].includes(log.getType(key))) return { key, reason: "READ_CHILDREN" };
    const field = log.getField(key),
      ts = field.getTimestamps();
    const index = timestampBound(ts, at, "upper") - 1;
    if (index < 0) return { key, reason: ts.length ? "NO_SAMPLE" : "DATA_NOT_READY" };
    return {
      key,
      value: field.data.values[index],
      sampleSec: ts[index],
      relativeSec: ts[index] - originSec,
    };
  });
  return bounded({ originSec, requestedSec: at, items }, "Read fewer keys");
}
