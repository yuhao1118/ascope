import { Tab } from "../core/catalog.js";
import type { Request } from "./protocol.js";
import { bad } from "./layout/primitives.js";
import { validateLayout } from "./layout/validate.js";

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

// Native restore can partially update controls. Validate everything first, then take a fresh snapshot to verify the result.
export function layout({ command, layout: input, opts = {}, types }: Request, n: any = {}) {
  const inspect = command === "layout inspect",
    save = command === "layout save";
  const w = inspect ? null : (window as any),
    t = w?.tabs;
  if (!inspect && (t.activeXRUUID || (t.activeSatellites.length && !(save && opts["all-windows"]))))
    return bad("Close satellite and XR views first");
  const capture = () => {
    const tabs = t.saveState();
    tabs.tabs?.forEach((item: any, i: number) => {
      const renderer = t.tabList[i].renderer;
      // Hidden renderers may still have their native restore queued.
      if (item.type === Tab.field3d && item.renderer === null)
        item.renderer = renderer.stateRestoreCache ?? null;
      if (item.type === Tab.documentation) {
        // Beta 2 saves a language-independent path, but its pending restore stores a localized hash.
        item.renderer =
          typeof renderer.stateQueue === "string"
            ? renderer.cleanHash(renderer.stateQueue)
            : (item.renderer ?? "/");
      }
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
  const summary = validateLayout(file, types, w);
  if ("error" in summary) return summary;
  if (inspect) return summary;
  if (save) return { file, warnings: summary.warnings };
  if (t.tabList.some((v: any) => v.type === Tab.video && v.controller.imgFolder))
    return bad("Refusing to replace loaded media");
  const revision = n.revision(old);
  if (opts["if-revision"] && opts["if-revision"] !== revision)
    return { error: "STALE_REF", message: "Workspace changed" };
  if (opts["dry-run"]) return { ...summary, dryRun: true, revision };
  const state = file.hubs[0].state;
  const apply = (value: any) =>
    w.messagePort.onmessage({ data: { name: "restore-state", data: structuredClone(value) } });

  function matches(expected: any) {
    const actual = capture();
    // With no saved camera the selected field can initialize synchronously
    // during restore. Only the native default may replace an absent camera.
    for (const [i, tab] of actual.tabs.tabs.entries()) {
      const r = tab.renderer;
      if (
        tab.type === Tab.field3d &&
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
      selected: summary.hubs[0].selected,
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
