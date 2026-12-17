import type { Request } from "./hub.js";
export async function workspace({ command, words, opts, modes, timeout }: Request, n: any) {
  const w = window as any,
    p = w.preferences,
    t = w.tabs,
    side = w.sidebar;
  const arg = words[0],
    invalid = (message: string) => ({ error: "USAGE", message });
  const wait = async (check: () => boolean) => {
    const deadline = performance.now() + timeout;
    while (!check() && performance.now() < deadline) await new Promise((r) => setTimeout(r, 50));
    return check();
  };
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
  if (command.startsWith("prefs ")) {
    const modes3d = ["cinematic", "standard", "low-power"];
    const defs: Record<string, any> = {
      theme: ["system", "light", "dark"],
      robotAddress: "host",
      remotePath: "string",
      liveMode: modes,
      liveSubscribeMode: ["low-bandwidth", "logging"],
      liveDiscard: "seconds",
      rlogPort: "port",
      coordinateSystem: ["automatic", "wall-alliance", "wall-blue", "center-rotated", "center-red"],
      field3dModeAc: modes3d,
      field3dModeBattery: ["", ...modes3d],
      field3dAntialiasing: "boolean",
      systemcoreStaticAddress: ["", "usb", "wifi"],
      timestamps: ["start-zero", "original"],
      publishFilter: "readonly",
    };
    if (command === "prefs list")
      return {
        scope: "instance",
        preferences: Object.fromEntries(Object.keys(defs).map((k) => [k, p[k]])),
        options: defs,
        tbaKeyConfigured: !!p.tbaApiKey,
      };
    if (!Object.hasOwn(defs, arg)) return invalid("Unknown preference. See prefs list");
    const old = p[arg],
      spec = defs[arg];
    if (command === "prefs get") return { name: arg, value: old, options: spec };
    if (opts.port || spec === "readonly")
      return { error: "PROTECTED", message: "Preference is read-only here" };
    let value: any = words[1];
    if (Array.isArray(spec)) {
      if (value === "none" && spec.includes("")) value = "";
      if (!spec.includes(value)) return invalid("Choose a value from prefs list");
    } else if (spec === "boolean") {
      if (!["true", "false"].includes(value)) return invalid("Expected true or false");
      value = value === "true";
    } else if (spec === "port" || spec === "seconds") {
      value = Number(value);
      if (
        !Number.isSafeInteger(value) ||
        (spec === "port" ? value < 1 || value > 65535 : value !== -1 && value < 1)
      )
        return invalid("Invalid range");
    } else if (spec === "host" && !/^[a-z0-9][a-z0-9.-]{0,252}$/i.test(value))
      return invalid("Invalid hostname");
    const result = {
      scope: "all windows of this managed session",
      name: arg,
      old,
      value,
      unchanged: old === value,
    };
    if (opts["dry-run"]) return { ...result, dryRun: true };
    if (old !== value) {
      w.sendMainMessage("update-preferences", { [arg]: value });
      if (!(await wait(() => w.preferences[arg] === value)))
        return { error: "TIMEOUT", message: "Preference not confirmed. Inspect prefs get before retrying" };
    }
    return result;
  }
  if (command === "window popout") {
    if (opts.port) return { error: "PROTECTED", message: "Managed session required" };
    const current = t.tabList[t.getSelectedTab()];
    if (current.controller.UUID !== opts.tab || current.type === 0)
      return invalid("Select an eligible tab before popping it out");
    const reused = t.activeSatellites.includes(opts.tab);
    if (!reused) t.newSatellite();
    if (!(await wait(() => t.activeSatellites.includes(opts.tab))))
      return { error: "TIMEOUT", message: "Satellite not confirmed. Inspect window list --all" };
    return { tab: opts.tab, reused };
  }
  if (command === "window reload") {
    const blocked = !!(
      (n.liveActive && n.liveSource?.status !== 4) ||
      n.isExporting ||
      (n.publisher && !n.publisher.stopped) ||
      t.activeXRUUID ||
      t.activeSatellites.length ||
      t.tabList.some((x: any) => x.type === 7 && x.controller.imgFolder)
    );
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
