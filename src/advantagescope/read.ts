import type { Request } from "./hub.js";

export async function readView({ command, words, opts, types, timeout }: Request, n: any) {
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
  if (opts.at !== undefined && ![1, 2, 3, 8, 9, 10, 11].includes(type))
    return invalid("This view does not support --at");
  if (opts.absolute && !opts.at && command !== "view jump") return invalid("--absolute requires --at");
  if ((opts.source || opts.match) && type !== 12) return invalid("Source and name filters require Metadata");
  if (command.startsWith("video ") && type !== 7) return invalid("Select a video tab");
  if (command === "view export" && type !== 5) return invalid("Select a console tab");
  if (command === "view jump") {
    if (![4, 5].includes(type) || tab !== t.tabList[t.getSelectedTab()])
      return invalid("Select a table or console first");
    const position = Number(words[0]) + (opts.absolute ? 0 : originSec);
    if (position < originSec || position > end) return invalid("Outside source range");
    if (type === 4) {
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
  if (type === 0) return { ...base, ready: true, location: r.stateQueue ?? r.saveState() };
  if (type === 7) {
    if (command === "video open") {
      if (!opts.interactive || tab !== t.tabList[t.getSelectedTab()])
        return invalid("Select the Video tab and specify --interactive");
      c.LOCAL_SOURCE.click();
      return { ...base, pickerRequested: true, ready: false, next: "video status" };
    }
    const ready = c.hasData(),
      input = c.VIDEO_TIMELINE_INPUT;
    if (command !== "video status" && command !== "view read") {
      if (!ready) return { error: "DATA_NOT_READY", message: "Open a local file in the Video tab first" };
      if (command === "video sync") {
        const mode = words[0];
        if (mode === "auto") {
          const enabled = n.getEnabledData(log);
          const index = enabled?.values.findIndex(
            (v: boolean, i: number) => i > 0 && !v && enabled.values[i - 1],
          );
          if (!(c.autoEndFrame > 0) || !(index >= 0)) return invalid("Automatic sync point unavailable");
          c.playing = false;
          c.locked = true;
          c.lockedStartLog = enabled.timestamps[index] - (c.autoEndFrame - 1) / c.fps;
          c.updateButtons();
        } else if (["lock", "unlock"].includes(mode)) {
          if (mode === "lock" && s.getSelectedTime() === null) return invalid("Select a log time first");
          if (c.locked !== (mode === "lock")) (c.locked ? c.UNLOCK_BUTTON : c.LOCK_BUTTON).click();
        } else return invalid("Choose auto, lock or unlock");
      } else if (c.locked) return { error: "PROTECTED", message: "Unlock video sync first" };
      else if (command === "video play" || command === "video pause") {
        if (c.playing !== (command === "video play")) (c.playing ? c.PAUSE_BUTTON : c.PLAY_BUTTON).click();
      } else {
        if (command === "video step" && c.playing) return invalid("Pause before stepping");
        const step = command === "video step",
          delta = step ? Number(words[0]) : Math.round(Number(words[0]) * c.fps);
        input.value = String((step || opts.relative ? Number(input.value) : 1) + delta);
        input.dispatchEvent(new Event("input"));
      }
    }
    const frame = ready ? Number(input.value) : null;
    return {
      ...base,
      ready,
      frame,
      frameReady: frame !== null && frame <= c.completedFrames,
      mediaSec: frame === null ? null : (frame - 1) / c.fps,
      fps: c.fps,
      completedFrames: c.completedFrames,
      totalFrames: c.totalFrames,
      playing: c.playing,
      locked: c.locked,
      offsetSec: c.locked ? c.lockedStartLog : null,
      logSec: s.getRenderTime(),
      open: "manual: Video > Local File",
    };
  }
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
  function bounded(value: unknown) {
    const json = JSON.stringify(value, (_, v) =>
      typeof v === "number" && !Number.isFinite(v) ? { nonFinite: String(v) } : v,
    );
    return new TextEncoder().encode(json).length > 2 ** 20
      ? { error: "TOO_LARGE", message: "Narrow fields or reduce --limit" }
      : JSON.parse(json);
  }
  if (type === 4) {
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
  if (type === 5) {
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
  if (type === 12) {
    const items = Object.entries(c.getCommand())
      .filter(([k]) => k.includes(String(opts.match ?? "")))
      .map(([key, v]: any) => ({
        key,
        ...Object.fromEntries(Object.entries(v).filter(([k]) => !opts.source || k === opts.source)),
      }))
      .filter((v) => Object.keys(v).length > 1);
    return bounded({ ...meta, ready: !!items.length, ...page(items) });
  }
  if (type === 6) {
    if (c.TIME_RANGE.value.startsWith("live") && s.getCurrentLiveTime() === null)
      return { ...meta, ready: false, reason: "Live range requires live data" };
    c.shouldUpdate = true;
    c.lastUpdateTime = 0;
    const value = c.getCommand();
    return bounded({ ...meta, ready: !!value?.fields?.length, data: value });
  }
  if (cursor === null) return { ...meta, ready: false, reason: "Select a time with time seek or --at" };
  // getCommand is synchronous. Override only the time accessor while computing
  // this one frame. No selection events, playback changes, or persistent state.
  const descriptor = Object.getOwnPropertyDescriptor(s, "getRenderTime");
  let result: any;
  try {
    s.getRenderTime = () => cursor;
    result = c.getCommand();
  } finally {
    if (descriptor) Object.defineProperty(s, "getRenderTime", descriptor);
    else delete s.getRenderTime;
  }
  if (type === 1) {
    for (const name of ["leftFields", "rightFields", "discreteFields"]) {
      result[name] = result[name].map(({ timestamps, values, ...field }: any) => {
        const i = timestamps.findLastIndex((ts: number) => ts <= cursor);
        return { ...field, sampleSec: timestamps[i] ?? null, value: values[i] ?? null };
      });
    }
  }
  if (type === 8) {
    const slots = c.saveState();
    let index = 0;
    result = slots.map((layout: string, slot: number) => {
      if (layout === "None") return { slot, configured: false };
      const value = result[index++];
      const ks: string[] = log.getFieldKeys();
      const fields = ks.filter((k) =>
        c
          .getActiveFields()
          .some(
            (key: string) => key.endsWith(String(slot)) && k.replace(/^\/Log\d+/, "").startsWith(key + "/"),
          ),
      );
      const available = fields.some((k) => log.getField(k)?.getTimestamps()[0] <= cursor);
      const nameKey = fields.find((k) => k.endsWith("/Name") || k.endsWith("/name"));
      const names = nameKey && log.getString(nameKey, cursor, cursor);
      return {
        slot,
        configured: true,
        available,
        name: names && names.timestamps[0] <= cursor ? names.values[0] : null,
        ...value,
      };
    });
  }
  const state = c.saveState();
  const sources =
    type === 1
      ? [...state.leftSources, ...state.rightSources, ...state.discreteSources]
      : type === 10
        ? state
        : (state.sources ?? []);
  const visible = sources.filter((x: any) => x.visible);
  const keys = new Set(log.getFieldKeys());
  const missing = visible.map((x: any) => x.logKey).filter((key: string) => !keys.has(key));
  const ready =
    type === 8
      ? result.some((slot: any) => slot.available)
      : result != null && visible.length > 0 && !missing.length;
  return bounded({
    ...meta,
    ready,
    missing,
    reason: ready ? undefined : missing.length ? "Unavailable bindings" : "No visible data",
    data: result,
    camera: type === 3 ? (r.saveState() ?? r.stateRestoreCache) : undefined,
  });
}
