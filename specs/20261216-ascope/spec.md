# ascope · Control AdvantageScope from the command line

2026-12-16 · Full · r1 · **Approved** · The user approved r1 on 2026-12-16 and asked to begin implementation.

New project `frc-workspace/ascope` on branch `feature/ascope`, starting with an empty repository alongside `frc-2027`. No previous spec. Review this document with the [design](plan.md), [research](research.md), [tasks](tasks.md), and [test plan](test-plan.md).

This record describes ascope 0.1.0. For current commands, including user-level Skill installation, see the [README](../../README.md#coding-agents).

## Deliverables

A TypeScript CLI lets people and coding agents operate the real AdvantageScope desktop app. A typical workflow opens a log, locates an event, binds a pose to a 3D field, captures a screenshot, and saves the layout. The second workflow observes live data from a local simulator. Commands cover every key step and produce machine-readable results. The accompanying `ascope` Skill explains how to select actions, verify results, and recover from failure.

The initial verification environment is macOS arm64, Node.js 22.23.2, and AdvantageScope WPILib 27.0.0-alpha-6. Connect to the Hub renderer through Electron's Chrome DevTools Protocol (CDP) without opening the DevTools panel. The [research](research.md) covers the entry points, playback, decoding, 3D, and local NT4 trials. Upstream private objects have no stable API guarantee. Diagnose compatibility first on other versions.

## Reproducible target workflow

These proposed commands assume the working directory is `frc-workspace` and `ASCOPE_APP` points to a complete installation. The paths come from a historical log used during research. Field names depend on the log.

```sh
ascope app start --app "$ASCOPE_APP"
ascope source open ./frc-2027/logs/akit_26-12-02_00-49-41.wpilog
ascope snapshot --json
ascope data list --match FusedPose
ascope data series /RealOutputs/Auto/Result --from 0 --to 90 --json
ascope time seek 30
ascope data get /RealOutputs/Auto/Result --at 30 --json
ascope tab add field3d --title "Auto review"
ascope view field --game FRC:Axes
ascope view bind /RealOutputs/Localization/FusedPose --as robot --model KitBot
ascope view show --json
ascope screenshot ./auto-30s.png
ascope layout save ./auto-review.json
ascope app stop
```

Expect `data get` to return `SUCCESS`. Time 30 means 30 seconds from the start of the log. Include the actual sample time. For live observation, switch with `source sim`, then run `data list --match Auto/Result` to identify keys as the app displays them.

## Commands and acceptance criteria

Prefix each command with `ascope`. Nouns group commands and verbs indicate effects. Angle brackets mark required arguments and square brackets mark optional ones. Each group and subcommand provides contextual `--help` and examples.

| ID | Interface | Observable result |
| --- | --- | --- |
| FR-01 App | `doctor [--app <path>]`, `app start [--app <path>] [--assets <dir>]`, `app status`, `app stop` | Check installation, version, debug connection, and compatibility. Reuse a managed instance on repeated starts. Close only processes launched and verified by this tool. |
| FR-02 Windows | `window list`, `snapshot` | List only Hubs. Report window ID, version, source status, time range, cursor, raw field count, tab summary, current view, and actions. Require `--window <id>` for multiple Hubs. |
| FR-03 Sources | `source open <file.wpilog>`, `source sim`, `source status` | Explicitly replace the current Hub's source. Report success only once a new log is indexed or local NT4 is connected. Distinguish disconnected, loading, and failed states. |
| FR-04 Data | `data list [--match <text>] [--offset N] [--limit N]`, `data get <key> [--at T]`, `data series <key> --from T --to T [--limit N]` | Page through keys, native types, and structured types. Load historical fields on demand. Read scalars, primitive arrays, and decoded children. Return the last sample at or before T or only records within an interval. |
| FR-05 Time | `time status`, `time seek <T>`, `time play [--speed N]`, `time pause`, `time range <from> <to>`, `time follow` | Seek pauses at the requested time. The cursor advances on play and stays fixed on pause. Range changes the visible interval. Follow locks to the latest value only on a live connection. |
| FR-06 Tabs | `tab list`, `tab add <graph\|table\|field2d\|field3d> [--title <name>]`, `tab select <id>`, `tab rename <id> <name>`, `tab close <id>` | Use controller UUIDs. Select a new tab and return its ID. Protect Documentation. Stale IDs never fall back to the selected tab. |
| FR-07 Views | `view show`, `view options`, `view field --game <id>`, `view bind <key> --as <role> [options]`, `view remove <id>`, `view hide <id>`, `view show-item <id>` | Discover roles, assets, and bindings for the tab. Apply table columns, graph traces, 2D/3D positions, and parent-child bindings. Read back writes and report failures accurately. |
| FR-08 Evidence | `layout save <file.json>`, `layout load <file.json>`, `screenshot <file.png>` | Round-trip a same-version, single-Hub native layout, including tabs, sidebar, selection, and bindings. Capture only the specified Hub and return path, pixel dimensions, tab, and time. Require `--overwrite` for existing files. |
| FR-09 Automation | `--json`, `--timeout <ms>`, `--session <name>`, `--port <n>`, `--window <id>`, `--version` | Stable results and exit codes on both success and failure. Agents can choose the next action from state. Default to noninteractive, bounded waits. |
| FR-10 Distribution | `skill path`, `skill install (--project <dir> \| --user)` | Deliver the CLI and standard Skill in one npm package. Install and run a tarball offline in a fresh temporary directory. CLI installation leaves agent configuration unchanged. |

### View and time conventions

- Target the current tab unless given `--tab <id>`. Graph roles are `left`, `right`, and `discrete`. Table supports `column`, 2D supports `robot`, and 3D supports `robot --model <name>`, `component --parent <binding-id>`, `vision --parent <binding-id>`, and `game-piece --variant <name>`. Table columns support addition and removal only. Hide and show require a `visible` property.
- Base `view options` on the current field and available models. Return binding IDs. An identical bind returns the existing entry. Remove children before parents. Query IDs again after structural changes.
- T is a finite number of seconds relative to the start of the log or live buffer. `--absolute` uses the original app timestamp. Read the origin once per call. A point query with no time uses the selected time or the latest value when idle. Return the time base and actual sample time. Report out-of-range requests.
- Lists and intervals default to 50 items and allow up to 500. Return a truncation flag. Preserve exact keys including `NT:` prefixes. Distinguish missing keys, undecoded fields, and times before the first sample. Never substitute zero for unknown values.

## Initial limits and decisions for review

- Launch in isolation by default. Attach with explicit `--port` only to apps started with local CDP enabled. Leave other instances alone. Keep the native welcome prompt for the user.
- Limit sources to one local WPILOG or loopback NT4. Switching logs or stopping the managed app can end live observation. Pausing playback keeps the connection active. Exclude real robot connections, NT writes, tuning, publishing, Driver Station control, and remote file downloads.
- Exclude cross-version layout migration, including existing 4.1.0 files, multi-window layouts, satellites, video, XR, and a full analysis suite. Keep `wpilog_query.py` for independent offline analysis. Exclude arbitrary JavaScript, raw CDP, coordinate clicks, and Computer Use fallback commands.
- Leave AdvantageScope, robot code, logs, and existing settings unchanged. Exclude upstream binaries, models, and logs from the package. No automatic npm publishing, Git pushes, or global user installation.

| Revision | Scope | Documents | User approval |
| --- | --- | --- | --- |
| r1 | Initial version after local trials | spec / plan / research / tasks / test-plan | r1 approved |

Implemented on the same branch. See the [verification record](report.md) for actual results and coverage limits.
