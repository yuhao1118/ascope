import { Client } from "../cdp/client.js";
import { select, type Target } from "../cdp/discovery.js";
import { probe, version, type Request } from "../advantagescope/protocol.js";
import { Failure, type Remaining } from "../core/result.js";
import { lock } from "../session/app.js";
import { dispatch } from "./dispatch.js";
import type { Context } from "./windows.js";

export function check(result: any) {
  if (!result?.error) return result;
  const code = result.error;
  const errors: Record<string, number> = { USAGE: 2, UNSUPPORTED: 4, TIMEOUT: 6, INVALID_LAYOUT: 7 };
  throw new Failure(
    code,
    result.message,
    errors[code] ?? 5,
    result.hint ?? "",
    code === "BUSY" || code === "DATA_NOT_READY",
  );
}

export async function withTarget(context: Context, request: Request, left: Remaining) {
  const { command, opts } = request;
  const sat =
    ["screenshot", "window close", "window set"].includes(command) && opts.window
      ? context.satellites.find((v) => v.id === opts.window)
      : undefined;
  const target = sat ?? select(context.hubs, opts.window as string);
  const release = lock("hub-" + context.port + "-" + target.id);

  let client: Client | undefined;
  try {
    client = await Client.connect(target, left);
    const info = await inspectTarget(client, context, sat, left);
    if (!info?.ready || info.version !== version) {
      if (command === "snapshot")
        return { window: target.id, ...info, compatible: false, actions: ["doctor", "window list"] };
      throw new Failure(
        "UNSUPPORTED",
        "Expected a ready AdvantageScope " + version + " Hub",
        4,
        "Run ascope doctor",
      );
    }
    return check(await dispatch(client, context, request, target, left));
  } finally {
    client?.close();
    release();
  }
}

// Satellites lack the Hub probe. Verify the version through a Hub in the same managed instance.
async function inspectTarget(client: Client, context: Context, sat: Target | undefined, left: Remaining) {
  if (sat) {
    if (!context.profile) throw new Failure("PROTECTED", "Satellite requires a managed instance");
    const parent = await Client.connect(context.hubs[0], left);
    try {
      if ((await parent.call(probe))?.version !== version)
        throw new Failure("UNSUPPORTED", "Incompatible Hub", 4);
    } finally {
      parent.close();
    }
  }
  return sat ? { ready: true, version } : client.call(probe);
}
