import type { Options } from "../core/result.js";
export const version = "27.0.0-alpha-6";
// Functions sent to the Hub are self-contained. The upstream runtime has no published TS interface.
export type Request = {
  command: string;
  words: string[];
  opts: Options;
  timeout: number;
  layout?: any;
  types: string[];
  modes: string[];
  settings: Record<string, string>;
  prefixes: string[];
  recipe?: any;
};
export function probe() {
  const w = window as any;
  return {
    version: w.appVersion,
    ready: !!(
      w.platform &&
      w.assets &&
      w.preferences &&
      w.messagePort?.onmessage &&
      w.log?.getFieldKeys &&
      w.tabs?.saveState &&
      w.selection?.getMode
    ),
    assetFailures: w.assets?.loadFailures,
    liveMode: w.preferences?.liveMode,
  };
}
export async function hub({ command, words, opts, timeout, types: names, modes }: Request, native: any = {}) {
  const w = window as any,
    t = w.tabs,
    s = w.selection;
  const [arg, arg2] = words;

  const start = performance.now();
  const until = async (check: () => boolean) => {
    while (!check()) {
      if (performance.now() - start >= timeout) return false;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return true;
  };
  const source = () => {
    const title = document.title.replace(/ — AdvantageScope$/, "");
    const live = s.getCurrentLiveTime();
    const files = w.sidebar.getFilenames();
    const sources = (native.historicalSources ?? []).map(({ source }: any, i: number) => ({
      name: files[i],
      id: source.UUID,
      prefix: source.keyPrefix,
      state: ["waiting", "reading", "indexing", "decoding", "idle", "error", "stopped"][source.status],
      loading: source.getLoadingFields().size,
    }));
    const active = native.liveActive && native.liveSource;
    let state = "unknown";
    if (active)
      state = [
        "waiting",
        w.log.getFieldCount() ? "disconnected" : "searching",
        "connected",
        "error",
        "stopped",
      ][active.status];
    else if (sources.length)
      state = sources.some((x: any) => x.state === "error")
        ? "error"
        : sources.every((x: any) => ["idle", "decoding"].includes(x.state))
          ? "indexed"
          : "loading";
    else if (live !== null) state = "connected";
    else if (files.length && w.log.getFieldCount() && !/ \(Loading\)$/.test(title)) state = "indexed";
    return {
      title,
      sources,
      files,
      modes,
      subscription: w.preferences.liveSubscribeMode,
      discardSec: w.preferences.liveDiscard,
      connection: active
        ? w.__ascopeLive?.source === active
          ? w.__ascopeLive.plan
          : { address: active.address }
        : null,
      state,
      liveSec: live,
      range: w.log.getTimestampRange(),
      fields: w.log.getFieldCount(),
      keys: w.log.getFieldKeys().length,
      loading: w.getLoadingFields().size,
    };
  };
  function time() {
    const selectedSec = s.getSelectedTime(),
      originSec = w.log.getTimestampRange()[0];
    return {
      mode: ["idle", "static", "playback", "locked"][s.getMode()],
      originSec,
      selectedSec,
      relativeSec: selectedSec === null ? null : selectedSec - originSec,
      range: w.log.getTimestampRange(),
      visible: s.getTimelineRange(),
      speed: s.playbackSpeed,
      loop: s.playbackLooping,
      previewSec: s.getHoveredTime(),
      timestamps: w.preferences.timestamps,
      liveSec: s.getCurrentLiveTime(),
    };
  }
  function tabs() {
    const selected = t.getSelectedTab();
    return t.tabList.map((tab: any, i: number) => ({
      id: tab.controller.UUID,
      type: names[tab.type] ?? "unsupported",
      title: tab.title,
      position: i,
      displayTitle:
        tab.title ||
        (tab.type === 0 ? "Documentation" : native.getDefaultTabTitle?.(tab.type)) ||
        names[tab.type],
      selected: i === selected,
    }));
  }
  const before = w.log;
  if (command.startsWith("source ")) return source();
  const canSave =
    !t.activeXRUUID &&
    !t.activeSatellites.length &&
    t.tabList.length <= 100 &&
    t.tabList.every((x: any) => names[x.type]);
  if (command === "capabilities") {
    const tab = opts.tab
      ? t.tabList.find((x: any) => x.controller.UUID === opts.tab)
      : t.tabList[t.getSelectedTab()];
    if (!tab) return { error: "STALE_REF", message: "Refresh tab list" };
    const type = names[tab.type];
    const active = source();
    const ready = ["indexed", "connected"].includes(active.state);
    const mutable =
      !t.activeSatellites.includes(tab.controller.UUID) && t.activeXRUUID !== tab.controller.UUID;
    const actions: Record<string, string> = {
      "tab types": "available",
      "tab add": "available",
      "tab list": "available",
      "tab select": "available",
      "tab move": tab.type !== 0 && type && mutable ? "available" : "unavailable: protected tab",
      "view show": type ? "available" : "unavailable: unknown type",
      "view options": type ? "available" : "unavailable: unknown type",
      "view set":
        mutable && [1, 2, 3, 5, 6, 8, 9, 11].includes(tab.type)
          ? "conditional: see view options"
          : "unavailable: no editable settings",
      "view export":
        tab.type === 5 ? "conditional: requires a message binding" : "unavailable: select console",
      "source add": active.state === "indexed" ? "available" : "unavailable: requires historical logs",
      "source disconnect":
        active.connection?.target && active.state !== "stopped"
          ? "available"
          : "unavailable: requires CLI connection",
      "source reconnect": active.connection?.target ? "available" : "unavailable: no previous CLI target",
      "data sample": ready ? "available" : "conditional: source must be ready",
      "time segments": ready ? "available" : "conditional: source must be ready",
      "layout save": canSave ? "available" : "conditional: close external views or inspect unknown tabs",
      "view read": type ? "available" : "unavailable: unknown type",
      "view bind":
        mutable && [1, 2, 3, 4, 5, 6, 9, 10, 11].includes(tab.type)
          ? "conditional: see view options"
          : "unavailable: no bindings",
      "source connect": "conditional: explicit target or configured robot address, preview with --dry-run",
      "data export": native.WorkerManager ? "conditional: requires a ready source" : "unavailable: no worker",
      "window new": "manual: File > New Window",
      "video open": "manual: video open --interactive requires user file selection",
      "window fullscreen": "manual: View menu",
      "window zoom": "manual: View menu",
      "window popout": opts.port ? "unavailable: external session" : "conditional: select an eligible tab",
      "prefs set": opts.port ? "unavailable: external session" : "conditional: allowlisted preferences only",
      download: "unavailable",
      publish: "unavailable",
      tuning: "unavailable",
      xr: "unavailable",
      "online video": "unavailable",
    };
    const operations = Object.entries(actions).map(([action, description]) => {
      const [status, reason] = description.split(": ");
      const next =
        action === "source connect"
          ? "source connect --dry-run"
          : action.startsWith("view ")
            ? "view options --json"
            : action.startsWith("source ")
              ? "source status --json"
              : action + " --help";
      return {
        action,
        status,
        reason: reason ?? (status === "unavailable" ? "outside implemented scope" : undefined),
        next: ["available", "conditional"].includes(status) ? next : undefined,
      };
    });
    return {
      version: w.appVersion,
      types: names,
      modes,
      tab: tab.controller.UUID,
      type,
      source: active,
      actions,
      operations,
    };
  }
  if (command === "screenshot") {
    const index = t.getSelectedTab();
    const tab = t.tabList[index].controller.UUID;
    const ready = await until(() => w.getLoadingFields().size === 0);
    if (!ready) return { error: "TIMEOUT", message: "Fields still loading" };
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (w.log !== before || tab !== t.tabList[t.getSelectedTab()]?.controller.UUID)
      return { error: "SOURCE_CHANGED", message: "Target changed before capture" };
    return { tab, time: time() };
  }
  if (command === "snapshot") {
    const current = t.tabList[t.getSelectedTab()];
    const controller = current.controller.saveState();
    return {
      version: w.appVersion,
      source: source(),
      time: time(),
      tabs: tabs(),
      view: {
        tab: current.controller.UUID,
        field: controller?.game ?? controller?.field,
        active: current.controller.getActiveFields().slice(0, 12),
      },
      actions: [
        "source open",
        ...(["nt4", "nt4-akit"].includes(w.preferences.liveMode) ? ["source sim"] : []),
        "tab list",
        ...(canSave ? ["layout save"] : []),
        "screenshot",
        ...(["connected", "indexed"].includes(source().state) && w.log.getFieldCount()
          ? ["data list", "data get", "time seek"]
          : []),
        ...(names[current.type] ? ["view show", "view options"] : []),
      ],
    };
  }
  if (command.startsWith("time ")) {
    if (command === "time status") return time();
    if (native.liveActive && native.liveSource?.status !== 2)
      return { error: "SOURCE_NOT_READY", message: "Disconnected. See source status" };
    if (!w.log.getFieldCount()) return { error: "NO_SOURCE", message: "Open a log or connect to SIM" };
    const [lo, hi] = w.log.getTimestampRange();
    const n = Number(arg);
    if (command === "time segments" || command === "time zoom") {
      const segments = native.getRobotStateRanges(w.log).map((v: any) => ({ ...v, end: v.end ?? hi }));
      if (command === "time segments") return { originSec: lo, segments };
      const enabled = segments.filter((v: any) => v.mode !== "disabled");
      if (arg === "all") s.setTimelineRange([lo, hi], true);
      else if (arg !== "enabled") return { error: "USAGE", message: "Choose all or enabled" };
      else if (!enabled.length) return { error: "NO_SAMPLE", message: "No enabled interval" };
      else s.setTimelineRange([enabled[0].start, enabled.at(-1).end], false);
      return time();
    }
    if (command === "time step") {
      if (s.getMode() !== 1) return { error: "USAGE", message: "Seek or pause first" };
      let steps = 0;
      for (; steps < Math.abs(n); steps++) {
        const prev = s.getSelectedTime();
        s.stepCycle(n > 0);
        if (prev === s.getSelectedTime()) break;
      }
      return { ...time(), steps: steps * Math.sign(n) };
    }
    if (command === "time pan") {
      const [a, b] = s.getTimelineRange();
      const offset = Math.max(lo - a, Math.min(n, hi - b));
      s.setTimelineRange([a + offset, b + offset], false);
      return time();
    }
    if (command === "time loop") {
      if (!["on", "off"].includes(arg)) return { error: "USAGE", message: "Choose on or off" };
      s.setPlaybackLooping(arg === "on");
      return time();
    }
    if (command === "time speed") {
      if (!(n > 0)) return { error: "USAGE", message: "Expected positive speed" };
      s.setPlaybackSpeed(n);
      return time();
    }
    if (command === "time idle") {
      s.pause();
      s.goIdle();
    }
    if (command === "time unlock") s.unlock();
    const values = words.map((v) => Number(v) + (opts.absolute ? 0 : lo));
    if (values.some((v) => v < lo || v > hi))
      return { error: "OUT_OF_RANGE", message: "Time outside source range " + lo + ".." + hi };
    if (command === "time preview") s.setHoveredTime(opts.clear ? null : values[0]);
    if (command === "time seek") {
      s.pause();
      s.setSelectedTime(values[0]);
      if (s.getSelectedTime() !== values[0]) return { error: "NOT_APPLIED", message: "Could not set cursor" };
    } else if (command === "time range") {
      if (values[0] >= values[1]) return { error: "USAGE", message: "Range must increase" };
      s.setTimelineRange(values, false);
    } else if (command === "time play") {
      if (s.getMode() === 3 || (s.getSelectedTime() ?? lo) >= hi)
        return { error: "END", message: "Seek before the end to play" };
      s.setPlaybackSpeed(Number(opts.speed ?? 1));
      s.play();
      if (s.getMode() !== 2) return { error: "NOT_APPLIED", message: "Playback did not start" };
    } else if (command === "time pause") s.pause();
    else if (command === "time follow") {
      if (s.getCurrentLiveTime() === null) return { error: "NOT_LIVE", message: "Connect to SIM first" };
      s.lock();
      if (s.getMode() !== 3) return { error: "NOT_APPLIED", message: "Live follow failed" };
    }
    return time();
  }
  if (command === "tab list") return tabs();
  if (command === "tab add") {
    const count = t.tabList.length;
    t.addTab(names.indexOf(arg));
    const i = t.getSelectedTab();
    const reused = count === t.tabList.length;
    if (names[t.tabList[i].type] !== arg) return { error: "NOT_APPLIED", message: "Wrong tab selected" };
    if (opts.title && !reused) t.renameTab(i, opts.title);
    return { ...tabs()[i], reused };
  }
  if (["tab next", "tab prev"].includes(command)) {
    const i = t.getSelectedTab();
    t.setSelected(i + (command === "tab next" ? 1 : -1));
    return { ...tabs()[t.getSelectedTab()], unchanged: i === t.getSelectedTab() };
  }
  const index = t.tabList.findIndex((tab: any) => tab.controller.UUID === arg);
  if (index < 0) return { error: "STALE_REF", message: "Refresh tab list" };
  if (command === "tab select") t.setSelected(index);
  else if (
    !index ||
    t.activeXRUUID === arg ||
    t.activeSatellites.includes(arg) ||
    !names[t.tabList[index].type]
  )
    return { error: "PROTECTED", message: "Cannot modify protected tab" };
  else if (command === "tab move") {
    const dest = tabs().findIndex((x: any) => x.id === (opts.before || opts.after));
    if (dest < 0) return { error: "STALE_REF", message: "Refresh tab list" };
    if (dest === index) return { ...tabs()[index], unchanged: true };
    const position = dest + Number(!!opts.after) - Number(dest > index);
    if (position === 0) return { error: "PROTECTED", message: "Documentation must stay first" };
    t.shift(index, position - index);
    return tabs()[position];
  } else if (command === "tab close") {
    t.close(index);
    if (t.isValidUUID(arg)) return { error: "NOT_APPLIED", message: "Tab still open" };
    return { closed: arg };
  } else if (command === "tab rename") t.renameTab(index, opts.reset ? "" : arg2);
  return tabs()[index];
}
