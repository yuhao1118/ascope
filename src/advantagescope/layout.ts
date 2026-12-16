import type { Request } from "./hub.js";
export function layout({ command, layout: input }: Request) {
  const w = window as any,
    t = w.tabs;
  const capture = () => structuredClone({ sidebar: w.sidebar.saveState(), tabs: t.saveState() });
  const old = capture();
  const bad = (message: string) => ({ error: "INVALID_LAYOUT", message });
  if (t.activeXRUUID || t.activeSatellites.length) return bad("Close satellite and XR views first");
  if (old.tabs.tabs?.some((tab: any) => tab.type > 4))
    return bad("Current layout includes unsupported tabs");
  if (command === "layout save") {
    return {
      version: w.appVersion,
      hubs: [
        {
          x: window.screenX,
          y: window.screenY,
          width: window.outerWidth,
          height: window.outerHeight,
          state: old,
        },
      ],
      satellites: [],
    };
  }
  if (
    input?.version !== w.appVersion ||
    !Array.isArray(input.hubs) ||
    input.hubs.length !== 1 ||
    !Array.isArray(input.satellites) ||
    input.satellites.length
  )
    return bad("Expected a single Hub from " + w.appVersion + " without satellites");
  const state = input.hubs[0]?.state,
    sidebar = state?.sidebar,
    group = state?.tabs;
  if (
    !Number.isFinite(sidebar?.width) ||
    !Array.isArray(sidebar?.expanded) ||
    !sidebar.expanded.every((k: any) => typeof k === "string")
  )
    return bad("Invalid sidebar");
  if (
    !Array.isArray(group?.tabs) ||
    group.tabs.length > 100 ||
    group.tabs[0]?.type !== 0 ||
    !Number.isInteger(group.selected) ||
    !group.tabs[group.selected]
  )
    return bad("Invalid tab list");
  const ids = new Set<string>();
  function validSource(item: any, allowed: string[]) {
    return (
      item &&
      allowed.includes(item.type) &&
      typeof item.logKey === "string" &&
      typeof item.logType === "string" &&
      typeof item.visible === "boolean" &&
      item.options &&
      typeof item.options === "object" &&
      Object.values(item.options).every((v) => typeof v === "string")
    );
  }
  for (const [i, tab] of group.tabs.entries()) {
    if (
      !tab ||
      ![0, 1, 2, 3, 4].includes(tab.type) ||
      (i === 0) !== (tab.type === 0) ||
      !tab.controllerUUID ||
      typeof tab.controllerUUID !== "string" ||
      ids.has(tab.controllerUUID) ||
      typeof tab.title !== "string" ||
      !Number.isFinite(tab.controlsHeight)
    )
      return bad("Invalid tab " + i);
    ids.add(tab.controllerUUID);
    const c = tab.controller;
    if (tab.type === 4 && !(Array.isArray(c) && c.every((k) => typeof k === "string")))
      return bad("Invalid table");
    if (tab.type === 1) {
      for (const key of ["leftSources", "rightSources", "discreteSources"]) {
        const allowed =
          key === "discreteSources" ? ["graph", "stripes"] : ["stepped", "smooth", "points"];
        if (!Array.isArray(c?.[key]) || !c[key].every((x: any) => validSource(x, allowed)))
          return bad("Invalid graph");
      }
      if (!c.leftUnitConversion || !c.rightUnitConversion) return bad("Missing graph units");
    }
    if (tab.type === 2 || tab.type === 3) {
      const is3 = tab.type === 3,
        field = is3 ? c?.game : c?.field;
      const asset = (is3 ? w.assets.field3ds : w.assets.field2ds).find((x: any) => x.id === field);
      if (!Array.isArray(c?.sources) || (!asset && !/^(FRC|FTC):(Axes|Evergreen)$/.test(field)))
        return bad("Unknown field " + field);
      let parent = false;
      for (const item of c.sources) {
        if (!validSource(item, is3 ? ["robot", "vision", "component", "gamePiece"] : ["robot"]))
          return bad("Unsupported field source");
        if (["vision", "component"].includes(item.type) && !parent) return bad("Missing robot parent");
        if (
          item.type === "robot" &&
          is3 &&
          !w.assets.robots.some((x: any) => x.name === item.options.model)
        )
          return bad("Missing robot model");
        if (
          item.type === "gamePiece" &&
          !asset?.gamePieces.some((x: any) => x.name === item.options.variant)
        )
          return bad("Missing variant");
        if (item.type === "robot" || item.type === "gamePiece") parent = item.type === "robot";
      }
    }
  }
  function apply(value: any) {
    w.messagePort.onmessage({ data: { name: "restore-state", data: value } });
  }
  function semantic(value: any) {
    return JSON.stringify([
      value.sidebar.width,
      value.sidebar.expanded,
      value.tabs.selected,
      value.tabs.tabs.map((t: any) => [t.controllerUUID, t.title, t.type, t.controller]),
    ]);
  }
  try {
    apply(structuredClone(state));
    if (semantic(capture()) !== semantic(state)) throw Error();
    return { loaded: true, tabs: ids.size, selected: group.tabs[group.selected].controllerUUID };
  } catch {
    let restored = false;
    try {
      apply(old);
      restored = semantic(capture()) === semantic(old);
    } catch {}
    return bad("Restore failed. Previous state restored: " + restored);
  }
}
