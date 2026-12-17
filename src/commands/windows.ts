import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Client, type Target } from "../cdp/client.js";
import { version, probe, type Request } from "../advantagescope/hub.js";
import { layout } from "../advantagescope/layout.js";
import { lock, windows } from "../session/app.js";
import { Failure, usage, type Remaining } from "../core/result.js";
import { save, readLayout } from "./files.js";

type Context = { hubs: Target[]; satellites: Target[]; profile?: string; port: number };
export function stateFile(profile: string) {
  return path.join(profile, "state-" + version.replaceAll(".", "_") + ".json");
}
export async function bounds(settings: Record<string, string>) {
  const size = () => ({
    width: window.outerWidth,
    height: window.outerHeight,
    x: window.screenX,
    y: window.screenY,
  });
  const old = size();
  const desired = { ...old, ...Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, Number(v)])) };
  if (desired.width !== old.width || desired.height !== old.height)
    window.resizeTo(desired.width, desired.height);
  if (desired.x !== old.x || desired.y !== old.y) window.moveTo(desired.x, desired.y);
  for (let i = 0; i < 20; i++) {
    const actual = size();
    if (Object.keys(old).every((k) => Reflect.get(desired, k) === Reflect.get(actual, k)))
      return { ...actual, unchanged: JSON.stringify(old) === JSON.stringify(actual) };
    await new Promise((r) => setTimeout(r, 40));
  }
  return {
    error: "NOT_APPLIED",
    message: "Window manager constrained geometry. Current bounds " + JSON.stringify(size()),
  };
}
export async function windowAction(
  c: Client,
  context: Context,
  request: Request,
  target: Target,
  left: Remaining,
) {
  if (!context.profile) throw new Failure("PROTECTED", "Managed window required");
  const satellite = context.satellites.includes(target);
  if (request.command === "window set") {
    const settings = { ...request.settings };
    const focus = settings.focused;
    delete settings.focused;
    if (focus !== undefined && focus !== "true") usage("Use focused=true to request focus");
    for (const [key, value] of Object.entries(settings)) {
      if (!["width", "height", "x", "y"].includes(key))
        throw new Failure(
          "UNSUPPORTED",
          "Use View menu for zoom or fullscreen. Supported: width, height, x, y, focused",
          4,
        );
      if (
        !value.trim() ||
        !Number.isInteger(+value) ||
        Math.abs(+value) > 65535 ||
        (["width", "height"].includes(key) && +value < 100)
      )
        usage("Invalid window geometry");
    }
    const result = await c.call(bounds, settings);
    if (!result.error && focus) await c.activate();
    return { ...result, window: target.id };
  }
  if (!satellite) {
    if (context.hubs.length < 2) throw new Failure("PROTECTED", "Use app stop to close the last Hub");
    const blocked = await c.native((_: null, n: any) => {
      const w = window as any;
      return (
        (n.liveActive && n.liveSource?.status !== 4) ||
        n.isExporting ||
        w.tabs.activeXRUUID ||
        w.tabs.activeSatellites.length ||
        w.tabs.tabList.some((x: any) => x.type === 7 && x.controller.imgFolder)
      );
    }, null);
    if (blocked) throw new Failure("PROTECTED", "Disconnect and close media or satellites first");
  }
  await c.call(() => {
    window.setTimeout(() => window.close(), 0);
  });
  while (left()) {
    await delay(75);
    const open = await windows(context.port, left);
    if (![...open.hubs, ...open.satellites].some((x) => x.id === target.id)) return { closed: target.id };
  }
}

// Same-instance restore is limited to existing Hub targets. A new workspace
// can be opened with app start --layout in a fresh managed profile.
export async function allWindows(context: Context, request: Request, left: Remaining) {
  if (!context.profile || request.opts.window)
    usage("--all-windows requires a managed session without --window");
  const targets = [...context.hubs].sort((a, b) => a.id.localeCompare(b.id));
  if (!targets.length) throw new Failure("WINDOW", "No Hub ready", 3);
  const sessions: { client: Client; id: string; old: any; revision?: string; after?: string }[] = [];
  const release: (() => void)[] = [];
  const warnings = new Set<string>();
  try {
    for (const target of targets) {
      release.push(lock("hub-" + context.port + "-" + target.id));
      const client = await Client.connect(target, left);
      const session = { client, id: target.id, old: null };
      sessions.push(session);
      const info = await client.call(probe);
      if (!info.ready || info.version !== version) throw new Failure("UNSUPPORTED", "Incompatible Hub", 4);
      const snapshot = await client.native(layout, { ...request, command: "layout save" });
      if (snapshot.error) return snapshot;
      session.old = snapshot.file;
      for (const warning of snapshot.warnings) warnings.add(warning);
    }
    if (request.command === "layout save") {
      const file = { version, hubs: sessions.map((s) => s.old.hubs[0]), satellites: [] };
      if (context.satellites.length) {
        const expected = file.hubs.flatMap((h) => h.state.tabs.tabs.map((v: any) => v.controllerUUID));
        for (let i = 0; i < 12; i++) {
          const persisted = readLayout(stateFile(context.profile));
          if (
            persisted.satellites?.length === context.satellites.length &&
            persisted.satellites.every((v: any) => expected.includes(v.uuid))
          ) {
            file.satellites = persisted.satellites;
            break;
          }
          await delay(100);
        }
        if (!file.satellites.length)
          return { error: "BUSY", message: "Application has not saved satellite associations" };
      }
      const inspected = layout({ ...request, command: "layout inspect", layout: file });
      if ("error" in inspected) return inspected;
      return {
        path: save(request.words[0], JSON.stringify(file, null, 2), !!request.opts.overwrite),
        windows: targets.length,
        warnings: [...warnings],
      };
    }
    const file = request.layout;
    const checked = layout({ ...request, command: "layout inspect" });
    if ("error" in checked) return checked;
    if (file.hubs.length !== sessions.length || file.satellites.length || context.satellites.length)
      return {
        error: "UNSUPPORTED",
        message: "For a different window set, use app start --layout FILE --session NEW",
        hint: "Use a new session name",
      };
    const preview: any[] = [];
    for (const [i, s] of sessions.entries()) {
      const input = { ...file, hubs: [file.hubs[i]] };
      const plan = await s.client.native(layout, { ...request, layout: input, opts: { "dry-run": true } });
      if (plan.error) return plan;
      s.revision = plan.revision;
      preview.push({ target: s.id, ...plan });
    }
    const revision = sessions.map((s) => s.id + "-" + s.revision).join(".");
    if (request.opts["if-revision"] && request.opts["if-revision"] !== revision)
      return { error: "STALE_REF", message: "Workspace changed" };
    if (request.opts["dry-run"]) return { dryRun: true, revision, windows: preview };
    const done: string[] = [];
    try {
      for (const [i, s] of sessions.entries()) {
        const result = await s.client.native(layout, {
          ...request,
          layout: { ...file, hubs: [file.hubs[i]] },
          opts: { "if-revision": s.revision },
        });
        if (result.error) throw Error(result.message);
        done.push(s.id);
        s.after = result.revision;
      }
      return { loaded: true, windows: done, warnings: [...warnings], geometry: "existing windows retained" };
    } catch (e) {
      const restored: string[] = [];
      for (const s of sessions.filter((s) => s.after).reverse()) {
        try {
          const result = await s.client.native(layout, {
            ...request,
            opts: { "if-revision": s.after },
            layout: s.old,
          });
          if (result.loaded) restored.push(s.id);
        } catch {}
      }
      return {
        error: "PARTIAL",
        message: String(e) + " Applied " + done.join(",") + " Restored " + restored.join(","),
        hint: "Check window list --all and snapshot for each Hub before retrying",
      };
    }
  } finally {
    for (const s of sessions) s.client.close();
    for (const unlock of release.reverse()) unlock();
  }
}
