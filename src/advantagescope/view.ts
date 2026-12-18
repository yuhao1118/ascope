import { Tab } from "../core/catalog.js";
import type { Request } from "./protocol.js";
import { createDraft, fail, stale, type Draft } from "./view/draft.js";
import { edit } from "./view/edit.js";
import { viewOptions } from "./view/options.js";

// Restore controls only on change. Allow for rounding when the native renderer normalizes camera vectors.
function commit(draft: Draft, r: any) {
  const { old, next, c, type, revision, capture, token } = draft;

  function apply(value: any) {
    if (JSON.stringify(old.state) !== JSON.stringify(next.state)) {
      c.restoreState(structuredClone(value.state));
      if (type === Tab.statistics) c.shouldUpdate = true;
    }
    if (JSON.stringify(old.renderer) !== JSON.stringify(next.renderer)) r.restoreState(value.renderer);
    if (type === Tab.console) r.FILTER_INPUT.value = value.filter;
  }

  const unchanged = JSON.stringify(old) === JSON.stringify(next);
  if (!unchanged) {
    try {
      apply(next);
      const actual = capture();
      if (type === Tab.field3d && actual.renderer && next.renderer) {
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
  return { unchanged };
}

export function view(request: Request, n: any) {
  const { command, opts, types } = request;
  const t = (window as any).tabs;
  const tab = opts.tab
    ? t.tabList.find((v: any) => v.controller.UUID === opts.tab)
    : t.tabList[t.getSelectedTab()];
  if (!tab) return { error: "STALE_REF", message: "Refresh tab list" };
  if (!types[tab.type]) return { error: "UNSUPPORTED", message: "Unknown tab" };
  const draft = createDraft(tab, types, n);
  const { info, old, next, id, token, itemOf } = draft;
  try {
    if (command === "view show") return info(old);
    if (command === "view options") return viewOptions(draft, opts, types);
    if (opts["if-revision"] && opts["if-revision"] !== token) stale();
    if (t.activeXRUUID === id || t.activeSatellites.includes(id))
      fail("PROTECTED", "An external view is active");
    const added = edit(draft, request);
    if (opts["dry-run"]) return { dryRun: true, revision: token, proposed: info(next) };
    const applied = commit(draft, tab.renderer);
    if ("error" in applied) return applied;
    const { unchanged } = applied;
    const result = info(next);
    return {
      ...result,
      unchanged,
      binding: added
        ? result.bindings.find((x) => x.axis === added.axis && itemOf(x) === added.item)?.id
        : undefined,
    };
  } catch (e: any) {
    if (e.error) return e;
    if (e instanceof SyntaxError) return { error: "USAGE", message: "Invalid JSON value" };
    throw e;
  }
}
