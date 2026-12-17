import { isIPv4 } from "node:net";
import { types, extra, modes } from "./catalog.js";
import { parseArgs } from "node:util";
import { usage, type Options } from "./result.js";

const commands: Record<string, [string, string, string]> = {
  ...extra,
  doctor: ["", "app", "Check installation, session and compatibility"],
  "app start": ["", "app assets layout", "Launch or reuse an isolated instance"],
  "app status": ["", "", "Inspect this session"],
  "app stop": ["", "", "Close only the owned instance"],
  "window list": ["", "all", "List Hub window IDs"],
  snapshot: ["", "", "Summarize source, time, tabs and available actions"],
  "source open": ["file...", "", "Replace source with local logs"],
  "source sim": ["", "mode dry-run", "Switch to a loopback live source"],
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
  "tab add": ["type", "title", "Add a tab. See tab types"],
  "tab select": ["id", "", "Select by UUID"],
  "tab rename": ["id title", "reset", "Rename by UUID or omit title with --reset"],
  "tab close": ["id", "", "Close by UUID"],
  "view show": ["", "tab", "Inspect bindings and their current IDs"],
  "view options": ["", "tab key binding", "List roles, models and field choices"],
  "view field": ["", "!game tab", "Choose a 2D or 3D field"],
  "view bind": ["key", "!as model parent variant tab set", "Bind a typed source. See view options"],
  "view remove": ["binding...", "tab", "Remove a binding"],
  "view hide": ["binding...", "tab", "Hide a source"],
  "view show-item": ["binding...", "tab", "Show a hidden source"],
  "layout save": ["file.json", "overwrite all-windows", "Save native layout"],
  "layout load": [
    "file.json",
    "dry-run all-windows if-revision",
    "Replace the current view from a matching layout",
  ],
  screenshot: ["file.png", "overwrite", "Capture this Hub as PNG"],
  "skill path": ["", "", "Print bundled skill directory"],
  "skill install": ["", "user project", "Copy skill to --user or --project DIR"],
};
for (const [key, def] of Object.entries(commands))
  if (/^view (bind|edit|set|field|remove|hide|show-item|move|clear|apply)$/.test(key))
    def[1] += " if-revision";
const globals = "session port timeout window json help version".split(" ");
const flags = new Set(
  "interactive reset dry-run all-windows filtered relative include-generated clear all confirm user json absolute overwrite help version".split(
    " ",
  ),
);
const numeric = new Set("height width period-ms port timeout at from to speed offset limit".split(" "));
function names(s: string) {
  return s.replaceAll("!", "").split(" ").filter(Boolean);
}
const all = [...globals, ...Object.values(commands).flatMap((c) => names(c[1]))];
const options = Object.fromEntries(
  all.map((name) => [name, { type: flags.has(name) ? ("boolean" as const) : ("string" as const) }]),
);
const examples: Record<string, string> = {
  tab: "TAB_UUID",
  width: "300",
  set: "orientation=1",
  format: "csv-list",
  mode: "lock",
  cycles: "1",
  frames: "1",
  "on|off": "on",
  "all|enabled": "all",
  "show|hide": "show",
  "file...": "match.wpilog",
  "binding...": "BINDING_ID",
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
      .map((o) => {
        const name = o.slice(1);
        return "--" + name + (flags.has(name) ? "" : " " + (examples[name] ?? name));
      }),
  ];
  if (cmd === "tab move" || cmd === "view move") sample.push("--before", "OTHER_ID");
  if (cmd === "view clear") sample.push("--all");
  if (cmd === "view edit") sample.push("--set", "color=#2b66a2");
  if (cmd === "window close" || cmd === "window reload" || cmd === "window set")
    sample.push("--window", "WINDOW_ID");
  if (cmd === "window set") sample[sample.findIndex((x) => x.startsWith("--set "))] = "--set width=1100";
  if (cmd === "data export") sample[1] = "data.csv";
  if (["window reload", "source connect", "source reconnect"].includes(cmd)) sample.push("--dry-run");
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
      args: argv.map((v) => (/^-\d+(?:\.\d+)?$/.test(v) ? " " + v : v)),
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
  const settings: Record<string, string> = Object.create(null),
    prefixes: string[] = [];
  const seen = new Set<string>();
  for (const t of result.tokens)
    if (t.kind === "option") {
      if (t.value !== undefined && !t.inlineValue) opts[t.name] = argv[t.index + 1];
      if (t.name === "set") {
        const value = String(t.value),
          eq = value.indexOf("=");
        const k = value.slice(0, eq);
        if (
          eq < 1 ||
          !/^[A-Za-z][A-Za-z0-9]*$/.test(k) ||
          Object.hasOwn(settings, k) ||
          ["constructor", "prototype"].includes(k)
        )
          usage("Expected unique --set NAME=VALUE");
        settings[k] = value.slice(eq + 1);
      } else if (t.name === "prefix") {
        if (!t.value?.trim()) usage("Expected a prefix");
        prefixes.push(String(opts.prefix));
      } else if (seen.has(t.name)) usage("Duplicate --" + t.name);
      seen.add(t.name);
    }
  // parseArgs treats a signed numeric token as an option. Restore the exact
  // original token after parsing, including keys and titles like "-1".
  const words = result.tokens.filter((t) => t.kind === "positional").map((t) => argv[t.index]);
  const command = Object.hasOwn(commands, words[0]) ? words.shift()! : words.splice(0, 2).join(" ");
  if (opts.window && (command.startsWith("app ") || command === "doctor" || command === "window list"))
    usage("--window applies to Hub commands only");
  if (opts.version) return { command: "version", opts, words, help: "" };
  if (opts.help || !command || (!Object.hasOwn(commands, command) && !command.includes(" ")))
    return { command, opts, words, help: help(command) };
  if (!Object.hasOwn(commands, command)) usage("Unknown command " + command);
  const [args, params] = commands[command];
  const count =
    names(args).length -
    Number(Boolean((command === "tab rename" && opts.reset) || (command === "time preview" && opts.clear)));
  if ((args.endsWith("...") ? words.length < count : words.length !== count) || words.some((w) => !w.trim()))
    usage(help(command));
  if (prefixes.length > 1 && command !== "data export") usage("Duplicate --prefix");
  if (command.endsWith(" move") && !!opts.before === !!opts.after) usage("Choose --before or --after");
  if (command === "view clear" && !!opts.axis === !!opts.all) usage("Choose --axis or --all");
  if (
    command === "source connect" &&
    opts.address &&
    /^[.0-9]+$/.test(String(opts.address)) &&
    !isIPv4(String(opts.address))
  )
    usage("Expected a valid IPv4 address");
  if (command === "layout load" && opts["all-windows"] && opts.window)
    usage("Choose --window or --all-windows");
  if (command === "view options" && opts.key && opts.binding) usage("Choose --key or --binding");
  if (command === "time speed" && !(+words[0] > 0)) usage("Positive speed required");
  if (opts.mode && !modes.includes(String(opts.mode))) usage("Expected " + modes.join(", "));
  if (opts.address && opts.systemcore) usage("Choose --address or --systemcore");
  if (opts.systemcore && !["usb", "wifi"].includes(String(opts.systemcore))) usage("Choose usb or wifi");
  if (
    opts.address &&
    !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(
      String(opts.address),
    )
  )
    usage("Expected host name or IPv4 address");
  if (["window close", "window reload", "window set"].includes(command) && !opts.window)
    usage("Specify --window ID");
  if (command === "window reload" && !!opts.confirm === !!opts["dry-run"])
    usage("Choose --dry-run or --confirm");
  if (command === "view edit" && !opts.as && !opts.set) usage("Choose --as or --set");
  if (
    ["time step", "video step"].includes(command) &&
    (!Number.isInteger(+words[0]) || Math.abs(+words[0]) > 10000)
  )
    usage("Expected integer steps up to 10000");
  if (["video seek", "view jump", "time speed"].includes(command) && !Number.isFinite(+words[0]))
    usage("Expected finite number");
  for (const key of seen) {
    if (!globals.includes(key) && !names(params).includes(key))
      usage("Unexpected --" + key + " for " + command);
    const v = String(opts[key]);
    if (!v.trim() || (numeric.has(key) && !Number.isFinite(Number(v)))) usage("Invalid --" + key);
  }
  for (const key of params.split(" ")) if (key.startsWith("!") && !opts[key.slice(1)]) usage(help(command));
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
  if (command === "skill install" && !!opts.project === !!opts.user) usage("Choose --project DIR or --user");
  if (command === "tab add" && !types.slice(1).includes(words[0])) usage(help(command));
  if (
    command.startsWith("time ") &&
    !["time loop", "time zoom"].includes(command) &&
    (words.some((x) => !Number.isFinite(Number(x))) || Number(opts.speed) <= 0)
  )
    usage("Expected finite seconds and positive speed");
  if (command === "view bind") {
    for (const [option, roles] of Object.entries({
      model: ["robot", "ghost"],
      parent: [
        "component",
        "vision",
        "rotation",
        "module-velocities",
        "mechanism",
        "tag-ids",
        "relative-error",
        "absolute-error",
      ],
      variant: ["game-piece"],
    })) {
      if (opts[option] && !roles.includes(String(opts.as)))
        usage("Unexpected --" + option + " for " + opts.as);
      if (
        option === "parent" &&
        ["component", "vision", "relative-error", "absolute-error", "tag-ids"].includes(String(opts.as)) &&
        !opts.parent
      )
        usage("Missing --" + option);
    }
  }
  return { command, opts, words, settings, prefixes, help: "" };
}
