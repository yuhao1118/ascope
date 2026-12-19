import { Tab } from "../core/catalog.js";
import type { Request } from "./protocol.js";

export function listTabs(names: string[], native: any) {
  const t = (window as any).tabs;
  const selected = t.getSelectedTab();
  return t.tabList.map((tab: any, i: number) => ({
    id: tab.controller.UUID,
    type: names[tab.type] ?? "unsupported",
    title: tab.title,
    position: i,
    displayTitle:
      tab.title ||
      (tab.type === Tab.documentation ? "Documentation" : native.getDefaultTabTitle?.(tab.type)) ||
      names[tab.type],
    selected: i === selected,
  }));
}

// Resolve tabs by UUID. Indices last only for this synchronous operation, so read the new position after a move.
export function tabs({ command, words, opts, types: names }: Request, native: any) {
  const t = (window as any).tabs;
  const [arg, arg2] = words;
  const current = () => listTabs(names, native);
  if (command === "tab list") return current();
  if (command === "tab add") {
    const count = t.tabList.length;
    t.addTab(names.indexOf(arg));
    const i = t.getSelectedTab();
    const reused = count === t.tabList.length;
    if (names[t.tabList[i].type] !== arg) return { error: "NOT_APPLIED", message: "Wrong tab selected" };
    if (opts.title && !reused) t.renameTab(i, opts.title);
    return { ...current()[i], reused };
  }
  if (["tab next", "tab prev"].includes(command)) {
    const i = t.getSelectedTab();
    t.setSelected(i + (command === "tab next" ? 1 : -1));
    return { ...current()[t.getSelectedTab()], unchanged: i === t.getSelectedTab() };
  }

  const index = t.tabList.findIndex((tab: any) => tab.controller.UUID === arg);
  if (index < 0) return { error: "STALE_REF", message: "Refresh tab list" };
  if (command === "tab select") t.setSelected(index);
  else if (
    !index ||
    t.activeXRUUID === arg ||
    t.activeSatellites.includes(arg) ||
    !names[t.tabList[index].type]
  )
    return { error: "PROTECTED", message: "Cannot modify protected tab" };
  else if (command === "tab move") {
    const dest = current().findIndex((x: any) => x.id === (opts.before || opts.after));
    if (dest < 0) return { error: "STALE_REF", message: "Refresh tab list" };
    if (dest === index) return { ...current()[index], unchanged: true };
    const position = dest + Number(!!opts.after) - Number(dest > index);
    if (position === 0) return { error: "PROTECTED", message: "Documentation must stay first" };
    t.shift(index, position - index);
    return current()[position];
  } else if (command === "tab close") {
    t.close(index);
    if (t.isValidUUID(arg)) return { error: "NOT_APPLIED", message: "Tab still open" };
    return { closed: arg };
  } else if (command === "tab rename") t.renameTab(index, opts.reset ? "" : arg2);
  return current()[index];
}
