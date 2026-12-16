import type { Request } from "./hub.js";
type Source = {
  type: string;
  logKey: string;
  logType: string;
  visible: boolean;
  options: Record<string, string>;
};
type Entry = {
  role: string;
  id: string;
  key: string;
  parent?: string;
  visible: boolean;
  options: Record<string, string>;
  axis: string;
  index: number;
};
export function view({ command, words, opts }: Request) {
  const w = window as any,
    t = w.tabs,
    log = w.log;
  const tab = opts.tab
    ? t.tabList.find((item: any) => item.controller.UUID === opts.tab)
    : t.tabList[t.getSelectedTab()];
  if (!tab) return { error: "STALE_REF", message: "Refresh tab list" };
  const type = tab.type,
    c = tab.controller,
    id = c.UUID;
  const roles = [
    [],
    ["left", "right", "discrete"],
    ["robot"],
    ["robot", "component", "vision", "game-piece"],
    ["column"],
  ][type];
  if (!roles?.length) return { error: "UNSUPPORTED", message: "Select a graph, field or table" };
  const fields: string[] = Array.from(c.FIELD_SELECT?.options ?? [], (o: any) => o.value);
  const old = structuredClone(c.saveState()),
    next = structuredClone(old);
  const game = old.game ?? old.field;
  const models: string[] =
    type === 3
      ? w.assets.robots.filter((r: any) => !!r.isFTC === game.startsWith("FTC:")).map((r: any) => r.name)
      : [];
  const variants: string[] =
    w.assets.field3ds.find((f: any) => f.id === game)?.gamePieces.map((p: any) => p.name) ?? [];
  if (command === "view options")
    return { tab: id, roles, fields, models, variants, assetFailures: w.assets.loadFailures };
  const axes =
    type === 1
      ? ["leftSources", "rightSources", "discreteSources"]
      : type === 4
        ? ["columns"]
        : ["sources"];
  function entries(state: any): Entry[] {
    const json = JSON.stringify([
      state.game,
      state.field,
      ...axes.map((k) => (type === 4 ? state : state[k])),
    ]);
    let hash = 2166136261;
    for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
    const out: Entry[] = [];
    let parent: string | undefined;
    for (const axis of axes) {
      const list = type === 4 ? state : state[axis];
      list.forEach((item: Source | string, index: number) => {
        const ref = id + "-" + (hash >>> 0).toString(36) + "-" + out.length;
        if (typeof item === "string") {
          out.push({ role: "column", id: ref, key: item, visible: true, options: {}, axis, index });
          return;
        }
        const role =
          type === 1
            ? axis.replace("Sources", "")
            : item.type === "gamePiece"
              ? "game-piece"
              : item.type;
        const child = ["component", "vision"].includes(role);
        out.push({
          role,
          id: ref,
          key: item.logKey,
          parent: child ? parent : undefined,
          visible: item.visible,
          options: item.options,
          axis,
          index,
        });
        if (!child) parent = role === "robot" ? ref : undefined;
      });
    }
    return out;
  }
  const before = entries(old);
  const describe = (state: any) => ({
    tab: id,
    game: state.game ?? state.field,
    bindings: entries(state),
  });
  if (command === "view show") return describe(old);
  if (t.activeXRUUID === id || t.activeSatellites.includes(id))
    return { error: "PROTECTED", message: "An external view is active" };
  const arg = words[0];
  const stale = { error: "STALE_REF", message: "Refresh view show and use a current binding ID" };
  if (command === "view field") {
    if (!fields.includes(String(opts.game)))
      return { error: "ASSET", message: "Choose a field from view options" };
    if (
      game !== opts.game &&
      before.some(
        (b) =>
          b.role === "game-piece" ||
          (b.role === "robot" &&
            type === 3 &&
            game.startsWith("FTC:") !== String(opts.game).startsWith("FTC:")),
      )
    )
      return { error: "ASSET", message: "Remove field-dependent bindings before switching" };
    next[type === 2 ? "field" : "game"] = opts.game;
  } else if (command === "view bind") {
    const role = String(opts.as);
    if (!roles.includes(role)) return { error: "ROLE", message: "Available roles: " + roles.join(", ") };
    if (!log.getFieldKeys().includes(arg))
      return { error: "NO_KEY", message: "Unknown field. Check data list." };
    const raw = [
      "Raw",
      "Boolean",
      "Number",
      "String",
      "BooleanArray",
      "NumberArray",
      "StringArray",
      "Empty",
    ][log.getType(arg)];
    const structured = log.getStructuredType(arg);
    if (type === 1 && ((role !== "discrete" && raw !== "Number") || raw === "Empty"))
      return { error: "TYPE", message: "Expected a numeric axis or a supported discrete field" };
    if (type === 2 || type === 3) {
      const supports: Record<string, string[]> = {
        robot: ["Pose2d", "Pose3d", "Transform2d", "Transform3d"],
        component: ["Pose3d", "Transform3d"],
        vision: ["Pose2d", "Pose3d", "Translation2d", "Translation3d", "Transform2d", "Transform3d"],
        "game-piece": ["Pose3d", "Translation3d", "Transform3d"],
      };
      if (!supports[role].includes(structured?.replace(/\[\]$/, "")))
        return { error: "TYPE", message: "Incompatible " + (structured ?? raw) + " for " + role };
    }
    const parent = before.find((b) => b.id === opts.parent && b.role === "robot");
    if (["component", "vision"].includes(role) && !parent) return stale;
    if (role === "robot" && type === 3 && !models.includes(String(opts.model)))
      return { error: "ASSET", message: "Choose --model from view options" };
    if (role === "robot" && type === 2 && opts.model)
      return { error: "USAGE", message: "2D robots do not take --model" };
    if (role === "game-piece" && !variants.includes(String(opts.variant)))
      return { error: "ASSET", message: "Unknown game piece variant" };
    const existing = before.find(
      (b) =>
        b.role === role &&
        b.key === arg &&
        b.parent === opts.parent &&
        b.options.model === opts.model &&
        b.options.variant === opts.variant,
    );
    if (existing) return { ...describe(old), binding: existing.id, unchanged: true };
    const colors = ["#2b66a2", "#e5b31b", "#af2437", "#80588e", "#3b875a"];
    if (type === 4) next.push(arg);
    else if (type === 1) {
      const discrete = role === "discrete";
      const options: Record<string, string> = { color: colors[before.length % colors.length] };
      if (!discrete) options.size = "normal";
      next[role + "Sources"].push({
        type: discrete ? "stripes" : "stepped",
        logKey: arg,
        logType: raw,
        visible: true,
        options,
      });
    } else {
      const options: Record<string, string> = {};
      if (role === "robot" && type === 3) options.model = String(opts.model);
      if (role === "robot" && type === 2) options.bumpers = "";
      if (role === "vision") {
        options.color = "#00ff00";
        options.size = "normal";
      }
      if (role === "game-piece") options.variant = String(opts.variant);
      const source = {
        type: role === "game-piece" ? "gamePiece" : role,
        logKey: arg,
        logType: structured,
        visible: true,
        options,
      };
      if (parent) {
        let i = parent.index + 1;
        while (before[i]?.parent === parent.id) i++;
        next.sources.splice(i, 0, source);
      } else next.sources.push(source);
    }
  } else {
    const item = before.find((b) => b.id === arg);
    if (!item) return stale;
    const list = type === 4 ? next : next[item.axis];
    if (command === "view remove") {
      if (before.some((b) => b.parent === arg))
        return { error: "HAS_CHILDREN", message: "Remove child bindings first" };
      list.splice(item.index, 1);
    } else {
      if (type === 4) return { error: "ROLE", message: "Table columns cannot be hidden" };
      list[item.index].visible = command === "view show-item";
    }
  }
  const expected = describe(next);
  try {
    c.restoreState(next);
    const actual = describe(c.saveState());
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error("Readback differs");
    if (command === "view bind") {
      const parentIndex = before.find((b) => b.id === opts.parent)?.index;
      const added = actual.bindings.find(
        (b) =>
          b.key === arg &&
          b.role === opts.as &&
          b.options.model === opts.model &&
          b.options.variant === opts.variant &&
          (!opts.parent || b.parent === actual.bindings[parentIndex!].id),
      );
      return { ...actual, binding: added?.id };
    }
    return actual;
  } catch {
    let restored = false;
    try {
      c.restoreState(old);
      restored = JSON.stringify(describe(c.saveState())) === JSON.stringify(describe(old));
    } catch {}
    return { error: "NOT_APPLIED", message: "View update failed. Previous state restored: " + restored };
  }
}
