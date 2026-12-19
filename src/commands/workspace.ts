import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "../cdp/client.js";
import type { Context } from "./windows.js";
import { version, probe, type Request } from "../advantagescope/protocol.js";
import { layout } from "../advantagescope/layout.js";
import { lock } from "../session/app.js";
import { Failure, usage, type Remaining } from "../core/result.js";
import { save, readLayout } from "./files.js";

export function stateFile(profile: string) {
  return path.join(profile, "state-" + version.replaceAll(".", "_") + ".json");
}

type Session = { client: Client; id: string; old: any; revision?: string; after?: string };

// Same-instance restore is limited to existing Hub targets. A new workspace
// can be opened with app start --layout in a fresh managed profile.
export async function allWindows(context: Context, request: Request, left: Remaining) {
  if (!context.profile || request.opts.window)
    usage("--all-windows requires a managed session without --window");
  // Lock windows in a fixed order. Snapshot and validate all of them before the first write.
  const targets = [...context.hubs].sort((a, b) => a.id.localeCompare(b.id));
  if (!targets.length) throw new Failure("WINDOW", "No Hub ready", 3);
  const sessions: Session[] = [];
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
      const snapshot = await client.native("layout", { ...request, command: "layout save" });
      if (snapshot.error) return snapshot;
      session.old = snapshot.file;
      for (const warning of snapshot.warnings) warnings.add(warning);
    }
    if (request.command === "layout save")
      return await saveWorkspace(context.profile, context, request, sessions, warnings);
    return await restoreWorkspace(context, request, sessions, warnings);
  } finally {
    for (const s of sessions) s.client.close();
    for (const unlock of release.reverse()) unlock();
  }
}

async function saveWorkspace(
  profile: string,
  context: Context,
  request: Request,
  sessions: Session[],
  warnings: Set<string>,
) {
  const file = { version, hubs: sessions.map((s) => s.old.hubs[0]), satellites: [] };
  if (context.satellites.length) {
    const expected = file.hubs.flatMap((h) => h.state.tabs.tabs.map((v: any) => v.controllerUUID));
    for (let i = 0; i < 12; i++) {
      const persisted = readLayout(stateFile(profile));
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
    windows: sessions.length,
    warnings: [...warnings],
  };
}

async function restoreWorkspace(
  context: Context,
  request: Request,
  sessions: Session[],
  warnings: Set<string>,
) {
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
    const plan = await s.client.native("layout", { ...request, layout: input, opts: { "dry-run": true } });
    if (plan.error) return plan;
    s.revision = plan.revision;
    preview.push({ target: s.id, ...plan });
  }

  const revision = sessions.map((s) => s.id + "-" + s.revision).join(".");
  if (request.opts["if-revision"] && request.opts["if-revision"] !== revision)
    return { error: "STALE_REF", message: "Workspace changed" };
  if (request.opts["dry-run"]) return { dryRun: true, revision, windows: preview };

  // Roll back successful writes in reverse order. Revision checks protect intervening user edits.
  const done: string[] = [];
  try {
    for (const [i, s] of sessions.entries()) {
      const result = await s.client.native("layout", {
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
        const result = await s.client.native("layout", {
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
}
