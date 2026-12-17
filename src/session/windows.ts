import { Client } from "../cdp/client.js";
import { query, hubTargets, type Target } from "../cdp/discovery.js";
import type { Remaining } from "../core/result.js";

export async function windows(port: number, left: Remaining) {
  const entries: Target[] = await query(port, "list", left);
  const hubs = hubTargets(entries, port);
  return {
    hubs,
    satellites: hubTargets(entries, port, true),
    welcome: entries.some((e) => e.url?.endsWith("/betaWelcome.html")),
  };
}

export async function listWindows(hubs: Target[], satellites: Target[], left: Remaining) {
  const list = [];
  for (const target of [...hubs, ...satellites]) {
    const c = await Client.connect(target, left);
    try {
      const meta = await c.call(() => {
        const w = window as any;
        return {
          x: w.screenX,
          y: w.screenY,
          width: w.outerWidth,
          height: w.outerHeight,
          linkedTabs: w.tabs?.activeSatellites,
        };
      });
      list.push({
        id: target.id,
        kind: hubs.includes(target) ? "hub" : "satellite",
        title: target.title,
        ...meta,
      });
    } finally {
      c.close();
    }
  }
  return list;
}
