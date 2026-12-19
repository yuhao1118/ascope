import type { Client } from "../cdp/client.js";
import type { Target } from "../cdp/discovery.js";
import type { Operation } from "../cdp/renderer.js";
import type { Request } from "../advantagescope/protocol.js";
import { Failure, type Remaining } from "../core/result.js";
import { windowAction, type Context } from "./windows.js";
import { exportData } from "./export.js";
import { startSource } from "./source.js";
import { save } from "./files.js";

// Keep file writes, window management and cross-request coordination in Node. Renderer operations return data.
export function operationFor(command: string): Operation {
  if (["view export", "view read", "view jump"].includes(command)) return "readView";
  switch (command.split(" ")[0]) {
    case "video":
      return "readView";
    case "time":
      return "timeline";
    case "tab":
      return "tabs";
    case "data":
      return "data";
    case "view":
      return "view";
    case "layout":
      return "layout";
    case "window":
    case "sidebar":
    case "prefs":
    case "assets":
    case "app":
      return "workspace";
    case "source":
    case "capabilities":
    case "snapshot":
      return "hub";
    default:
      throw new Failure("UNSUPPORTED", "No renderer for " + command, 4);
  }
}

export async function dispatch(
  client: Client,
  context: Context,
  request: Request,
  target: Target,
  left: Remaining,
) {
  const { command, opts, words } = request;
  if (command.startsWith("source ") && !["source list", "source status"].includes(command))
    return startSource(client, request);
  if (["window close", "window set"].includes(command))
    return windowAction(client, context, request, target, left);
  if (command === "data export") return exportData(client, request);

  if (command === "screenshot") return capture(client, request, context.satellites.includes(target));
  const result = await client.native(operationFor(command), request);
  if (result?.error) return result;
  if (command === "view export") {
    return {
      path: save(words[0], result.text, !!opts.overwrite, ".txt"),
      lines: result.lines,
      filter: result.filter,
    };
  }

  if (command === "window reload" && result.reload) {
    await client.reload();
    return { window: target.id, reloadRequested: true };
  }

  if (command === "layout save")
    return {
      path: save(words[0], JSON.stringify(result.file, null, 2), !!opts.overwrite),
      warnings: result.warnings,
    };
  if (command === "snapshot") return { window: target.id, ...result };
  return result;
}

async function capture(client: Client, request: Request, sat: boolean) {
  const { words, opts } = request;
  const state = sat ? { tab: null, time: null } : await client.call("hub", request);
  if (state.error) return state;
  const png = await client.screenshot();
  if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) throw new Failure("CAPTURE", "Invalid PNG");
  return {
    path: save(words[0], png, !!opts.overwrite),
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    tab: state.tab,
    time: state.time,
  };
}
