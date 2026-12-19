import { Tab } from "../../core/catalog.js";
import { schemaFor } from "./schema.js";

export type Draft = ReturnType<typeof createDraft>;

export function fail(error: string, message: string): never {
  throw { error, message };
}

export function stale(): never {
  return fail("STALE_REF", "Refresh view show before retrying");
}

// Binding IDs belong to the original snapshot. Keep edits in next until the transaction commits.
export function createDraft(tab: any, types: string[], n: any) {
  const { type, controller: c, renderer: r } = tab;
  const id: string = c.UUID;
  const w = window as any;
  const log = w.log;
  const capture = () => ({
    state: structuredClone(c.saveState()),
    renderer: structuredClone(r.saveState() ?? r.stateRestoreCache ?? null),
    filter: r.FILTER_INPUT?.value,
  });
  const old = capture(),
    next = structuredClone(old);
  const revision = (value: any) => n.revision([id, tab.title, value]);
  const schema = schemaFor(tab, old);
  const { axes, configs, role, choices } = schema;
  const lists: Record<string, any[]> = Object.create(null);
  for (const axis of axes) {
    if (type === Tab.graph) lists[axis] = next.state[axis + "Sources"];
    else if (type === Tab.console) lists[axis] = next.state === null ? [] : [next.state];
    else if (type === Tab.table || type === Tab.mechanism) lists[axis] = next.state;
    else lists[axis] = next.state.sources;
  }

  function entries(token: string) {
    const out: any[] = [];
    for (const axis of axes) {
      let parent: any;
      lists[axis].forEach((item, index) => {
        const key = typeof item === "string" ? (type === Tab.table ? "column" : "message") : item.type;
        const spec = configs(axis).find((z) => z.key === key);
        const entry = {
          role: role(axis, key),
          id: id + "-" + token + "-" + out.length,
          key: item.logKey ?? item,
          parent: spec?.childOf ? parent : undefined,
          visible: item.visible ?? true,
          options: item.options ?? {},
          style: type === Tab.graph ? key : undefined,
          axis,
          index,
        };
        out.push(entry);
        if (!spec?.childOf) parent = entry.id;
      });
    }
    return out;
  }

  const token = revision(old),
    before = entries(token);
  const lookup = (ref: unknown) => before.find((e) => e.id === ref) ?? stale();

  const info = (value: any) => {
    const values: Record<string, any> = {};
    for (const k of Object.keys(choices)) {
      if (type === Tab.joysticks) values[k] = value.state[Number(k.slice(4))];
      else if (type === Tab.console) values[k] = k === "filter" ? value.filter : value.renderer.highlight;
      else if (type === Tab.field3d)
        values[k] = value.renderer?.[k === "camera" ? "cameraIndex" : k === "fov" ? "orbitFov" : k] ?? null;
      else if (type === Tab.graph && k.endsWith("Filter")) values[k] = choices[k][value.state[k]];
      else
        values[k] =
          value.state[
            type !== Tab.graph ? k : k.replace("Range", "LockedRange").replace("Units", "UnitConversion")
          ];
    }
    const rev = revision(value);
    return {
      tab: id,
      type: types[type],
      title: tab.title,
      game: value.state?.game ?? value.state?.field,
      settings: values,
      revision: rev,
      bindings: entries(rev),
      transient: type === Tab.console ? ["filter"] : type === Tab.video ? ["media", "sync"] : [],
    };
  };

  const itemOf = (b: any) => lists[b.axis][b.index];

  return {
    type,
    c,
    id,
    log,
    n,
    old,
    next,
    capture,
    revision,
    token,
    before,
    lookup,
    info,
    itemOf,
    lists,
    ...schema,
  };
}
