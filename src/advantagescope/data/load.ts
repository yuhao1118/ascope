import { Tab } from "../../core/catalog.js";
import type { Request } from "../protocol.js";

// Low-bandwidth mode may need a temporary table subscription. Remove only our own unchanged tabs.
export async function loadField({ words: [key], opts, timeout }: Request, implicit: boolean) {
  const w = window as any,
    log = w.log,
    tabs = w.tabs;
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
        tabs.addTab(Tab.table);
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
}
