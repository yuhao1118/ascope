import { Tab } from "../core/catalog.js";
import type { Request } from "./protocol.js";
import { sourceStatus } from "./status.js";

export function capabilities({ opts, types: names, modes }: Request, native: any, canSave: boolean) {
  const w = window as any,
    t = w.tabs;
  const tab = opts.tab
    ? t.tabList.find((x: any) => x.controller.UUID === opts.tab)
    : t.tabList[t.getSelectedTab()];
  if (!tab) return { error: "STALE_REF", message: "Refresh tab list" };
  const type = names[tab.type];
  const active = sourceStatus(modes, native);
  const ready = ["indexed", "connected"].includes(active.state);
  const mutable = !t.activeSatellites.includes(tab.controller.UUID) && t.activeXRUUID !== tab.controller.UUID;
  const actions: Record<string, string> = {
    "tab types": "available",
    "tab add": "available",
    "tab list": "available",
    "tab select": "available",
    "tab move":
      tab.type !== Tab.documentation && type && mutable ? "available" : "unavailable: protected tab",
    "view show": type ? "available" : "unavailable: unknown type",
    "view options": type ? "available" : "unavailable: unknown type",
    "view set":
      mutable &&
      [
        Tab.graph,
        Tab.field2d,
        Tab.field3d,
        Tab.console,
        Tab.statistics,
        Tab.joysticks,
        Tab.swerve,
        Tab.points,
      ].includes(tab.type)
        ? "conditional: see view options"
        : "unavailable: no editable settings",
    "view export":
      tab.type === Tab.console ? "conditional: requires a message binding" : "unavailable: select console",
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
      mutable &&
      [
        Tab.graph,
        Tab.field2d,
        Tab.field3d,
        Tab.table,
        Tab.console,
        Tab.statistics,
        Tab.swerve,
        Tab.mechanism,
        Tab.points,
      ].includes(tab.type)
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
