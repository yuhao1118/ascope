import { bounded } from "./bounded.js";
import { Tab } from "../core/catalog.js";
import type { Request } from "./protocol.js";
import { video } from "./view/video.js";
import { readFrame } from "./view/frame.js";

export async function readView(request: Request, n: any) {
  const { command, words, opts, types, timeout } = request;
  const w = window as any,
    t = w.tabs,
    s = w.selection,
    log = w.log;
  const tab = opts.tab
    ? t.tabList.find((v: any) => v.controller.UUID === opts.tab)
    : t.tabList[t.getSelectedTab()];
  if (!tab) return { error: "STALE_REF", message: "Refresh tab list" };
  const { controller: c, renderer: r, type } = tab;
  const base = { tab: c.UUID, type: types[type] };
  const [originSec, end] = log.getTimestampRange();
  const limit = Number(opts.limit ?? 50),
    offset = Number(opts.offset ?? 0);
  const page = (items: any[]) => ({
    items: items.slice(offset, offset + limit),
    offset,
    limit,
    total: items.length,
    truncated: items.length > offset + limit,
  });
  const invalid = (message: string) => ({ error: "USAGE", message });
  if (!base.type) return { error: "UNSUPPORTED", message: "Unknown tab" };
  if (
    opts.at !== undefined &&
    ![Tab.graph, Tab.field2d, Tab.field3d, Tab.joysticks, Tab.swerve, Tab.mechanism, Tab.points].includes(
      type,
    )
  )
    return invalid("This view does not support --at");
  if (opts.absolute && !opts.at && command !== "view jump") return invalid("--absolute requires --at");
  if ((opts.source || opts.match) && type !== Tab.metadata)
    return invalid("Source and name filters require Metadata");
  if (command.startsWith("video ") && type !== Tab.video) return invalid("Select a video tab");
  if (command === "view export" && type !== Tab.console) return invalid("Select a console tab");
  if (command === "view jump") {
    if (![Tab.table, Tab.console].includes(type) || tab !== t.tabList[t.getSelectedTab()])
      return invalid("Select a table or console first");
    const position = Number(words[0]) + (opts.absolute ? 0 : originSec);
    if (position < originSec || position > end) return invalid("Outside source range");
    if (type === Tab.table) {
      const prev = r.selectedTime;
      try {
        r.selectedTime = position;
        r.scrollToSelected();
      } finally {
        r.selectedTime = prev;
      }
    } else {
      r.JUMP_INPUT.value = String(position + r.displayOffset);
      r.JUMP_BUTTON.click();
    }
    return { ...base, positionSec: position, scrollTop: r.TABLE_CONTAINER.scrollTop };
  }
  if (type === Tab.documentation) return { ...base, ready: true, location: r.stateQueue ?? r.saveState() };
  if (type === Tab.video) return video(request, tab, n);
  if (
    (n.liveActive && n.liveSource?.status !== 2) ||
    n.historicalSources?.some((entry: any) => ![3, 4].includes(entry.source.status))
  )
    return { error: "SOURCE_NOT_READY", message: "Check source status" };
  const deadline = performance.now() + timeout;
  const pause = () => new Promise((resolve) => setTimeout(resolve, 35));
  // Give the Hub's lazy decoder a chance to request newly active fields.
  if (n.historicalSources?.length) {
    for (const { source } of n.historicalSources) source.updateFieldRequest();
    while (w.getLoadingFields().size && performance.now() < deadline && w.log === log) await pause();
  }
  if (w.log !== log || !t.tabList.includes(tab))
    return { error: "SOURCE_CHANGED", message: "Refresh snapshot" };
  if (w.getLoadingFields().size) return { error: "DATA_NOT_READY", message: "Fields still loading" };
  const cursor =
    opts.at !== undefined ? Number(opts.at) + (opts.absolute ? 0 : originSec) : s.getRenderTime();
  if (opts.at !== undefined && (cursor < originSec || cursor > end))
    return { error: "OUT_OF_RANGE", message: "Outside log range" };
  const meta = {
    ...base,
    originSec,
    timeSec: cursor,
    ready: true,
    sourceIds: n.historicalSources.map((e: any) => e.source.UUID),
  };

  if (type === Tab.table) {
    const keys = c.saveState(),
      timestamps = log.getTimestamps(keys);
    const rows = timestamps.slice(offset, offset + limit).map((time: number) => ({
      time,
      values: keys.map((key: string) => {
        const field = log.getField(key);
        if (!field) return null;
        const ts = field.getTimestamps();
        let lo = 0,
          hi = ts.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (ts[mid] <= time) lo = mid + 1;
          else hi = mid;
        }
        return lo ? field.data.values[lo - 1] : null;
      }),
    }));
    return bounded({ ...meta, keys, ...page(timestamps), items: rows, ready: !!timestamps.length });
  }
  if (type === Tab.console) {
    const result = c.getCommand(),
      filter = (command === "view export" && !opts.filtered ? "" : r.FILTER_INPUT.value).toLowerCase();
    const lines = result.lines.filter((line: any) =>
      filter.startsWith("!")
        ? filter.length === 1 || !line.value.toLowerCase().includes(filter.slice(1))
        : line.value.toLowerCase().includes(filter),
    );
    if (command === "view export") {
      if (!result.keyAvailable) return { error: "NO_KEY", message: "Choose an available console source" };
      return {
        filter,
        lines: lines.length,
        text:
          lines.map((l: any) => l.timestamp + " " + l.value.replace(/\x1b\[[0-9;]*m/g, "")).join("\n") +
          (lines.length ? "\n" : ""),
      };
    }
    return bounded({ ...meta, key: result.key, filter, ready: result.keyAvailable, ...page(lines) });
  }
  if (type === Tab.metadata) {
    const items = Object.entries(c.getCommand())
      .filter(([k]) => k.includes(String(opts.match ?? "")))
      .map(([key, v]: any) => ({
        key,
        ...Object.fromEntries(Object.entries(v).filter(([k]) => !opts.source || k === opts.source)),
      }))
      .filter((v) => Object.keys(v).length > 1);
    return bounded({ ...meta, ready: !!items.length, ...page(items) });
  }
  if (type === Tab.statistics) {
    if (c.TIME_RANGE.value.startsWith("live") && s.getCurrentLiveTime() === null)
      return { ...meta, ready: false, reason: "Live range requires live data" };
    c.shouldUpdate = true;
    c.lastUpdateTime = 0;
    const value = c.getCommand();
    return bounded({ ...meta, ready: !!value?.fields?.length, data: value });
  }
  if (cursor === null) return { ...meta, ready: false, reason: "Select a time with time seek or --at" };
  return bounded(readFrame(tab, cursor, meta));
}
