import type { Request } from "../advantagescope/protocol.js";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "../cdp/client.js";
import { type Target } from "../cdp/discovery.js";
import { windows } from "../session/windows.js";
import { Failure, usage, type Remaining } from "../core/result.js";

export type Context = { hubs: Target[]; satellites: Target[]; profile?: string; port: number };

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
    const blocked = await c.native("closeBlocked", null);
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
