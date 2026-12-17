import { Failure, expired, type Remaining } from "../core/result.js";

export type Target = {
  id: string;
  title: string;
  url: string;
  type: string;
  webSocketDebuggerUrl: string;
};

export function connection(message: string): never {
  throw new Failure(
    "CONNECTION",
    message,
    3,
    "Run ascope doctor, then app start or provide a local --port.",
    true,
  );
}

export async function query(port: number, path: "list" | "version", left: Remaining) {
  try {
    const response = await fetch("http://127.0.0.1:" + port + "/json/" + path, {
      redirect: "error",
      signal: AbortSignal.timeout(left()),
    });
    if (!response.ok) connection("DevTools unavailable");
    return (await response.json()) as any;
  } catch (e) {
    if (e instanceof Failure) throw e;
    if ((e as Error).name === "TimeoutError") expired();
    connection("No local DevTools endpoint on port " + port);
  }
}

export function hubTargets(list: Target[], port: number, satellite = false) {
  if (!Array.isArray(list)) connection("Invalid discovery response");
  return list.filter((p) => {
    const match =
      typeof p.url === "string" &&
      /^file:\/\/\/(?:[^/?#]+\/)+resources\/app\.asar\/www\/(hub|satellite)\.html$/i.exec(p.url);
    if (p.type !== "page" || !match || match[1].toLowerCase() !== (satellite ? "satellite" : "hub"))
      return false;
    return (
      /^[0-9a-f]+$/i.test(p.id) &&
      p.webSocketDebuggerUrl === "ws://127.0.0.1:" + port + "/devtools/page/" + p.id
    );
  });
}

export function select(hubs: Target[], id?: string) {
  if (!id && hubs.length !== 1)
    throw new Failure(
      "WINDOW",
      hubs.length ? "Multiple Hubs. Specify --window ID" : "No AdvantageScope Hub ready",
      3,
      "Run ascope window list",
    );
  const hub = id ? hubs.find((h) => h.id === id) : hubs[0];
  if (!hub) throw new Failure("WINDOW", "Window not found", 3, "Run ascope window list");
  return hub;
}
