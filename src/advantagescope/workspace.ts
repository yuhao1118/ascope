import { Tab } from "../core/catalog.js";
import type { Request } from "./protocol.js";
import { preferences } from "./preferences.js";

function resources({ command, words, opts }: Request) {
  const w = window as any,
    p = w.preferences;
  const arg = words[0],
    invalid = (message: string) => ({ error: "USAGE", message });
  if (command === "app info") {
    const links: Record<string, string> = {
      docs: "https://docs.advantagescope.org/",
      license: "https://github.com/Mechanical-Advantage/AdvantageScope/blob/main/LICENSE",
      feedback: "https://github.com/Mechanical-Advantage/AdvantageScope/issues",
    };
    if (opts.topic && !Object.hasOwn(links, String(opts.topic)))
      return invalid("Choose docs, license or feedback");
    return {
      version: w.appVersion,
      platform: w.platform,
      links: opts.topic ? links[String(opts.topic)] : links,
    };
  }
  if (command.startsWith("assets ")) {
    const assets = w.assets,
      kinds = ["field2ds", "field3ds", "robots", "joysticks"];
    if (opts.kind && !kinds.includes(String(opts.kind))) return invalid("Choose " + kinds.join(", "));
    if (command === "assets status")
      return {
        counts: Object.fromEntries(kinds.map((k) => [k, assets[k].length])),
        failures: assets.loadFailures,
        customDirectory: p.userAssetsFolder ?? null,
        download: "manual: check application menu",
      };
    const rows = kinds
      .filter((k) => !opts.kind || opts.kind === k)
      .flatMap((kind) =>
        assets[kind].map((x: any) => ({
          kind,
          id: x.id ?? x.name,
          name: x.name,
          gamePieces: x.gamePieces?.map((y: any) => y.name),
          components: x.components?.length,
          cameras: x.cameras?.map((y: any) => y.name),
          isFTC: x.isFTC,
        })),
      );
    if (command === "assets list") return { items: rows };
    const matches = rows.filter((x) => x.id === arg);
    if (matches.length !== 1)
      return { error: "ASSET", message: "Choose an exact id and --kind from assets list" };
    return matches[0];
  }
}

export async function workspace(request: Request, n: any) {
  const { command, words, opts, timeout } = request;
  const w = window as any,
    t = w.tabs,
    side = w.sidebar;
  const arg = words[0],
    invalid = (message: string) => ({ error: "USAGE", message });
  const wait = async (check: () => boolean) => {
    const deadline = performance.now() + timeout;
    while (!check() && performance.now() < deadline) await new Promise((r) => setTimeout(r, 50));
    return check();
  };
  if (command === "app info" || command.startsWith("assets ")) return resources(request);
  if (command.startsWith("prefs ")) return preferences(request, wait);
  if (command === "window popout") {
    if (opts.port) return { error: "PROTECTED", message: "Managed session required" };
    const current = t.tabList[t.getSelectedTab()];
    if (current.controller.UUID !== opts.tab || current.type === Tab.documentation)
      return invalid("Select an eligible tab before popping it out");
    const reused = t.activeSatellites.includes(opts.tab);
    if (!reused) t.newSatellite();
    if (!(await wait(() => t.activeSatellites.includes(opts.tab))))
      return { error: "TIMEOUT", message: "Satellite not confirmed. Inspect window list --all" };
    return { tab: opts.tab, reused };
  }

  if (command === "window reload") {
    const blocked = closeBlocked(null, n) || !!(n.publisher && !n.publisher.stopped);
    if (opts["dry-run"])
      return { blocked, dryRun: true, warning: "Reload drops historical data and transient controls" };
    if (blocked || opts.port)
      return {
        error: "PROTECTED",
        message: "Close active connections, media and external views in a managed Hub first",
      };
    return { reload: true };
  }
  if (command.startsWith("window ")) {
    if (!["hide", "show"].includes(arg)) return invalid("Choose show or hide");
    const show = arg === "show";
    if (command === "window controls") {
      const current = t.tabList[t.getSelectedTab()];
      if (opts.height) {
        if (!show || Number(opts.height) <= 0) return invalid("Expected show with positive height");
        current.controlsHeight = Number(opts.height);
        t.updateControlsHeight();
      } else if (current.controlsHeight > 0 !== show) t.toggleControlsVisible();
      return {
        tab: current.controller.UUID,
        height: current.controlsHeight,
        visible: current.controlsHeight > 0,
      };
    }
    if (command !== "window sidebar") return invalid("Unknown window action");
    if (side.sidebarWidth > 0 !== show) side.toggleVisible();
  }

  if (command === "sidebar set") {
    if (+String(opts.width) < 1 || Number(opts.width) > w.innerWidth)
      return invalid("Expected a width inside the window");
    side.restoreState({ ...side.saveState(), width: Number(opts.width) });
  }
  if (["sidebar reveal", "sidebar expand", "sidebar collapse"].includes(command)) {
    if (command === "sidebar reveal") {
      if (!w.log.getFieldKeys().includes(arg)) return { error: "NO_KEY", message: "Unknown key" };
      if (side.sidebarWidth <= 0) side.toggleVisible();
      side.searchKey = arg;
      try {
        side.searchExpandCallbacks.forEach((fn: () => void) => fn());
      } finally {
        side.searchKey = null;
      }
    } else {
      const expanded = new Set(side.saveState().expanded);
      let tree = w.log.getFieldTree(),
        path = "";
      for (const part of arg.split("/").filter(Boolean)) {
        if (!Object.hasOwn(tree, part))
          return { error: "NO_KEY", message: "Unknown tree node. Use data tree" };
        tree = tree[part].children;
        path += "/" + part;
        if (command === "sidebar expand") expanded.add(path);
      }
      if (!path || !Object.keys(tree).length) return invalid("Select a non-leaf tree node");
      if (command === "sidebar collapse") expanded.delete(path);
      side.restoreState({ ...side.saveState(), expanded: [...expanded] });
    }
  }
  return { ...side.saveState(), visible: side.sidebarWidth > 0 };
}

// Close and reload share these guards. Reload also checks for an active publisher.
export function closeBlocked(_: null, n: any) {
  const t = (window as any).tabs;
  return !!(
    (n.liveActive && n.liveSource?.status !== 4) ||
    n.isExporting ||
    t.activeXRUUID ||
    t.activeSatellites.length ||
    t.tabList.some((x: any) => x.type === Tab.video && x.controller.imgFolder)
  );
}
