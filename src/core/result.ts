export class Failure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly exit = 5,
    readonly hint = "",
    readonly retryable = false,
  ) {
    super(message);
  }
}

export function usage(message: string): never {
  throw new Failure("USAGE", message, 2, "Run ascope --help");
}

export function expired(): never {
  throw new Failure(
    "TIMEOUT",
    "Operation timed out",
    6,
    "Check ascope snapshot before retrying. A source may still be loading or searching.",
    true,
  );
}

export function clock(ms: number) {
  const until = performance.now() + ms;
  return () => {
    const left = Math.ceil(until - performance.now());
    if (left <= 0) expired();
    return left;
  };
}

export type Remaining = ReturnType<typeof clock>;

export type Options = Record<string, string | boolean | undefined>;

export function failure(error: unknown) {
  if (error instanceof Failure) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (error && typeof error === "object" && "code" in error && /^E[A-Z]+$/.test(String(error.code)))
    return new Failure("FILE_ERROR", message, 7);
  return new Failure("INTERNAL", message, 1);
}

export function emit(json: boolean, command: string, data: unknown, err?: Failure) {
  if (err) process.exitCode = err.exit;
  if (json) {
    const record = err
      ? {
          ok: false,
          error: { code: err.code, message: err.message, hint: err.hint, retryable: err.retryable },
        }
      : { ok: true, data };
    console.log(JSON.stringify({ schemaVersion: 1, command, ...record }));
  } else if (err) console.error([err.code + "  " + err.message, err.hint].filter(Boolean).join("\n"));
  else if (typeof data === "string") console.log(data);
  else console.log(textResult(command, data));
}

// Human-readable output stays compact. Always quote log values and user-defined titles.
function textResult(command: string, data: any): string {
  if (command === "tab list")
    return data
      .map((t: any) => [t.selected ? "*" : " ", t.id, t.type, JSON.stringify(t.title)].join("  "))
      .join("\n");
  if (command === "data list" || (command === "data series" && data.items)) {
    const rows = data.items.map((row: any) =>
      command === "data list"
        ? [row.structured ?? row.type, JSON.stringify(row.key)].join("  ")
        : ["+" + row.relativeSec.toFixed(6) + "s", row.sampleSec, JSON.stringify(row.value)].join("  "),
    );
    const next = data.truncated ? "  next --offset " + (data.offset + data.items.length) : "";
    return [...rows, data.items.length + " of " + data.total + next].join("\n");
  }

  if (command === "data get" && "value" in data)
    return [
      JSON.stringify(data.key),
      JSON.stringify(data.value),
      "@ " + data.sampleSec + "s (+" + data.relativeSec.toFixed(6) + "s)",
    ].join("  ");
  if (command.startsWith("time ") && data.visible) {
    const at = data.relativeSec === null ? "no selection" : "+" + data.relativeSec.toFixed(6) + "s";
    return [data.mode, at, "origin " + data.originSec + "s", "visible " + data.visible.join("..") + "s"].join(
      "  ",
    );
  }

  if (command === "snapshot" && data.source) {
    return [
      data.window + "  " + data.version,
      JSON.stringify(data.source.title) + "  " + data.source.state + "  " + data.source.fields + " fields",
      textResult("time status", data.time),
      textResult("tab list", data.tabs),
      "View  " + JSON.stringify(data.view),
      "Actions  " + data.actions.join(", "),
    ].join("\n");
  }
  if (data.bindings) {
    const rows = data.bindings.map((b: any) =>
      [
        b.visible ? "*" : "-",
        b.id,
        b.role,
        JSON.stringify(b.key),
        JSON.stringify(b.options),
        b.parent ? "parent " + b.parent : "",
      ]
        .filter(Boolean)
        .join("  "),
    );
    return [
      "Tab  " + data.tab + "  " + JSON.stringify(data.game ?? ""),
      "Settings  " + JSON.stringify(data.settings),
      "Revision  " + data.revision,
      ...rows,
    ].join("\n");
  }
  if (data.path)
    return [
      JSON.stringify(data.path),
      data.width ? data.width + "x" + data.height : "",
      data.unchanged ? "unchanged" : "",
      ...(data.warnings ?? []),
    ]
      .filter(Boolean)
      .join("  ");
  return Object.entries(data)
    .map(([key, value]) => key + "  " + JSON.stringify(value))
    .join("\n");
}
