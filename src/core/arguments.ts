import { parseArgs } from "node:util";
import { usage, type Options } from "./result.js";

const commands: Record<string, [string, string, string]> = {
  doctor: ["", "app", "Check installation, session and compatibility"],
  "app start": ["", "app assets", "Launch or reuse an isolated instance"],
  "app status": ["", "", "Inspect this session"],
  "app stop": ["", "", "Close only the owned instance"],
  "window list": ["", "", "List Hub window IDs"],
  snapshot: ["", "", "Summarize source, time, tabs and available actions"],
  "source open": ["file.wpilog", "", "Replace source with a local log"],
  "source sim": ["", "", "Switch to loopback NT4"],
  "source status": ["", "", "Inspect source and indexing state"],
  "data list": ["", "match offset limit", "Discover keys and types"],
  "data get": ["key", "at absolute", "Read the last sample at or before a time"],
  "data series": ["key", "!from !to absolute offset limit", "Read changes in an inclusive interval"],
  "time status": ["", "", "Inspect cursor and visible time range"],
  "time seek": ["seconds", "absolute", "Pause and move to a time"],
  "time play": ["", "speed", "Play at a positive speed"],
  "time pause": ["", "", "Freeze the cursor"],
  "time range": ["from to", "absolute", "Set visible time range"],
  "time follow": ["", "", "Lock to live time"],
  "tab list": ["", "", "List tab UUIDs and selection"],
  "tab add": ["type", "title", "Add graph, table, field2d or field3d"],
  "tab select": ["id", "", "Select by UUID"],
  "tab rename": ["id title", "", "Rename by UUID"],
  "tab close": ["id", "", "Close by UUID"],
  "view show": ["", "tab", "Inspect bindings and their current IDs"],
  "view options": ["", "tab", "List roles, models and field choices"],
  "view field": ["", "!game tab", "Choose a 2D or 3D field"],
  "view bind": [
    "key",
    "!as model parent variant tab",
    "Bind left, right, discrete, column, robot, vision, component or game-piece",
  ],
  "view remove": ["binding", "tab", "Remove a binding"],
  "view hide": ["binding", "tab", "Hide a source"],
  "view show-item": ["binding", "tab", "Show a hidden source"],
  "layout save": ["file.json", "overwrite", "Save one Hub layout"],
  "layout load": ["file.json", "", "Replace the current view from a matching layout"],
  screenshot: ["file.png", "overwrite", "Capture this Hub as PNG"],
  "skill path": ["", "", "Print bundled skill directory"],
  "skill install": ["", "user project", "Copy skill to --user or --project DIR"],
};
const globals = "session port timeout window json help version".split(" ");
const flags = new Set("user json absolute overwrite help version".split(" "));
const numeric = new Set("port timeout at from to speed offset limit".split(" "));
function names(s: string) {
  return s.replaceAll("!", "").split(" ").filter(Boolean);
}
const all = [...globals, ...Object.values(commands).flatMap((c) => names(c[1]))];
const options = Object.fromEntries(
  all.map((name) => [name, { type: flags.has(name) ? ("boolean" as const) : ("string" as const) }]),
);
const examples: Record<string, string> = {
  key: "/RealOutputs/Auto/Result",
  type: "field3d",
  seconds: "30",
  from: "0",
  to: "60",
  as: "robot",
  game: "FRC:Axes",
  id: "TAB_UUID",
  binding: "BINDING_ID",
  title: "Review",
};
function help(prefix: string) {
  const lines = ["ascope  ·  AdvantageScope desktop automation", ""];
  const entries = Object.entries(commands).filter(
    ([cmd]) => cmd === prefix || cmd.startsWith(prefix + " ") || !prefix,
  );
  if (!entries.length) usage("Unknown command " + prefix);
  for (const [cmd, [args, opts, summary]] of entries) {
    const usageArgs = names(args).map((a) => "<" + a + ">");
    const usageOpts = opts
      .split(" ")
      .filter(Boolean)
      .map((o) => {
        const key = o.replace("!", "");
        const arg = "--" + key + (flags.has(key) ? "" : " <" + key + ">");
        return o.startsWith("!") ? arg : "[" + arg + "]";
      });
    lines.push(["ascope " + cmd, ...usageArgs, ...usageOpts].join(" ") + "  " + summary);
  }
  const [cmd, [args, opts]] = entries[0];
  const sample = [
    cmd,
    ...names(args).map((a) => examples[a] ?? a),
    ...opts
      .split(" ")
      .filter((o) => o.startsWith("!"))
      .map((o) => "--" + o.slice(1) + " " + examples[o.slice(1)]),
  ];
  if (cmd === "skill install") sample.push("--project .");
  if (cmd === "view bind") {
    sample[1] = "/RealOutputs/RobotState/Pose/FusedPose";
    sample.push("--model KitBot");
  }
  return [
    ...lines,
    "",
    "Global: --json --session NAME | --port N --window ID --timeout MS --version --help",
    "Seconds are relative to source start unless --absolute. Lists default to 50 (max 500).",
    "Example: ascope " + sample.join(" "),
  ].join("\n");
}
export function parse(argv: string[]) {
  let result;
  try {
    result = parseArgs({
      args: argv,
      options,
      allowPositionals: true,
      strict: true,
      tokens: true,
      allowNegative: false,
    });
  } catch (e) {
    usage((e as Error).message);
  }
  const opts: Options = result.values;
  const seen = new Set<string>();
  for (const t of result.tokens)
    if (t.kind === "option") {
      if (seen.has(t.name)) usage("Duplicate --" + t.name);
      seen.add(t.name);
    }
  const words = result.positionals;
  const command = Object.hasOwn(commands, words[0]) ? words.shift()! : words.splice(0, 2).join(" ");
  if (opts.window && (command.startsWith("app ") || command === "doctor" || command === "window list"))
    usage("--window applies to Hub commands only");
  if (opts.version) return { command: "version", opts, words, help: "" };
  if (opts.help || !command || (!Object.hasOwn(commands, command) && !command.includes(" ")))
    return { command, opts, words, help: help(command) };
  if (!Object.hasOwn(commands, command)) usage("Unknown command " + command);
  const [args, params] = commands[command];
  if (words.length !== names(args).length || words.some((w) => !w.trim())) usage(help(command));
  for (const key of seen) {
    if (!globals.includes(key) && !names(params).includes(key))
      usage("Unexpected --" + key + " for " + command);
    const v = String(opts[key]);
    if (!v.trim() || (numeric.has(key) && !Number.isFinite(Number(v)))) usage("Invalid --" + key);
  }
  for (const key of params.split(" "))
    if (key.startsWith("!") && !opts[key.slice(1)]) usage(help(command));
  for (const [key, min, max] of [
    ["port", 1, 65535],
    ["timeout", 1, 3600000],
    ["offset", 0, Number.MAX_SAFE_INTEGER],
    ["limit", 1, 500],
  ] as const) {
    const n = Number(opts[key]);
    if (seen.has(key) && (!Number.isInteger(n) || n < min || n > max)) usage("Invalid --" + key);
  }
  if (opts.session && !/^[a-zA-Z0-9_-]{1,48}$/.test(String(opts.session))) usage("Invalid session name");
  if (opts.port && (opts.session || command === "app start" || command === "app stop"))
    usage("--port cannot manage an application or select a session");
  if (command === "skill install" && !!opts.project === !!opts.user)
    usage("Choose --project DIR or --user");
  if (command === "tab add" && !["field3d", "field2d", "table", "graph"].includes(words[0]))
    usage(help(command));
  if (
    command.startsWith("time ") &&
    (words.some((x) => !Number.isFinite(Number(x))) || Number(opts.speed) <= 0)
  )
    usage("Expected finite seconds and positive speed");
  if (command === "view bind") {
    for (const [option, roles] of Object.entries({
      model: ["robot"],
      parent: ["component", "vision"],
      variant: ["game-piece"],
    })) {
      if (opts[option] && !roles.includes(String(opts.as)))
        usage("Unexpected --" + option + " for " + opts.as);
      if (option !== "model" && roles.includes(String(opts.as)) && !opts[option])
        usage("Missing --" + option);
    }
  }
  return { command, opts, words, help: "" };
}
