import type { Request } from "./hub.js";

// This function runs in the renderer. Keep paging and sample slicing on the application side.
export async function data({ command, words, opts, timeout }: Request, n: any = {}) {
  const w = window as any,
    log = w.log,
    tabs = w.tabs;
  const key = words[0],
    limit = Number(opts.limit ?? 50),
    offset = Number(opts.offset ?? 0);
  const kinds = ["Raw", "Boolean", "Number", "String", "BooleanArray", "NumberArray", "StringArray", "Empty"];
  const keys: string[] = log.getFieldKeys();
  if (command === "data tree") {
    let children = log.getFieldTree();
    const parts = String(opts.prefix ?? "")
      .split("/")
      .filter(Boolean);
    for (const part of parts) {
      if (!Object.hasOwn(children, part)) return { error: "NO_KEY", message: "Unknown field tree path" };
      children = children[part].children;
    }
    const names = Object.keys(children).sort();
    return {
      items: names.slice(offset, offset + limit).map((name) => ({
        name,
        path: "/" + [...parts, name].join("/"),
        key: children[name].fullKey,
        children: Object.keys(children[name].children).length,
      })),
      offset,
      limit,
      total: names.length,
      truncated: offset + limit < names.length,
    };
  }
  if (command === "data describe") {
    if (!keys.includes(key)) return { error: "NO_KEY", message: "Unknown field" };
    const origin =
      n.historicalSources?.find(
        ({ source }: any) => source.keyPrefix && key.startsWith(source.keyPrefix + "/"),
      ) ?? n.historicalSources?.[0];
    return {
      key,
      name: key.split("/").at(-1),
      type: kinds[log.getType(key)],
      structured: log.getStructuredType(key),
      wpilibType: log.getWpilibType(key),
      generated: log.isGenerated(key),
      metadata: log.getMetadataString(key),
      unit: log.getUnit(key),
      source: origin?.source.UUID ?? null,
      loading: w.getLoadingFields().has(key),
    };
  }
  if (command === "data sample") {
    if (
      (n.liveActive && n.liveSource?.status !== 2) ||
      n.historicalSources.some((x: any) => ![3, 4].includes(x.source.status))
    )
      return { error: "SOURCE_NOT_READY", message: "Check source status" };
    const [originSec, end] = log.getTimestampRange();
    const at =
      opts.at === undefined
        ? (w.selection.getSelectedTime() ?? end)
        : Number(opts.at) + (opts.absolute ? 0 : originSec);
    if (at < originSec || at > end) return { error: "OUT_OF_RANGE", message: "Outside source range" };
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
      const index = ts.findLastIndex((time: number) => time <= at);
      if (index < 0) return { key, reason: ts.length ? "NO_SAMPLE" : "DATA_NOT_READY" };
      return {
        key,
        value: field.data.values[index],
        sampleSec: ts[index],
        relativeSec: ts[index] - originSec,
      };
    });
    const result = JSON.stringify({ originSec, requestedSec: at, items }, (_, v) =>
      typeof v === "number" && !Number.isFinite(v) ? { nonFinite: String(v) } : v,
    );
    if (new TextEncoder().encode(result).length > 1024 * 1024)
      return { error: "TOO_LARGE", message: "Read fewer keys" };
    return JSON.parse(result);
  }
  if (command === "data list") {
    const matches = keys.filter((k) => k.includes(String(opts.match ?? ""))).sort();
    const items = matches.slice(offset, offset + limit).map((k) => ({
      key: k,
      type: kinds[log.getType(k)],
      structured: log.getStructuredType(k),
      generated: log.isGenerated(k),
    }));
    return { items, offset, limit, total: matches.length, truncated: offset + limit < matches.length };
  }
  // A failed connection can leave the previous log object visible in the Hub.
  if (
    typeof document !== "undefined" &&
    ((n.liveActive && n.liveSource?.status !== 2) ||
      / \((Searching|Loading|Error|Disconnected)\) — AdvantageScope$/.test(document.title))
  )
    return { error: "SOURCE_NOT_READY", message: "Check source status before reading cached values" };
  if (!keys.includes(key))
    return { error: "NO_KEY", message: "Unknown key. Check data list, including NT: prefixes." };
  const point = command === "data get";
  const [originSec, end] = log.getTimestampRange();
  const base = opts.absolute ? 0 : originSec;
  const implicit = point && opts.at === undefined;
  const from = point
    ? implicit
      ? (w.selection.getSelectedTime() ?? end)
      : base + Number(opts.at)
    : base + Number(opts.from);
  const to = point ? from : base + Number(opts.to);
  if (from > to || (!implicit && (from < originSec || to > end)))
    return {
      error: "OUT_OF_RANGE",
      message: "Expected times in " + (originSec - base) + ".." + (end - base),
    };
  if (log.getType(key) === 7)
    return {
      key,
      type: "Empty",
      structured: log.getStructuredType(key),
      children: keys.filter((k) => k.startsWith(key + "/")).slice(0, limit),
    };
  // HistoricalDataSource replaces the LogField object when the worker finishes.
  const loaded = () => (log.getField(key)?.getTimestamps().length ?? 0) > 0 && !w.getLoadingFields().has(key);
  const deadline = performance.now() + timeout;
  const live = w.selection.getCurrentLiveTime() !== null;
  const temporaryLive =
    live &&
    implicit &&
    [0, 3].includes(w.selection.getMode()) &&
    w.preferences?.liveSubscribeMode === "low-bandwidth" &&
    !tabs.getActiveFields().has(key);
  if (temporaryLive && opts.port)
    return { error: "DATA_NOT_READY", message: "Bind this key to a visible table for live updates" };
  if ((!loaded() || temporaryLive) && !opts.port) {
    const original = tabs.tabList[tabs.getSelectedTab()].controller.UUID;
    const locate = (id: string) => tabs.tabList.findIndex((tab: any) => tab.controller.UUID === id);
    let temp: string | undefined;
    try {
      if (!tabs.getActiveFields().has(key)) {
        tabs.addTab(4);
        const controller = tabs.tabList[tabs.getSelectedTab()].controller;
        temp = controller.UUID;
        controller.restoreState([key]);
        tabs.setSelected(locate(original));
      }
      // Allow the application's low-bandwidth subscription loop to attach to the new column.
      if (temporaryLive && temp) await new Promise((resolve) => setTimeout(resolve, Math.min(250, timeout)));
      while (w.log === log && !loaded() && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 45));
      }
    } finally {
      if (temp && locate(temp) >= 0) {
        const i = locate(temp),
          tab = tabs.tabList[i];
        if (
          tab.title ||
          JSON.stringify(tab.controller.saveState()) !== JSON.stringify([key]) ||
          tabs.activeXRUUID === temp ||
          tabs.activeSatellites.includes(temp)
        )
          return { error: "CLEANUP", message: "Temporary table changed. Inspect tab " + temp };
        tabs.close(i);
        if (locate(temp) >= 0) return { error: "CLEANUP", message: "Unable to remove temporary tab " + temp };
      }
    }
  }
  if (log !== w.log || (live && w.selection.getCurrentLiveTime() === null))
    return { error: "SOURCE_CHANGED", message: "Source changed while loading" };
  if (!loaded())
    return {
      error: "DATA_NOT_READY",
      message: "No decoded samples yet. Bind to a table with view bind KEY --as column or allow more time.",
    };
  const field = log.getField(key);
  const timestamps: number[] = field.getTimestamps();
  if (log.getType(key) === 0)
    return {
      key,
      type: kinds[log.getType(key)],
      structured: log.getStructuredType(key),
      children: log
        .getFieldKeys()
        .filter((k: string) => k.startsWith(key + "/"))
        .slice(0, limit),
      hint: "Use data list --match with the parent key and read a decoded child.",
    };
  // Upper/lower bounds exclude the adjacent points returned by Log.getRange.
  function bound(time: number, after: boolean) {
    let lo = 0,
      hi = timestamps.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (timestamps[mid] < time || (after && timestamps[mid] === time)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const requestedSec =
    implicit && live && [0, 3].includes(w.selection.getMode()) ? w.selection.getCurrentLiveTime() : from;
  function sample(i: number) {
    return {
      sampleSec: timestamps[i],
      relativeSec: timestamps[i] - originSec,
      value: field.data.values[i],
    };
  }
  let result;
  if (point) {
    const index = bound(requestedSec, true) - 1;
    if (index < 0) return { error: "NO_SAMPLE", message: "No sample at or before the requested time" };
    result = { key, originSec, requestedSec, ...sample(index) };
  } else {
    const first = bound(from, false),
      total = bound(to, true) - first;
    const items = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) =>
      sample(first + offset + i),
    );
    result = {
      key,
      originSec,
      fromSec: from,
      toSec: to,
      items,
      total,
      offset,
      limit,
      truncated: offset + limit < total,
    };
  }
  const json = JSON.stringify(result, (_, value) =>
    typeof value === "number" && !Number.isFinite(value) ? { nonFinite: String(value) } : value,
  );
  if (new TextEncoder().encode(json).length > 1024 * 1024)
    return { error: "TOO_LARGE", message: "Reduce --limit or read a child key" };
  return JSON.parse(json);
}
