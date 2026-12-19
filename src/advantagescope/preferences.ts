import type { Request } from "./protocol.js";

// Expose only public options. Report only the presence of secrets and reject writes to attached instances.
export async function preferences(
  { command, words, opts, modes }: Request,
  wait: (check: () => boolean) => Promise<boolean>,
) {
  const w = window as any,
    p = w.preferences;
  const arg = words[0],
    invalid = (message: string) => ({ error: "USAGE", message });
  const modes3d = ["cinematic", "standard", "low-power"];
  const defs: Record<string, any> = {
    theme: ["system", "light", "dark"],
    robotAddress: "host",
    remotePath: "string",
    liveMode: modes,
    liveSubscribeMode: ["low-bandwidth", "logging"],
    liveDiscard: "seconds",
    rlogPort: "port",
    coordinateSystem: ["automatic", "wall-alliance", "wall-blue", "center-rotated", "center-red"],
    field3dModeAc: modes3d,
    field3dModeBattery: ["", ...modes3d],
    field3dAntialiasing: "boolean",
    systemcoreStaticAddress: ["", "usb", "wifi"],
    timestamps: ["start-zero", "original"],
    publishFilter: "readonly",
  };
  if (command === "prefs list")
    return {
      scope: "instance",
      preferences: Object.fromEntries(Object.keys(defs).map((k) => [k, p[k]])),
      options: defs,
      tbaKeyConfigured: !!p.tbaApiKey,
    };
  if (!Object.hasOwn(defs, arg)) return invalid("Unknown preference. See prefs list");
  const old = p[arg],
    spec = defs[arg];
  if (command === "prefs get") return { name: arg, value: old, options: spec };
  if (opts.port || spec === "readonly")
    return { error: "PROTECTED", message: "Preference is read-only here" };
  let value: any = words[1];
  if (Array.isArray(spec)) {
    if (value === "none" && spec.includes("")) value = "";
    if (!spec.includes(value)) return invalid("Choose a value from prefs list");
  } else if (spec === "boolean") {
    if (!["true", "false"].includes(value)) return invalid("Expected true or false");
    value = value === "true";
  } else if (spec === "port" || spec === "seconds") {
    value = Number(value);
    if (
      !Number.isSafeInteger(value) ||
      (spec === "port" ? value < 1 || value > 65535 : value !== -1 && value < 1)
    )
      return invalid("Invalid range");
  } else if (spec === "host" && !/^[a-z0-9][a-z0-9.-]{0,252}$/i.test(value))
    return invalid("Invalid hostname");
  const result = {
    scope: "all windows of this managed session",
    name: arg,
    old,
    value,
    unchanged: old === value,
  };
  if (opts["dry-run"]) return { ...result, dryRun: true };
  if (old !== value) {
    w.sendMainMessage("update-preferences", { [arg]: value });
    if (!(await wait(() => w.preferences[arg] === value)))
      return { error: "TIMEOUT", message: "Preference not confirmed. Inspect prefs get before retrying" };
  }
  return result;
}
