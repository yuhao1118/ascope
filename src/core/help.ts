import { commands, flags, names } from "./commands.js";
import { usage } from "./result.js";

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

export function help(prefix: string) {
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
  if (cmd === "update") {
    sample.push("--check --json");
    lines.push(
      "",
      "No option: update now. Choose at most one option:",
      "--check     Query npm without installing",
      "--enable    Update now and automatically on doctor (every 6 hours)",
      "--disable   Turn off automatic updates without uninstalling",
    );
  }
  if (cmd === "view read") {
    lines.push(
      "",
      "Use --from and --to together on a Table or Console. Both endpoints count. Filters apply before paging.",
      "Graph reads outside the visible range return ready=false. Use data sample or adjust time range.",
    );
    sample.push("--from 62 --to 62.1 --json");
  }
  if (cmd === "data series") {
    lines.push(
      "",
      "Default --sampling changes returns only value changes. Use --sampling samples for recorded samples or AdvantageKit loop cycles.",
      "In samples mode, valueChangedSec identifies when the held value changed; neither timestamp guarantees hardware acquisition.",
    );
  }
  if (cmd === "data sample") {
    lines.push(
      "",
      "In live follow, omit --at to read the last known values at one live time.",
      "Check sampleSec (last change) and reason for each field. Bind fields to a Table for low-bandwidth updates.",
    );
    sample[1] = "/RealOutputs/Auto/Result /DriverStation/Enabled";
    sample.push("--json");
  }
  if (cmd === "view bind") {
    sample[1] = "/RealOutputs/RobotState/Pose/FusedPose";
    sample.push("--model KitBot");
  }
  return [
    ...lines,
    "",
    prefix === "update"
      ? "Global: --json --timeout MS --version --help"
      : "Global: --json --session NAME | --port N --window ID --timeout MS --version --help",
    "Seconds are relative to source start unless --absolute. Lists default to 50 (max 500).",
    "Example: ascope " + sample.join(" "),
  ].join("\n");
}
