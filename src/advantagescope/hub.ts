import type { Request } from "./protocol.js";
import { time } from "./timeline.js";
import { listTabs } from "./tabs.js";
import { sourceStatus } from "./status.js";
import { capabilities } from "./capabilities.js";

// Wait for decoding and two paint cycles. If the target changes, discard the capture to avoid mislabeling it.
async function prepareCapture(timeout: number) {
  const w = window as any,
    t = w.tabs;
  const start = performance.now();
  const until = async (check: () => boolean) => {
    while (!check()) {
      if (performance.now() - start >= timeout) return false;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return true;
  };
  const before = w.log;
  const index = t.getSelectedTab();
  const tab = t.tabList[index].controller.UUID;
  const ready = await until(() => w.getLoadingFields().size === 0);
  if (!ready) return { error: "TIMEOUT", message: "Fields still loading" };
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  if (w.log !== before || tab !== t.tabList[t.getSelectedTab()]?.controller.UUID)
    return { error: "SOURCE_CHANGED", message: "Target changed before capture" };
  return { tab, time: time() };
}

export function hub(request: Request, native: any = {}) {
  const { command, types: names, modes, timeout } = request;
  if (command.startsWith("source ")) return sourceStatus(modes, native);
  if (command === "screenshot") return prepareCapture(timeout);
  const w = window as any,
    t = w.tabs;
  const canSave =
    !t.activeXRUUID &&
    !t.activeSatellites.length &&
    t.tabList.length <= 100 &&
    t.tabList.every((x: any) => names[x.type]);
  if (command === "capabilities") return capabilities(request, native, canSave);
  const active = sourceStatus(modes, native);
  const current = t.tabList[t.getSelectedTab()];
  const controller = current.controller.saveState();
  return {
    version: w.appVersion,
    source: active,
    time: time(),
    tabs: listTabs(names, native),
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
      ...(["connected", "indexed"].includes(active.state) && w.log.getFieldCount()
        ? ["data list", "data get", "time seek"]
        : []),
      ...(names[current.type] ? ["view show", "view options"] : []),
    ],
  };
}
