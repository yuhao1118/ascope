import { Tab } from "../../core/catalog.js";
import type { Request } from "../protocol.js";
import { createBinder } from "./bindings.js";
import { fail, type Draft } from "./draft.js";
import { setValues } from "./settings.js";

// Validate the recipe first. Each child must reference a parent already defined in the binding list.
function applyRecipe(
  draft: Draft,
  recipe: Request["recipe"],
  types: string[],
  bind: ReturnType<typeof createBinder>["bind"],
) {
  const { type, axes, choices } = draft;
  const refs = new Map<string, any>();
  if (
    recipe?.settings !== undefined &&
    (!recipe.settings || typeof recipe.settings !== "object" || Array.isArray(recipe.settings))
  )
    fail("USAGE", "Expected settings object");
  if (type === Tab.console && recipe?.bindings?.length > 1) fail("ROLE", "Console accepts one message field");
  if (!axes.length && !Object.keys(choices).length) fail("ROLE", "No settings or bindings");
  if (
    recipe?.version !== 1 ||
    recipe.type !== types[type] ||
    !Array.isArray(recipe.bindings ?? []) ||
    Object.keys(recipe).some((k) => !["version", "type", "bindings", "settings"].includes(k))
  )
    fail("USAGE", "Invalid recipe or tab type");
  setValues(draft, recipe.settings ?? {});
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
}

// Edit only the draft. Check reference order and parent relationships before calling native restoreState.
export function edit(draft: Draft, { words, opts, command, types, settings, recipe }: Request) {
  const { lists, lookup, itemOf, fields, axes, before, game, type, next } = draft;
  const { bind, added } = createBinder(draft);
  const arg = words[0];
  if (command === "view set") setValues(draft, settings);
  else if (command === "view field") {
    if (!fields.includes(String(opts.game))) fail("ASSET", "Choose a field from view options");
    if (
      game !== opts.game &&
      before.some(
        (b) =>
          b.role === "game-piece" ||
          (["robot", "ghost"].includes(b.role) &&
            type === Tab.field3d &&
            game.startsWith("FTC:") !== String(opts.game).startsWith("FTC:")),
      )
    )
      fail("ASSET", "Remove field-dependent bindings first");
    next.state[type === Tab.field2d ? "field" : "game"] = opts.game;
  } else if (command === "view apply") {
    applyRecipe(draft, recipe, types, bind);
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
      if (type === Tab.graph && !settings.style) settings.style = b.style;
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
          if ([Tab.table, Tab.console].includes(type)) fail("ROLE", "No visibility switch");
          items[entry.index].visible = command === "view show-item";
        }
      }
    }
  }
  if (type === Tab.console) next.state = lists.messages[0] ?? null;
  return added();
}
