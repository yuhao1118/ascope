// Parsing and help share these signatures. ! marks a required option and ... a repeatable positional argument.
type Signature = [arguments: string, options: string, description: string];

export const commands: Record<string, Signature> = {
  capabilities: ["", "tab", "Inspect supported, manual and unavailable actions"],
  doctor: ["", "app", "Check installation, session and compatibility"],
  snapshot: ["", "", "Summarize source, time, tabs and available actions"],
  screenshot: ["file.png", "overwrite", "Capture this Hub as PNG"],

  "app info": ["", "topic", "Application version, docs, license and feedback links"],
  "app start": ["", "app assets layout", "Launch or reuse an isolated instance"],
  "app status": ["", "", "Inspect this session"],
  "app stop": ["", "", "Close only the owned instance"],

  "tab types": ["", "", "List types and singleton rules offline"],
  "tab next": ["", "", "Select the next tab"],
  "tab prev": ["", "", "Select the previous tab"],
  "tab move": ["id", "before after", "Move relative to another tab UUID"],
  "tab list": ["", "", "List tab UUIDs and selection"],
  "tab add": ["type", "title", "Add a tab. See tab types"],
  "tab select": ["id", "", "Select by UUID"],
  "tab rename": ["id title", "reset", "Rename by UUID or omit title with --reset"],
  "tab close": ["id", "", "Close by UUID"],

  "layout inspect": ["file.json", "", "Inspect native workspace offline"],
  "layout save": ["file.json", "overwrite all-windows", "Save native layout"],
  "layout load": [
    "file.json",
    "dry-run all-windows if-revision",
    "Replace the current view from a matching layout",
  ],

  "view read": [
    "",
    "tab at from to absolute offset limit match source",
    "Read a frame with --at or Table and Console rows with --from and --to",
  ],
  "view set": ["", "tab !set if-revision", "Change settings with repeatable --set NAME=VALUE"],
  "view edit": ["binding", "tab set as if-revision", "Change binding options or role"],
  "view move": ["binding", "tab before after if-revision", "Reorder a binding and its children"],
  "view clear": ["", "tab axis all if-revision", "Clear one graph axis or explicitly --all"],
  "view apply": ["file.json", "tab dry-run if-revision", "Validate or merge a view recipe"],
  "view jump": ["seconds", "tab absolute", "Scroll a table or console"],
  "view export": ["file.txt", "tab filtered overwrite", "Export console text"],
  "view show": ["", "tab", "Inspect bindings and their current IDs"],
  "view options": ["", "tab key binding", "List roles, models and field choices"],
  "view field": ["", "!game tab if-revision", "Choose a 2D or 3D field"],
  "view bind": [
    "key",
    "!as model parent variant tab set if-revision",
    "Bind a typed source. See view options",
  ],
  "view remove": ["binding...", "tab if-revision", "Remove a binding"],
  "view hide": ["binding...", "tab if-revision", "Hide a source"],
  "view show-item": ["binding...", "tab if-revision", "Show a hidden source"],

  "video open": [
    "",
    "tab !interactive",
    "Request the native local file picker. Check video status after selection",
  ],
  "video status": ["", "tab", "Inspect local video and sync"],
  "video seek": ["seconds", "tab relative", "Seek to media seconds or offset"],
  "video step": ["frames", "tab", "Step signed frame count"],
  "video play": ["", "tab", "Play video"],
  "video pause": ["", "tab", "Pause video"],
  "video sync": ["mode", "tab", "auto, lock or unlock video sync"],

  "data describe": ["key", "", "Inspect type, metadata and origin"],
  "data sample": [
    "key...",
    "at absolute",
    "Read fields at one time, including the live cursor in follow mode",
  ],
  "data tree": ["", "prefix offset limit", "Browse field tree"],
  "data export": [
    "file",
    "!format sampling period-ms prefix include-generated overwrite",
    "Native csv-table, csv-list, wpilog or mcap export",
  ],
  "data list": ["", "match offset limit", "Discover keys and types"],
  "data get": ["key", "at absolute", "Read the last changed value at or before a time"],
  "data series": [
    "key",
    "!from !to absolute offset limit sampling",
    "Read changes or recorded samples in an inclusive interval",
  ],

  "sidebar show": ["", "", "Inspect sidebar"],
  "sidebar set": ["", "!width", "Set sidebar width in pixels"],
  "sidebar reveal": ["key", "", "Reveal a field"],
  "sidebar expand": ["path", "", "Expand tree node"],
  "sidebar collapse": ["path", "", "Collapse tree node"],

  "time preview": ["seconds", "absolute clear", "Preview time or --clear"],
  "time step": ["cycles", "", "Step by signed cycles"],
  "time idle": ["", "", "Clear selection"],
  "time unlock": ["", "", "Unlock live follow"],
  "time loop": ["on|off", "", "Loop visible range"],
  "time speed": ["speed", "", "Change playback speed"],
  "time pan": ["seconds", "", "Pan visible range"],
  "time zoom": ["all|enabled", "", "Fit range"],
  "time segments": ["", "", "Inspect robot mode intervals"],
  "time status": ["", "", "Inspect cursor and visible time range"],
  "time seek": ["seconds", "absolute", "Pause and move to a time"],
  "time play": ["", "speed", "Play at a positive speed"],
  "time pause": ["", "", "Freeze the cursor"],
  "time range": ["from to", "absolute", "Set visible time range"],
  "time follow": ["", "", "Lock to live time"],

  "source list": ["", "", "List source names and modes"],
  "source add": ["file...", "", "Append historical logs"],
  "source connect": [
    "",
    "address mode systemcore dry-run",
    "Observe robot using explicit or configured address. Preview with --dry-run",
  ],
  "source reconnect": ["", "dry-run", "Retry the last CLI connection in this Hub"],
  "source disconnect": ["", "", "Stop a CLI connection if supported"],
  "source open": ["file...", "", "Replace source with local logs"],
  "source sim": ["", "mode dry-run", "Switch to a loopback live source"],
  "source status": ["", "", "Inspect source and indexing state"],

  "prefs list": ["", "", "List permitted preferences"],
  "prefs get": ["name", "", "Read a preference"],
  "prefs set": ["name value", "dry-run", "Update managed instance preference"],

  "assets status": ["", "", "Inspect resource counts and errors"],
  "assets list": ["", "kind", "List fields, robots and joysticks"],
  "assets show": ["id", "kind", "Inspect asset metadata"],

  "window popout": ["", "!tab", "Open selected tab in satellite window"],
  "window close": ["", "", "Close a managed satellite by --window ID"],
  "window set": ["", "!set", "Set managed window geometry with --window ID"],
  "window controls": ["show|hide", "height", "Set controls visibility"],
  "window sidebar": ["show|hide", "", "Set sidebar visibility"],
  "window reload": ["", "confirm dry-run", "Preview or reload a managed Hub"],
  "window list": ["", "all", "List Hub window IDs"],

  "skill path": ["", "", "Print bundled skill directory"],
  "skill install": ["", "user", "Install the bundled skill for the current user"],
  update: ["", "check enable disable", "Update global npm CLI and managed user skill"],
};

export const globals = "session port timeout window json help version".split(" ");

export const flags = new Set(
  "interactive reset dry-run all-windows filtered relative include-generated clear all confirm user check enable disable json absolute overwrite help version".split(
    " ",
  ),
);

export function names(s: string) {
  return s.replaceAll("!", "").split(" ").filter(Boolean);
}
