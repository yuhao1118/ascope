import type { Request } from "./hub.js";

// Run the complete edit against a local copy. Native SourceList configs carry
// the actual role, parent and enum restrictions of this build and its assets.
export function view({ command, words, opts, settings, types, recipe }: Request, n: any) {
  const w = window as any,
    t = w.tabs,
    log = w.log;
  const tab = opts.tab
    ? t.tabList.find((v: any) => v.controller.UUID === opts.tab)
    : t.tabList[t.getSelectedTab()];
  const fail = (error: string, message: string): never => {
    throw { error, message };
  };
  const stale = (): never => fail("STALE_REF", "Refresh view show before retrying");
  if (!tab) return { error: "STALE_REF", message: "Refresh tab list" };
  const { type, controller: c, renderer: r } = tab,
    id = c.UUID;
  if (!types[type]) return { error: "UNSUPPORTED", message: "Unknown tab" };
  const raw = ["Raw", "Boolean", "Number", "String", "BooleanArray", "NumberArray", "StringArray", "Empty"];
  const selection = (element: any) => Array.from(element.options, (o: any) => o.value);
  const fields: string[] = c.FIELD_SELECT ? selection(c.FIELD_SELECT) : [];
  const capture = () => ({
    state: structuredClone(c.saveState()),
    renderer: structuredClone(r.saveState() ?? r.stateRestoreCache ?? null),
    filter: r.FILTER_INPUT?.value,
  });
  const old = capture(),
    next = structuredClone(old);
  const game = old.state?.game ?? old.state?.field;
  const models =
    type === 3
      ? w.assets.robots.filter((x: any) => !!x.isFTC === game.startsWith("FTC:")).map((x: any) => x.name)
      : [];
  const variants =
    w.assets.field3ds.find((f: any) => f.id === game)?.gamePieces.map((x: any) => x.name) ?? [];
  const revision = (value: any) => n.revision([id, tab.title, value]);
  const axes =
    type === 1
      ? ["left", "right", "discrete"]
      : type === 4
        ? ["columns"]
        : type === 5
          ? ["messages"]
          : c.sourceList
            ? ["sources"]
            : [];
  const aliases: Record<string, string> = {
    swerveModuleVelocities: "module-velocities",
    rotationOverride: "rotation",
    rotationOverrideLegacy: "rotation",
    rotationLegacy: "rotation",
    aprilTagIDs: "tag-ids",
  };
  const role = (axis: string, key: string) =>
    type === 1 ? axis : (aliases[key] ?? key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()));
  const configs = (axis: string): any[] => {
    if (type === 4) return [{ key: "column", sourceTypes: raw, options: [] }];
    if (type === 5)
      return [
        {
          key: "message",
          sourceTypes: [
            "String",
            "Console",
            "ConsoleLineTimestamp",
            "ErrorInfoTimestamp",
            "ProgramCrashInfoTimestamp",
          ],
          options: [],
        },
      ];
    return (type === 1 ? c[axis + "SourceList"] : c.sourceList).config.types;
  };
  const schema = axes.flatMap((axis) =>
    configs(axis).map((z) => ({
      axis,
      role: role(axis, z.key),
      style: type === 1 ? z.key : undefined,
      sourceTypes: z.sourceTypes,
      parentKey: z.parentKey,
      childOf: z.childOf,
      options: z.options.map((o: any) => ({ name: o.key, values: o.values.map((v: any) => v.key) })),
    })),
  );
  const choices: Record<string, any> = Object.create(null);
  if (type === 1) {
    for (const side of ["left", "right"]) {
      choices[side + "Range"] = "auto or [min,max]";
      choices[side + "Filter"] = ["none", "differentiate", "integrate"];
      choices[side + "Units"] = "auto, unit name, or JSON {type,from,to,factor}";
    }
    choices.showRobotMode = "boolean";
  }
  if (type === 2 || type === 9) choices.orientation = [0, 1, 2, 3];
  if (type === 2) choices.size = ["small", "medium", "large"];
  const primary =
    type === 3 ? old.state.sources.find((x: any) => x.visible && x.type === "robot")?.options.model : null;
  const cameras =
    w.assets.robots.find((v: any) => v.name === primary)?.cameras?.map((v: any) => v.name) ?? [];
  if (type === 3)
    Object.assign(choices, {
      camera: "integer",
      fov: "degrees",
      cameraPosition: "[x,y,z]",
      cameraTarget: "[x,y,z]",
    });
  if (type === 5) Object.assign(choices, { filter: "text", highlight: "boolean" });
  if (type === 6)
    Object.assign(choices, {
      timeRange: selection(c.TIME_RANGE),
      rangeMin: "number",
      rangeMax: "number",
      stepSize: "positive",
    });
  if (type === 8) c.SELECTS.forEach((s: any, i: number) => (choices["slot" + i] = selection(s)));
  if (type === 9) Object.assign(choices, { sizeX: "positive", sizeY: "positive", maxSpeed: "positive" });
  if (type === 11)
    Object.assign(choices, {
      width: "positive",
      height: "positive",
      orientation: selection(c.ORIENTATION),
      origin: selection(c.ORIGIN),
    });
  const lists: Record<string, any[]> = Object.create(null);
  for (const axis of axes)
    lists[axis] =
      type === 1
        ? next.state[axis + "Sources"]
        : type === 5
          ? next.state === null
            ? []
            : [next.state]
          : [4, 10].includes(type)
            ? next.state
            : next.state.sources;
  function entries(token: string) {
    const out: any[] = [];
    for (const axis of axes) {
      let parent: any;
      lists[axis].forEach((item, index) => {
        const key = typeof item === "string" ? (type === 4 ? "column" : "message") : item.type;
        const spec = configs(axis).find((z) => z.key === key);
        const entry = {
          role: role(axis, key),
          id: id + "-" + token + "-" + out.length,
          key: item.logKey ?? item,
          parent: spec?.childOf ? parent : undefined,
          visible: item.visible ?? true,
          options: item.options ?? {},
          style: type === 1 ? key : undefined,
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
      if (type === 8) values[k] = value.state[Number(k.slice(4))];
      else if (type === 5) values[k] = k === "filter" ? value.filter : value.renderer.highlight;
      else if (type === 3)
        values[k] = value.renderer?.[k === "camera" ? "cameraIndex" : k === "fov" ? "orbitFov" : k] ?? null;
      else if (type === 1 && k.endsWith("Filter")) values[k] = choices[k][value.state[k]];
      else
        values[k] =
          value.state[type !== 1 ? k : k.replace("Range", "LockedRange").replace("Units", "UnitConversion")];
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
      transient: type === 5 ? ["filter"] : type === 7 ? ["media", "sync"] : [],
    };
  };
  function setValues(values: Record<string, any>) {
    for (const [k, input] of Object.entries(values)) {
      if (!Object.hasOwn(choices, k)) fail("USAGE", "Unsupported setting " + k);
      const choice = choices[k];
      let v = input;
      if (choice === "boolean") {
        if (!["true", "false"].includes(String(v))) fail("USAGE", "Expected a boolean");
        v = String(v) === "true";
      }
      if (
        ["positive", "integer", "number", "degrees"].includes(choice) ||
        (type !== 11 && k === "orientation")
      ) {
        if (
          !["number", "string"].includes(typeof v) ||
          String(v).trim() === "" ||
          !Number.isFinite(+v) ||
          (choice === "positive" && +v <= 0) ||
          (choice === "integer" && !Number.isInteger(+v)) ||
          (choice === "degrees" && (+v < 1 || +v > 179))
        )
          fail("USAGE", "Invalid " + k);
        v = +v;
      }
      if (
        type === 6 &&
        k === "timeRange" &&
        String(v).startsWith("live") &&
        w.selection.getCurrentLiveTime() === null
      )
        fail("NOT_LIVE", "Live range requires a live source");
      if (type === 11 && ["width", "height"].includes(k) && !Number.isInteger(v))
        fail("USAGE", "Dimensions must be integers");
      if (Array.isArray(choice) && !choice.includes(v)) fail("USAGE", "Invalid " + k + ". See view options");
      if (type === 8) next.state[Number(k.slice(4))] = v;
      else if (type === 5) {
        if (k === "filter") next.filter = String(v);
        else next.renderer.highlight = v;
      } else if (type === 3) {
        if (!next.renderer) fail("DATA_NOT_READY", "Select the 3D field until its camera initializes");
        if (k === "cameraPosition" || k === "cameraTarget") v = vector(v, 3);
        if (k === "camera" && (v < -9 || v >= cameras.length)) fail("USAGE", "Invalid camera index");
        next.renderer[k === "camera" ? "cameraIndex" : k === "fov" ? "orbitFov" : k] = v;
      } else if (type === 1 && k.endsWith("Range")) {
        const pair = v === "auto" ? null : vector(v, 2);
        if (pair && pair[0] >= pair[1]) fail("USAGE", "Range must increase");
        next.state[k.replace("Range", "LockedRange")] = pair;
      } else if (type === 1 && k.endsWith("Units")) {
        if (typeof v === "string" && v.startsWith("{")) v = JSON.parse(v);
        const units = n.Units?.GROUP_BY_UNIT ?? {};
        const setting = { autoTarget: null as null | string, preset: null as any };
        if (typeof v === "object" && v !== null) {
          if (
            !Number.isFinite(v.factor) ||
            (v.type !== null && (!Object.hasOwn(units, v.from) || units[v.from] !== units[v.to]))
          )
            fail("USAGE", "Invalid unit conversion");
          setting.preset = { type: v.type, from: v.from, to: v.to, factor: v.factor };
        } else if (v !== "auto") {
          if (!Object.hasOwn(units, v)) fail("USAGE", "Invalid target unit");
          setting.autoTarget = v;
        }
        next.state[k.replace("Units", "UnitConversion")] = setting;
      } else next.state[k] = type === 1 && k.endsWith("Filter") ? choice.indexOf(v) : v;
    }
    if (
      type === 6 &&
      (next.state.rangeMax <= next.state.rangeMin ||
        (next.state.rangeMax - next.state.rangeMin) / next.state.stepSize > c.MAX_BINS)
    )
      fail("USAGE", "Invalid histogram bounds or too many bins");
  }
  function vector(value: any, length: number) {
    const a = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(a) || a.length !== length || !a.every(Number.isFinite))
      fail("USAGE", "Expected numeric vector");
    return a;
  }
  const refs = new Map<string, any>(),
    used = new Set<any>();
  let added: { axis: string; item: any } | undefined;
  function bind(key: string, as: string, params: Record<string, unknown>, parent?: any, edit?: any) {
    if (!log.getFieldKeys().includes(key)) fail("NO_KEY", "Unknown field. Check data list.");
    const axis = type === 1 ? as : axes[0];
    if (!axes.includes(axis)) fail("ROLE", "See view options");
    const list = lists[axis],
      actual = [log.getStructuredType(key), raw[log.getType(key)]];
    const available = configs(axis).filter((z) => role(axis, z.key) === as);
    if (!available.length) fail("ROLE", "Unknown role. See view options");
    const spec = available.find(
      (z) =>
        actual.some((k) => z.sourceTypes.includes(k)) &&
        (type !== 1 || !params.style || z.key === params.style),
    );
    if (!spec) fail("TYPE", "Incompatible field or style for " + as);
    const config = (item: any) => configs(axis).find((z) => z.key === item?.type);
    if (spec.childOf && (!parent || config(parent)?.parentKey !== spec.childOf || !list.includes(parent)))
      fail("ROLE", "Missing or incompatible parent");
    if (!spec.childOf && parent) fail("ROLE", "This role does not take a parent");
    const options: Record<string, string> = {};
    for (const name of Object.keys(params))
      if (!(name === "style" && type === 1) && !spec.options.some((o: any) => o.key === name))
        fail("USAGE", "Unknown binding option " + name);
    for (const o of spec.options) {
      const choices = o.values.map((x: any) => x.key);
      const supplied = params[o.key] ?? edit?.options?.[o.key];
      if (type === 3 && ["model", "variant"].includes(o.key) && !supplied)
        fail("ASSET", "Choose " + o.key + " from view options");
      const value =
        supplied === undefined
          ? choices[o.key === "color" && type === 1 ? before.length % choices.length : 0]
          : String(supplied);
      if (!choices.includes(value))
        fail(
          ["model", "variant"].includes(o.key) ? "ASSET" : "USAGE",
          "Invalid " + o.key + ". See view options",
        );
      options[o.key] = value;
    }
    const candidate = [4, 5].includes(type)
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
      if (!spec.childOf && config(list[i + 1])?.childOf && config(list[i + 1]).childOf !== spec.parentKey)
        fail("HAS_CHILDREN", "Remove children before changing parent role");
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
      if (type === 5) list.splice(0, list.length, item);
      else list.splice(end, 0, item);
    }
    used.add(item);
    added = { axis, item };
    return item;
  }
  const itemOf = (b: any) => lists[b.axis][b.index];
  function edit() {
    const arg = words[0];
    if (command === "view set") setValues(settings);
    else if (command === "view field") {
      if (!fields.includes(String(opts.game))) fail("ASSET", "Choose a field from view options");
      if (
        game !== opts.game &&
        before.some(
          (b) =>
            b.role === "game-piece" ||
            (["robot", "ghost"].includes(b.role) &&
              type === 3 &&
              game.startsWith("FTC:") !== String(opts.game).startsWith("FTC:")),
        )
      )
        fail("ASSET", "Remove field-dependent bindings first");
      next.state[type === 2 ? "field" : "game"] = opts.game;
    } else if (command === "view apply") {
      if (
        recipe?.settings !== undefined &&
        (!recipe.settings || typeof recipe.settings !== "object" || Array.isArray(recipe.settings))
      )
        fail("USAGE", "Expected settings object");
      if (type === 5 && recipe?.bindings?.length > 1) fail("ROLE", "Console accepts one message field");
      if (!axes.length && !Object.keys(choices).length) fail("ROLE", "No settings or bindings");
      if (
        recipe?.version !== 1 ||
        recipe.type !== types[type] ||
        !Array.isArray(recipe.bindings ?? []) ||
        Object.keys(recipe).some((k) => !["version", "type", "bindings", "settings"].includes(k))
      )
        fail("USAGE", "Invalid recipe or tab type");
      setValues(recipe.settings ?? {});
      for (const item of recipe.bindings ?? []) {
        if (
          !item ||
          !item.key ||
          !item.as ||
          Object.keys(item).some((k) => !["key", "as", "ref", "parent", "options"].includes(k)) ||
          (item.ref && refs.has(item.ref)) ||
          (item.parent && !refs.has(item.parent))
        )
          fail("USAGE", "Invalid recipe binding or reference");
        const b = bind(item.key, item.as, item.options ?? {}, refs.get(item.parent));
        if (item.ref) refs.set(item.ref, b);
      }
    } else if (command === "view bind") {
      const options = { ...settings };
      for (const key of ["model", "variant"])
        if (opts[key]) {
          if (Object.hasOwn(options, key)) fail("USAGE", "Duplicate " + key);
          options[key] = String(opts[key]);
        }
      bind(arg, String(opts.as), options, opts.parent ? itemOf(lookup(opts.parent)) : undefined);
    } else if (command === "view clear") {
      const all = opts.all ? axes : [String(opts.axis)];
      if (!all.length) fail("ROLE", "No sources to clear");
      for (const axis of all) {
        if (!axes.includes(axis)) fail("ROLE", "Unknown axis");
        lists[axis].length = 0;
      }
    } else {
      const b = lookup(arg),
        list = lists[b.axis];
      if (command === "view edit") {
        const original = itemOf(b);
        if (type === 1 && !settings.style) settings.style = b.style;
        bind(
          b.key,
          String(opts.as ?? b.role),
          settings,
          b.parent ? itemOf(lookup(b.parent)) : undefined,
          original,
        );
      } else if (command === "view move") {
        const dest = lookup(opts.before || opts.after);
        if (dest.axis !== b.axis || dest.parent !== b.parent) fail("ROLE", "Move within the same group");
        const count = (e: any) => 1 + before.filter((x) => x.parent === e.id).length;
        if (b !== dest) {
          const pos = dest.index + (opts.after ? count(dest) : 0) - (b.index < dest.index ? count(b) : 0);
          const group = list.splice(b.index, count(b));
          list.splice(pos, 0, ...group);
        }
      } else {
        for (const entry of [...new Set(words)].map(lookup).sort((a, b) => b.index - a.index)) {
          const items = lists[entry.axis];
          if (command === "view remove") {
            if (before.some((x) => x.parent === entry.id && !words.includes(x.id)))
              fail("HAS_CHILDREN", "Remove children first");
            items.splice(entry.index, 1);
          } else {
            if ([4, 5].includes(type)) fail("ROLE", "No visibility switch");
            items[entry.index].visible = command === "view show-item";
          }
        }
      }
    }
    if (type === 5) next.state = lists.messages[0] ?? null;
  }
  function apply(value: any) {
    if (JSON.stringify(old.state) !== JSON.stringify(next.state)) {
      c.restoreState(structuredClone(value.state));
      if (type === 6) c.shouldUpdate = true;
    }
    if (JSON.stringify(old.renderer) !== JSON.stringify(next.renderer)) r.restoreState(value.renderer);
    if (type === 5) r.FILTER_INPUT.value = value.filter;
  }
  try {
    if (command === "view show") return info(old);
    if (command === "view options") {
      if (opts.key && opts.binding) fail("USAGE", "Choose --key or --binding");
      if (opts.key && !log.getFieldKeys().includes(opts.key)) fail("NO_KEY", "Unknown field");
      const key = opts.binding ? lookup(opts.binding).key : opts.key;
      const filtered = key
        ? schema.filter((x) =>
            x.sourceTypes.some(
              (k: string) => k === log.getStructuredType(key) || k === raw[log.getType(key)],
            ),
          )
        : schema;
      return {
        tab: id,
        type: types[type],
        roles: [...new Set(filtered.map((x) => x.role))],
        schema: filtered,
        settings: choices,
        fields,
        models,
        variants,
        cameras:
          type === 3
            ? {
                fixed: cameras,
                orbitField: -1,
                orbitRobot: -2,
                driverStationAuto: -3,
                blue: [-4, -5, -6],
                red: [-7, -8, -9],
              }
            : undefined,
        units: type === 1 ? Object.keys(n.Units?.GROUP_BY_UNIT ?? {}) : undefined,
        assetFailures: w.assets.loadFailures,
      };
    }
    if (opts["if-revision"] && opts["if-revision"] !== token) stale();
    if (t.activeXRUUID === id || t.activeSatellites.includes(id))
      fail("PROTECTED", "An external view is active");
    edit();
    if (opts["dry-run"]) return { dryRun: true, revision: token, proposed: info(next) };
    const unchanged = JSON.stringify(old) === JSON.stringify(next);
    if (!unchanged) {
      try {
        apply(next);
        const actual = capture();
        if (type === 3 && actual.renderer && next.renderer) {
          for (const k of ["cameraPosition", "cameraTarget"]) {
            if (actual.renderer[k].every((x: number, i: number) => Math.abs(x - next.renderer[k][i]) < 1e-8))
              next.renderer[k] = actual.renderer[k];
          }
        }
        if (revision(actual) !== revision(next)) throw Error();
      } catch {
        let restored = false;
        try {
          apply(old);
          restored = revision(capture()) === token;
        } catch {}
        return { error: "NOT_APPLIED", message: "View update failed. Previous state restored: " + restored };
      }
    }
    const result = info(next);
    return {
      ...result,
      unchanged,
      binding: added
        ? result.bindings.find((x) => x.axis === added!.axis && itemOf(x) === added!.item)?.id
        : undefined,
    };
  } catch (e: any) {
    if (e.error) return e;
    if (e instanceof SyntaxError) return { error: "USAGE", message: "Invalid JSON value" };
    throw e;
  }
}
