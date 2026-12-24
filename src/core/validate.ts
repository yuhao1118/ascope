import { isIPv4 } from "node:net";
import { types, modes } from "./catalog.js";
import { usage, type Options } from "./result.js";
import { commands, globals, names } from "./commands.js";
import { help } from "./help.js";

const numeric = new Set("height width period-ms port timeout at from to speed offset limit".split(" "));

export function validate(
  command: string,
  words: string[],
  opts: Options,
  seen: Set<string>,
  prefixes: string[],
) {
  const [args, params] = commands[command];
  const count =
    names(args).length -
    Number(Boolean((command === "tab rename" && opts.reset) || (command === "time preview" && opts.clear)));
  if ((args.endsWith("...") ? words.length < count : words.length !== count) || words.some((w) => !w.trim()))
    usage(help(command));

  if (prefixes.length > 1 && command !== "data export") usage("Duplicate --prefix");
  if (command.endsWith(" move") && !!opts.before === !!opts.after) usage("Choose --before or --after");
  if (command === "view read" && (seen.has("from") || seen.has("to"))) {
    if (!seen.has("from") || !seen.has("to") || seen.has("at"))
      usage("Use --from and --to together without --at");
    if (Number(opts.from) > Number(opts.to)) usage("--from must not exceed --to");
    if (opts.match || opts.source) usage("Metadata filters cannot be used with a time range");
  }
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

  if (command === "update") {
    if ([opts.check, opts.enable, opts.disable].filter(Boolean).length > 1)
      usage("Choose only one of --check, --enable or --disable");
    if (opts.port || opts.session || opts.window) usage("Updates do not use a desktop session");
  }
  if (command === "tab add" && !types.slice(1).includes(words[0])) usage(help(command));
  if (
    command.startsWith("time ") &&
    !["time loop", "time zoom"].includes(command) &&
    (words.some((x) => !Number.isFinite(Number(x))) || Number(opts.speed) <= 0)
  )
    usage("Expected finite seconds and positive speed");
  if (command === "data series" && opts.sampling && !["changes", "samples"].includes(String(opts.sampling)))
    usage("Select --sampling changes or samples");
  if (command === "view bind") validateRole(opts);
}

function validateRole(opts: Options) {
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
    if (opts[option] && !roles.includes(String(opts.as))) usage("Unexpected --" + option + " for " + opts.as);
    if (
      option === "parent" &&
      ["component", "vision", "relative-error", "absolute-error", "tag-ids"].includes(String(opts.as)) &&
      !opts.parent
    )
      usage("Missing --" + option);
  }
}
