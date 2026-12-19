import type { Request } from "../protocol.js";

// The user must choose a local file. Opening the picker does not mean the media is ready.
export function video({ command, words, opts, types }: Request, tab: any, n: any) {
  const w = window as any,
    t = w.tabs,
    s = w.selection,
    log = w.log;
  const { controller: c, type } = tab;
  const base = { tab: c.UUID, type: types[type] };
  const invalid = (message: string) => ({ error: "USAGE", message });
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
