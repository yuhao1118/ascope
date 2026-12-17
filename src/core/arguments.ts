import { parseArgs } from "node:util";
import { usage, type Options } from "./result.js";
import { commands, globals, flags, names } from "./commands.js";
import { help } from "./help.js";
import { validate } from "./validate.js";

const all = [...globals, ...Object.values(commands).flatMap((c) => names(c[1]))];
const options = Object.fromEntries(
  all.map((name) => [name, { type: flags.has(name) ? ("boolean" as const) : ("string" as const) }]),
);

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
    if (
      (e as NodeJS.ErrnoException).code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" &&
      argv.some((arg) => arg === "--project" || arg.startsWith("--project="))
    )
      usage("Project skill installation was removed. Run ascope skill install for the current user.");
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

  validate(command, words, opts, seen, prefixes);
  return { command, opts, words, settings, prefixes, help: "" };
}
