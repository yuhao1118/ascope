import { Tab } from "../../core/catalog.js";
import { fail, type Draft } from "./draft.js";

// Match each existing binding at most once so recipes with duplicate entries remain idempotent.
export function createBinder(draft: Draft) {
  const { type, axes, log, lists, raw, configs, role, before } = draft;
  const used = new Set<any>();
  let added: { axis: string; item: any } | undefined;

  function childMatches(childOf: string | string[] | undefined, parentKey: string | undefined) {
    return (
      parentKey !== undefined &&
      (Array.isArray(childOf) ? childOf.includes(parentKey) : childOf === parentKey)
    );
  }

  function bind(key: string, as: string, params: Record<string, unknown>, parent?: any, edit?: any) {
    if (!log.getFieldKeys().includes(key)) fail("NO_KEY", "Unknown field. Check data list.");
    const axis = type === Tab.graph ? as : axes[0];
    if (!axes.includes(axis)) fail("ROLE", "See view options");
    const list = lists[axis],
      actual = [log.getStructuredType(key), raw[log.getType(key)]];
    const available = configs(axis).filter((z) => role(axis, z.key) === as);
    if (!available.length) fail("ROLE", "Unknown role. See view options");
    const spec = available.find(
      (z) =>
        actual.some((k) => z.sourceTypes.includes(k)) &&
        (type !== Tab.graph || !params.style || z.key === params.style),
    );
    if (!spec) fail("TYPE", "Incompatible field or style for " + as);
    const config = (item: any) => configs(axis).find((z) => z.key === item?.type);
    if (
      spec.childOf &&
      (!parent || !childMatches(spec.childOf, config(parent)?.parentKey) || !list.includes(parent))
    )
      fail("ROLE", "Missing or incompatible parent");
    if (!spec.childOf && parent) fail("ROLE", "This role does not take a parent");
    const options: Record<string, string> = {};
    for (const name of Object.keys(params))
      if (!(name === "style" && type === Tab.graph) && !spec.options.some((o: any) => o.key === name))
        fail("USAGE", "Unknown binding option " + name);
    for (const o of spec.options) {
      const choices = o.values;
      const supplied = params[o.key] ?? edit?.options?.[o.key];
      if (type === Tab.field3d && ["model", "variant"].includes(o.key) && !supplied)
        fail("ASSET", "Choose " + o.key + " from view options");
      const value =
        supplied === undefined
          ? choices[o.key === "color" && type === Tab.graph ? before.length % choices.length : 0]
          : String(supplied);
      if (!choices.includes(value))
        fail(
          ["model", "variant"].includes(o.key) ? "ASSET" : "USAGE",
          "Invalid " + o.key + ". See view options",
        );
      options[o.key] = value;
    }
    const candidate = [Tab.table, Tab.console].includes(type)
      ? key
      : {
          type: spec.key,
          logKey: key,
          logType: actual.find((k) => spec.sourceTypes.includes(k)),
          visible: edit?.visible ?? true,
          options,
        };
    let start = parent ? list.indexOf(parent) + 1 : 0,
      end = parent ? start : list.length;
    if (parent) while (config(list[end])?.childOf) end++;
    if (edit) {
      const i = list.indexOf(edit);
      if (i < 0) fail("ROLE", "Cannot change graph axis here");
      if (!spec.childOf) {
        // Beta 2 permits some child types under both robots and cameras. Check the whole group.
        for (let j = i + 1; config(list[j])?.childOf; j++) {
          if (!childMatches(config(list[j])?.childOf, spec.parentKey))
            fail("HAS_CHILDREN", "Remove incompatible children before changing parent role");
        }
      }
      list[i] = candidate;
      return candidate;
    }
    let item = list
      .slice(start, end)
      .find(
        (z) =>
          !used.has(z) &&
          (typeof candidate === "string"
            ? z === key
            : z.type === spec.key &&
              z.logKey === key &&
              Object.entries(params).every(([k, v]) => k === "style" || z.options[k] === String(v))),
      );
    if (!item) {
      item = candidate;
      if (type === Tab.console) list.splice(0, list.length, item);
      else list.splice(end, 0, item);
    }
    used.add(item);
    added = { axis, item };
    return item;
  }

  return { bind, added: () => added };
}
