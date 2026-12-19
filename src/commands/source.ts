import type { Request } from "../advantagescope/protocol.js";
import type { Client } from "../cdp/client.js";
import { setTimeout as delay } from "node:timers/promises";

// Start and confirm separately because the user can switch connections or replace logs while we poll.
export async function startSource(client: Client, request: Request) {
  const pending = await client.native("changeSource", request);
  if (pending.error || pending.dryRun || pending.state) return pending;
  if (pending.plan) {
    const attached = await client.native("attachLive", pending.plan);
    if (!attached)
      return { error: "SOURCE_CHANGED", message: "Live target did not match. Check source status" };
  }

  const end = performance.now() + request.timeout - 100;
  while (performance.now() < end) {
    const state = await client.native("hub", request);
    if (state.state === "error")
      return { error: "SOURCE_ERROR", message: "Application reported a source error. Inspect source list" };
    if (pending.plan) {
      if (!state.connection?.target) return { error: "SOURCE_CHANGED", message: "Connection changed" };
      if (state.state === "connected" && state.liveSec !== null) return state;
    } else if (state.sources.length === pending.count && state.state === "indexed") {
      const ids = state.sources.map((s: any) => s.id);
      if (
        (pending.merge && pending.old.some((id: string, i: number) => id !== ids[i])) ||
        (!pending.merge && ids.some((id: string) => pending.old.includes(id)))
      )
        return { error: "SOURCE_CHANGED", message: "Unexpected log set" };
      const files = state.sources.slice(pending.merge ? pending.old.length : 0);
      if (files.some((entry: any, i: number) => entry.name !== pending.filenames[i]))
        return { error: "SOURCE_CHANGED", message: "File list changed while loading" };
      if (!(await client.native("finishOpen", ids)))
        return { error: "SOURCE_CHANGED", message: "Source changed before completion" };
      return state;
    }
    await delay(80);
  }
  return {
    error: "TIMEOUT",
    message:
      "Source not ready. Check source status. A live connection may keep searching until source disconnect.",
  };
}
