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
export function hubTargets(list: Target[], port: number) {
  if (!Array.isArray(list)) connection("Invalid discovery response");
  return list.filter((p) => {
    if (
      p.type !== "page" ||
      !/^file:\/\/\/.*\/AdvantageScope[^/]*\.app\/Contents\/Resources\/app\.asar\/www\/hub\.html$/i.test(
        p.url,
      )
    )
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
      item.fail(
        new Failure("DISCONNECTED", "Hub disconnected. Inspect current state before retrying.", 3),
      );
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
  async call(fn: Function, ...args: unknown[]) {
    const { result } = await this.send("Runtime.evaluate", { expression: "window" });
    if (!result.objectId) connection("No renderer context");
    const reply = await this.send("Runtime.callFunctionOn", {
      objectId: result.objectId,
      functionDeclaration: fn.toString(),
      arguments: args.map((value) => ({ value })),
      returnByValue: true,
      awaitPromise: true,
    });
    return reply.result.value;
  }
  async screenshot() {
    const result = await this.send("Page.captureScreenshot", { format: "png" });
    return Buffer.from(result.data, "base64");
  }
}
