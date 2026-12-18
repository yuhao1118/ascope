import { layout } from "../advantagescope/layout.js";
import type { Request } from "../advantagescope/protocol.js";
import type { parse } from "../core/arguments.js";
import { types, modes, catalog } from "../core/catalog.js";
import { clock, Failure } from "../core/result.js";
import { session, lock } from "../session/app.js";
import { readLayout, readLog } from "./files.js";
import { autoUpdate, checkWriter, registerSkill, update } from "../update/update.js";
import { bundled, manifest } from "../update/state.js";
import { allWindows } from "./workspace.js";
import { check, withTarget } from "./target.js";

type Arguments = ReturnType<typeof parse>;

function makeRequest(args: Arguments): Request {
  const { command, words, opts } = args;
  const request: Request = {
    command,
    words,
    opts,
    timeout: 0,
    types,
    modes,
    settings: args.settings ?? {},
    prefixes: args.prefixes ?? [],
  };
  if (["source open", "source add"].includes(command)) request.words = words.map(readLog);
  if (command === "view apply") request.recipe = readLayout(words[0]);
  if (command === "layout load") request.layout = readLayout(words[0]);

  return request;
}

export async function run(args: Arguments) {
  const { command, opts, help } = args;
  if (help) return help;
  if (command === "tab types") return catalog;
  if (command === "layout inspect")
    return check(layout({ ...makeRequest(args), layout: readLayout(args.words[0]) }));
  if (command === "version") return manifest().version;
  if (command === "skill path") return bundled;
  if (command === "skill install") return registerSkill();
  if (command === "update") return update(opts);

  // Offline commands have already returned. Connection setup and polling share one deadline.
  if (typeof WebSocket === "undefined") throw new Failure("NODE_VERSION", "Use Node >=22.15", 4);
  const left = clock(Number(opts.timeout ?? 15000));
  const upgrade = command === "doctor" ? await autoUpdate(opts, left()) : undefined;
  const unlock = lock(opts.port ? "reader-" + process.pid : "session-" + (opts.session ?? "default"));
  try {
    checkWriter();
    const context = await session(command, opts, left);
    if (upgrade) return { ...context, update: upgrade };
    if (!("hubs" in context) || !context.hubs) return context;
    const request = makeRequest(args);
    request.timeout = Math.max(0, left() - 300);

    if (opts["all-windows"]) return check(await allWindows(context, request, left));
    return await withTarget(context, request, left);
  } finally {
    unlock();
  }
}
