import { Tab } from "../../core/catalog.js";
import { bad } from "./primitives.js";
import { validateTab } from "./tab-state.js";

// Offline and live checks share the same structural rules. Only a running Hub can check installed assets.
export function validateLayout(file: any, types: string[], w: any) {
  const inspect = !w;
  const warnings: string[] = [];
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
      g.tabs.filter((x: any) => x?.type === Tab.metadata).length > 1
    )
      return bad("Invalid tab list");
    const ids = new Set();
    for (const [i, v] of g.tabs.entries()) {
      if (
        !v ||
        !Number.isInteger(v.type) ||
        !types[v.type] ||
        (v.type === Tab.documentation) !== (i === 0) ||
        typeof v.controllerUUID !== "string" ||
        !v.controllerUUID ||
        ids.has(v.controllerUUID) ||
        typeof v.title !== "string" ||
        !Number.isFinite(v.controlsHeight)
      )
        return bad("Invalid tab " + i);
      ids.add(v.controllerUUID);
      const error = validateTab(v, i, types, warnings, w);
      if (error) return error;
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
  return {
    version: file.version,
    hubs: summaries,
    satellites: file.satellites.length,
    warnings: [...new Set(warnings)],
  };
}
