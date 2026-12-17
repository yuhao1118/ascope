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
function revision(value: unknown) {
  const w = window as any;
  const ids = (w.__ascopeLogIds ??= new WeakMap());
  if (!ids.has(w.log)) ids.set(w.log, crypto.randomUUID());
  const json = JSON.stringify([
    ids.get(w.log),
    w.sidebar.getFilenames(),
    w.tabs.activeSatellites,
    w.tabs.activeXRUUID,
    value,
  ]);
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}
type Pending = { done: (result: any) => void; fail: (error: Error) => void };
export class Client {
  private serial = 0;
  private readonly pending = new Map<number, Pending>();
  private constructor(
    private readonly ws: WebSocket,
    readonly left: Remaining,
  ) {
    ws.onmessage = (event) => {
      let response;
      try {
        response = JSON.parse(String(event.data));
      } catch {
        this.close();
        return;
      }
      const entry = this.pending.get(response.id);
      if (!entry) return;
      if (response.error || response.result?.exceptionDetails)
        entry.fail(
          new Failure(
            "CDP",
            "Renderer rejected operation: " +
              (response.error?.message ??
                response.result.exceptionDetails.exception?.description?.split("\n")[0] ??
                "unknown"),
            4,
          ),
        );
      else entry.done(response.result);
    };
    ws.onclose = ws.onerror = () => this.close();
  }
  static async connect(hub: Target, left: Remaining) {
    const duration = left();
    const socket = new WebSocket(hub.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Failure("TIMEOUT", "Socket open timed out", 6));
        socket.close();
      }, duration);
      socket.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      socket.onerror = socket.onclose = () => {
        clearTimeout(timer);
        reject(new Failure("CONNECTION", "Hub unavailable", 3));
      };
    });
    return new Client(socket, left);
  }
  close() {
    for (const item of this.pending.values())
      item.fail(new Failure("DISCONNECTED", "Hub disconnected. Inspect current state before retrying.", 3));
    if (this.ws.readyState === WebSocket.OPEN) this.ws.close();
  }
  private send(method: string, params: object = {}): Promise<any> {
    const duration = this.left();
    if (this.ws.readyState !== WebSocket.OPEN) connection("Socket closed");
    return new Promise((resolve, reject) => {
      const id = ++this.serial;
      const clean = () => {
        clearTimeout(timeout);
        this.pending.delete(id);
      };
      const timeout = setTimeout(() => {
        clean();
        reject(new Failure("TIMEOUT", "No response from Hub. Check state before retrying.", 6));
      }, duration);
      this.pending.set(id, {
        done: (value) => {
          clean();
          resolve(value);
        },
        fail: (err) => {
          clean();
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  // ES module bindings are private to this specific Hub build. Only pass fixed
  // references to built-in operations. No caller-provided expression or member name.
  async native(fn: Function, request: unknown) {
    const names = [
      "historicalSources",
      "liveSource",
      "liveActive",
      "isExporting",
      "WorkerManager",
      "setExporting",
      "getRobotStateRanges",
      "getRobotAddress",
      "getDefaultTabTitle",
      "AKIT_TIMESTAMP_KEYS",
      "setWindowTitle",
      "publisher",
      "Units",
      "getEnabledData",
    ];
    const properties = (objectId: string) =>
      this.send("Runtime.getProperties", { objectId, ownProperties: true });
    const handle = await this.send("Runtime.evaluate", {
      expression: "window.getLoadingFields",
      objectGroup: "ascope",
    });
    try {
      const props = await properties(handle.result.objectId);
      const scopes = props.internalProperties?.find((p: any) => p.name === "[[Scopes]]")?.value;
      const module =
        scopes &&
        (await properties(scopes.objectId)).result.find((p: any) => p.value?.description === "Module")?.value;
      if (!module) throw new Failure("UNSUPPORTED", "Missing native AdvantageScope module", 4);
      const entries = (await properties(module.objectId)).result;
      const refs = names.map((name) => {
        const value = entries.find((p: any) => p.name === name)?.value;
        return value?.objectId ? { objectId: value.objectId } : { value: value?.value };
      });
      return await this.invoke(
        "function(request,...refs){return (" +
          fn.toString() +
          ")(request,{revision:" +
          revision.toString() +
          ",...Object.fromEntries(" +
          JSON.stringify(names) +
          ".map((k,i)=>[k,refs[i]]))})}",
        [{ value: request }, ...refs],
      );
    } finally {
      await this.send("Runtime.releaseObjectGroup", { objectGroup: "ascope" }).catch(() => {});
    }
  }
  async call(fn: Function, ...args: unknown[]) {
    return this.invoke(
      fn.toString(),
      args.map((value) => ({ value })),
    );
  }
  private async invoke(declaration: string, args: unknown[]) {
    const { result } = await this.send("Runtime.evaluate", { expression: "window" });
    if (!result.objectId) connection("No renderer context");
    const reply = await this.send("Runtime.callFunctionOn", {
      objectId: result.objectId,
      functionDeclaration: declaration,
      arguments: args,
      returnByValue: true,
      awaitPromise: true,
    });
    return reply.result.value;
  }
  async activate() {
    await this.send("Page.bringToFront");
  }
  async reload() {
    await this.send("Page.reload");
  }
  async screenshot() {
    const result = await this.send("Page.captureScreenshot", { format: "png" });
    return Buffer.from(result.data, "base64");
  }
}
