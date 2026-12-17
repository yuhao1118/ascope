import type { Request } from "./hub.js";

// Kept self-contained for both offline inspection and in-renderer transactions.
export function layout({ command, layout: input, opts = {}, types }: Request, n: any = {}) {
  const inspect = command === "layout inspect",
    save = command === "layout save";
  const w = inspect ? null : (window as any),
    t = w?.tabs;
  const bad = (message: string) => ({ error: "INVALID_LAYOUT", message });
  const warnings: string[] = [];
  if (!inspect && (t.activeXRUUID || (t.activeSatellites.length && !(save && opts["all-windows"]))))
    return bad("Close satellite and XR views first");
  const capture = () => {
    const tabs = t.saveState();
    tabs.tabs?.forEach((item: any, i: number) => {
      const renderer = t.tabList[i].renderer;
      // Hidden renderers may still have their native restore queued.
      if (item.type === 3 && item.renderer === null) item.renderer = renderer.stateRestoreCache ?? null;
      if (item.type === 0) item.renderer = renderer.stateQueue ?? item.renderer ?? "";
    });
    return structuredClone({ sidebar: w.sidebar.saveState(), tabs });
  };
  const old = inspect ? null : capture();
  if (old?.tabs.tabs?.some((v: any) => !types[v.type]))
    return bad("Current layout includes unsupported tabs");
  const file = save
    ? {
        version: w.appVersion,
        hubs: [{ x: w.screenX, y: w.screenY, width: w.outerWidth, height: w.outerHeight, state: old }],
        satellites: [],
      }
    : input;
  if (
    !file?.version ||
    (!inspect && file.version !== w.appVersion) ||
    !Array.isArray(file.hubs) ||
    !file.hubs.length ||
    !Array.isArray(file.satellites)
  )
    return bad("Invalid layout or application version");
  if (!inspect && (file.hubs.length !== 1 || file.satellites.length))
    return bad("Expected one Hub without satellites");
  const summaries = [];
  const positive = (v: any) => Number.isFinite(v) && v > 0;
  const vector = (v: any, len: number) => Array.isArray(v) && v.length === len && v.every(Number.isFinite);
  const list = (items: any, allowed: string[]) => {
    let parent = "";
    return (
      Array.isArray(items) &&
      items.every((item: any) => {
        if (
          !item ||
          !allowed.includes(item.type) ||
          typeof item.logKey !== "string" ||
          typeof item.logType !== "string" ||
          typeof item.visible !== "boolean" ||
          !item.options ||
          typeof item.options !== "object" ||
          Array.isArray(item.options) ||
          !Object.values(item.options).every((x) => typeof x === "string")
        )
          return false;
        const child: Record<string, string[]> = {
          component: ["robot", "ghost", "plusSplit", "crossSplit", "circleSplit"],
          vision: ["robot", "ghost"],
          mechanism: ["robot", "ghost"],
          swerveModuleVelocities: ["robot", "ghost"],
          rotationOverride: ["robot", "ghost"],
          rotationOverrideLegacy: ["robot", "ghost"],
          aprilTagIDs: ["aprilTag"],
          relativeError: ["reference"],
          absoluteError: ["reference"],
        };
        if (Object.hasOwn(child, item.type) && !(item.type === "mechanism" && allowed.length === 1)) {
          if (!child[item.type].includes(parent)) return false;
        } else parent = item.type;
        return true;
      })
    );
  };
  for (const hub of file.hubs) {
    const side = hub?.state?.sidebar,
      g = hub?.state?.tabs;
    if (
      !Number.isFinite(side?.width) ||
      !Array.isArray(side.expanded) ||
      !side.expanded.every((x: any) => typeof x === "string")
    )
      return bad("Invalid sidebar");
    if (
      !Array.isArray(g?.tabs) ||
      g.tabs.length > 100 ||
      !Number.isInteger(g.selected) ||
      !g.tabs[g.selected] ||
      g.tabs.filter((x: any) => x?.type === 12).length > 1
    )
      return bad("Invalid tab list");
    const ids = new Set();
    for (const [i, v] of g.tabs.entries()) {
      if (
        !v ||
        !Number.isInteger(v.type) ||
        !types[v.type] ||
        (v.type === 0) !== (i === 0) ||
        typeof v.controllerUUID !== "string" ||
        !v.controllerUUID ||
        ids.has(v.controllerUUID) ||
        typeof v.title !== "string" ||
        !Number.isFinite(v.controlsHeight)
      )
        return bad("Invalid tab " + i);
      ids.add(v.controllerUUID);
      const c = v.controller,
        r = v.renderer;
      const invalid = () => bad("Invalid " + types[v.type] + " state at tab " + i);
      if (![0, 3, 5].includes(v.type) && r !== null) return invalid();
      switch (v.type) {
        case 0:
          if (c !== null || typeof r !== "string") return invalid();
          break;
        case 1:
          for (const axis of ["left", "right"]) {
            const range = c?.[axis + "LockedRange"];
            if (
              !list(c?.[axis + "Sources"], ["stepped", "smooth", "points"]) ||
              !(range === null || vector(range, 2)) ||
              !c[axis + "UnitConversion"] ||
              ![0, 1, 2].includes(c[axis + "Filter"])
            )
              return invalid();
          }
          if (
            !list(c.discreteSources, ["graph", "stripes", "alerts"]) ||
            typeof c.showRobotMode !== "boolean"
          )
            return invalid();
          break;
        case 2:
        case 3: {
          const three = v.type === 3,
            field = three ? c?.game : c?.field;
          const asset = (three ? w?.assets.field3ds : w?.assets.field2ds)?.find((x: any) => x.id === field);
          if (
            typeof field !== "string" ||
            (!inspect && !asset && !/^(FRC|FTC):(Axes|Evergreen)$/.test(field))
          )
            return bad("Unknown field " + field);
          if (
            !list(c.sources, [
              "robot",
              "ghost",
              "vision",
              "swerveModuleVelocities",
              "rotationOverride",
              "rotationOverrideLegacy",
              "trajectory",
              "heatmap",
              ...(three
                ? [
                    "component",
                    "mechanism",
                    "gamePiece",
                    "aprilTag",
                    "aprilTagIDs",
                    "axes",
                    "cone",
                    "cameraOverride",
                  ]
                : ["arrow"]),
            ])
          )
            return invalid();
          if (
            !three &&
            (![0, 1, 2, 3].includes(c.orientation) || !["large", "medium", "small"].includes(c.size))
          )
            return invalid();
          if (
            three &&
            r !== null &&
            (!Number.isInteger(r.cameraIndex) ||
              !positive(r.orbitFov) ||
              !vector(r.cameraPosition, 3) ||
              !vector(r.cameraTarget, 3))
          )
            return invalid();
          if (!inspect && three)
            for (const item of c.sources) {
              if (
                ["robot", "ghost"].includes(item.type) &&
                !w.assets.robots.some((x: any) => x.name === item.options.model)
              )
                return bad("Missing robot model");
              if (
                item.type === "gamePiece" &&
                !asset?.gamePieces.some((x: any) => x.name === item.options.variant)
              )
                return bad("Missing variant");
            }
          break;
        }
        case 4:
          if (!Array.isArray(c) || !c.every((key: any) => typeof key === "string")) return invalid();
          break;
        case 5:
          if (!(c === null || typeof c === "string") || typeof r?.highlight !== "boolean") return invalid();
          warnings.push("Console filters are transient");
          break;
        case 6:
          if (
            !list(c?.sources, ["independent", "reference", "relativeError", "absoluteError"]) ||
            !positive(c.stepSize) ||
            !Number.isFinite(c.rangeMin) ||
            !Number.isFinite(c.rangeMax) ||
            c.rangeMin >= c.rangeMax ||
            !["visible", "full", "enabled", "auto", "teleop", "live-30", "live-10"].includes(c.timeRange)
          )
            return invalid();
          break;
        case 7:
          warnings.push("Video media and sync are not saved");
          if (c !== null) return invalid();
          break;
        case 8:
          if (
            !Array.isArray(c) ||
            c.length !== 6 ||
            !c.every(
              (x: any) =>
                typeof x === "string" &&
                (inspect ||
                  ["None", "Generic Joystick"].includes(x) ||
                  w.assets.joysticks.some((j: any) => j.name === x)),
            )
          )
            return invalid();
          break;
        case 9:
          if (
            !list(c?.sources, ["moduleVelocities", "robotVelocities", "rotation", "rotationLegacy"]) ||
            ![c.maxSpeed, c.sizeX, c.sizeY].every(positive) ||
            ![0, 1, 2, 3].includes(c.orientation)
          )
            return invalid();
          break;
        case 10:
          if (!list(c, ["mechanism"])) return invalid();
          break;
        case 11:
          if (
            !list(c?.sources, [
              "plus",
              "cross",
              "circle",
              "plusSplit",
              "crossSplit",
              "circleSplit",
              "component",
            ]) ||
            !positive(c.width) ||
            !positive(c.height) ||
            !["xr,yd", "xr,yu", "xu,yl"].includes(c.orientation) ||
            !["ul", "ur", "ll", "lr", "c"].includes(c.origin)
          )
            return invalid();
          break;
        case 12:
          if (c !== null) return invalid();
      }
    }
    summaries.push({
      selected: g.tabs[g.selected].controllerUUID,
      tabs: g.tabs.map((v: any) => ({ id: v.controllerUUID, type: types[v.type], title: v.title })),
    });
  }
  for (const satellite of file.satellites) {
    if (
      !satellite?.uuid ||
      !file.hubs.some((h: any) =>
        h.state.tabs.tabs.some(
          (v: any) => v.controllerUUID === satellite.uuid && v.type === satellite.state?.type,
        ),
      )
    )
      return bad("Invalid satellite association");
  }
  const summary = {
    version: file.version,
    hubs: summaries,
    satellites: file.satellites.length,
    warnings: [...new Set(warnings)],
  };
  if (inspect) return summary;
  if (save) return { file, warnings: summary.warnings };
  if (t.tabList.some((v: any) => v.type === 7 && v.controller.imgFolder))
    return bad("Refusing to replace loaded media");
  const revision = n.revision(old);
  if (opts["if-revision"] && opts["if-revision"] !== revision)
    return { error: "STALE_REF", message: "Workspace changed" };
  if (opts["dry-run"]) return { ...summary, dryRun: true, revision };
  const state = file.hubs[0].state;
  const apply = (value: any) =>
    w.messagePort.onmessage({ data: { name: "restore-state", data: structuredClone(value) } });
  function equal(a: any, b: any): boolean {
    if (a === b) return true;
    if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-8;
    return (
      !!a &&
      !!b &&
      typeof a === "object" &&
      typeof b === "object" &&
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
    );
  }
  function matches(expected: any) {
    const actual = capture();
    // With no saved camera the selected field can initialize synchronously
    // during restore. Only the native default may replace an absent camera.
    for (const [i, tab] of actual.tabs.tabs.entries()) {
      const r = tab.renderer;
      if (
        tab.type === 3 &&
        expected.tabs.tabs[i]?.renderer === null &&
        r?.cameraIndex === -1 &&
        r.orbitFov === 50
      )
        tab.renderer = null;
    }
    return equal(actual, expected);
  }
  try {
    apply(state);
    if (!matches(state)) throw Error();
    const queued = t.tabList
      .filter((v: any) => v.renderer.stateRestoreCache != null)
      .map((v: any) => v.controller.UUID);
    return {
      loaded: true,
      revision: n.revision(capture()),
      tabs: state.tabs.tabs.length,
      selected: summaries[0].selected,
      queuedCameras: queued,
      warnings: summary.warnings,
    };
  } catch {
    let restored = false;
    try {
      apply(old);
      restored = matches(old);
    } catch {}
    return bad("Restore failed. Previous state restored: " + restored);
  }
}
