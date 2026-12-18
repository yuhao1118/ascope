import type { Request } from "./protocol.js";

export function time() {
  const w = window as any,
    s = w.selection;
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

// Convert time inputs to absolute log time. Playback, live follow and static selection use distinct native modes.
export function timeline({ command, words, opts }: Request, native: any) {
  const w = window as any,
    s = w.selection;
  const [arg] = words;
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
