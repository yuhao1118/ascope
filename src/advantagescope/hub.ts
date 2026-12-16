import type { Options } from "../core/result.js";
export const version = "27.0.0-alpha-6";
// Functions sent to the Hub are self-contained. The upstream runtime has no published TS interface.
export type Request = { command: string; words: string[]; opts: Options; timeout: number; layout?: any };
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
export async function hub({ command, words, opts, timeout }: Request) {
  const w = window as any,
    t = w.tabs,
    s = w.selection;
  const [arg, arg2] = words;
  const names = ["documentation", "graph", "field2d", "field3d", "table"];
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
    let state = "unknown";
    if (title.endsWith(" (Error)")) state = "error";
    else if (title.endsWith(" (Loading)")) state = "loading";
    else if (title.endsWith(" (Searching)"))
      state = w.log.getFieldCount() ? "disconnected" : "searching";
    else if (live !== null) state = "connected";
    else if (title.endsWith(".wpilog") && w.log.getFieldCount()) state = "indexed";
    return {
      title,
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
      liveSec: s.getCurrentLiveTime(),
    };
  }
  function tabs() {
    const selected = t.getSelectedTab();
    return t.tabList.map((tab: any, i: number) => ({
      id: tab.controller.UUID,
      type: names[tab.type] ?? "unsupported",
      title: tab.title,
      selected: i === selected,
    }));
  }
  const before = w.log;
  if (command === "source status") return source();
  if (command === "source open" || command === "source sim") {
    const sim = command === "source sim";
    if (sim && !["nt4", "nt4-akit"].includes(w.preferences.liveMode))
      return { error: "UNSUPPORTED", message: "Choose NT4 or NT4 AdvantageKit first" };
    const data = sim
      ? { name: "start-live", data: "sim" }
      : { name: "open-files", data: { files: [arg], merge: false } };
    w.messagePort.onmessage({ data });
    const ready = await until(() => {
      const current = source();
      if (current.state === "error") return true;
      if (w.log === before) return false;
      return sim
        ? current.state === "connected"
        : current.state === "indexed" && current.title === arg.split(w.platform === "win32" ? "\\" : "/").at(-1);
    });
    if (!ready)
      return {
        error: "TIMEOUT",
        message:
          "Source not ready. Check source status. SIM may continue searching until source open or app stop.",
      };
    if (source().state === "error")
      return { error: "SOURCE_ERROR", message: "Application reported a source error" };
    if (!sim) {
      s.pause();
      s.goIdle();
    }
    return source();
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
        "source sim",
        "tab list",
        "layout save",
        "screenshot",
        ...(w.log.getFieldCount() ? ["data list", "data get", "time seek"] : []),
        ...(current.type >= 1 && current.type <= 4 ? ["view show", "view options"] : []),
      ],
    };
  }
  if (command.startsWith("time ")) {
    if (command === "time status") return time();
    if (!w.log.getFieldCount()) return { error: "NO_SOURCE", message: "Open a log or connect to SIM" };
    const [lo, hi] = w.log.getTimestampRange();
    const values = words.map((v) => Number(v) + (opts.absolute ? 0 : lo));
    if (values.some((v) => v < lo || v > hi))
      return { error: "OUT_OF_RANGE", message: "Time outside source range " + lo + ".." + hi };
    if (command === "time seek") {
      s.pause();
      s.setSelectedTime(values[0]);
      if (s.getSelectedTime() !== values[0])
        return { error: "NOT_APPLIED", message: "Could not set cursor" };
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
    t.addTab(names.indexOf(arg));
    const i = t.getSelectedTab();
    if (opts.title) t.renameTab(i, opts.title);
    return tabs()[i];
  }
  const index = t.tabList.findIndex((tab: any) => tab.controller.UUID === arg);
  if (index < 0) return { error: "STALE_REF", message: "Refresh tab list" };
  if (command === "tab select") t.setSelected(index);
  else if (
    !index ||
    t.activeXRUUID === arg ||
    t.activeSatellites.includes(arg) ||
    t.tabList[index].type > 4
  )
    return { error: "PROTECTED", message: "Cannot modify protected tab" };
  else if (command === "tab close") {
    t.close(index);
    if (t.isValidUUID(arg)) return { error: "NOT_APPLIED", message: "Tab still open" };
    return { closed: arg };
  } else if (command === "tab rename") t.renameTab(index, arg2);
  return tabs()[index];
}
