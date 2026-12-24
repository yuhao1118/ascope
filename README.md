# ascope

[![CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml/badge.svg)](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml)

ascope is a command-line tool for controlling the [AdvantageScope](https://github.com/Mechanical-Advantage/AdvantageScope) desktop app from a terminal or coding agent. Compare match logs, inspect driver input and drivetrain response at the same instant, or capture a 3D view of an autonomous routine. You can also watch a simulator or an authorized robot, configure all 12 user-created tab types, and save the layout for your team.

[Quick start](#quick-start) · [Coding agents](#coding-agents) · [Views](#views-and-tabs) · [Data](#working-with-data) · [Sessions](#sessions-and-windows) · [Updates](#updates) · [Contributing](#contributing)

## Quick start

Use **Node.js 22.15 or later** on Windows, Linux, or macOS. For desktop control, install **AdvantageScope 27.0.0-beta-2** from WPILib. The CLI relies on version-specific desktop APIs. With other app versions, you can check discovery and compatibility, but desktop operations are restricted. Supply your own logs and any custom models.

Install [ascope from npm](https://www.npmjs.com/package/ascope) and check that it can find your app. To run a source checkout, see [Contributing](#contributing).

```sh
npm install -g ascope
ascope --version
ascope doctor
```

If `doctor` finds no installation or more than one, [choose the executable](#finding-advantagescope). You can run `ascope --help` and `ascope tab types` without launching the app.

### Open your first log

Replace `./match.wpilog` with the path to a local log. Quote paths that contain spaces.

```sh
ascope app start
ascope source open "./match.wpilog"
ascope snapshot
ascope data list --limit 10
ascope time status
```

`app start` opens or reuses an isolated AdvantageScope instance. Check that the Hub reports `compatible` as `true` in the startup diagnostics. `source open` replaces the current source in that window. The snapshot shows the source, time selection, and tabs. Use the field names and time range from your log in the examples below.

The app stays open between commands. In the rest of this guide, prefix command names such as `view show` with `ascope`. When you're done, run `ascope app stop` to close the managed instance. For command-specific help, try `ascope view --help` or `ascope data series --help`.

### Coding agents

The npm package includes an Agent Skill that teaches coding agents how to inspect logs and configure views. Install it once per user on each machine.

```sh
ascope skill install
```

This is equivalent to `ascope skill install --user`. Both install the complete Skill under `~/.agents/skills/ascope/`. Reload Skills or restart your agent session if your client requires it. `ascope skill path` prints the **bundled** source directory. Installing the CLI does not modify agent settings or enable automatic updates. If installation reports a conflicting Skill, [review the existing copy](#updates) before reinstalling.

For example, try asking your agent for a review of a local match log.

> Open `match.wpilog`, find when autonomous ended, and capture the robot pose at that time.

See the [Skill](skills/ascope/SKILL.md), [data guide](skills/ascope/references/data.md), and [view recipes](skills/ascope/references/views.md) for the steps.

## Finding AdvantageScope

`ascope doctor` checks the explicit `--app` path first, then `ASCOPE_APP`, then common install locations and WPILib year directories. Use your actual path in place of these examples.

| Platform | Start a specific installation | Default session directory |
| --- | --- | --- |
| Windows | `ascope app start --app "C:\Users\Public\wpilib\2027\advantagescope\AdvantageScope (WPILib).exe"` | `%LOCALAPPDATA%\ascope\sessions` |
| Linux | `ascope app start --app ~/wpilib/2027/advantagescope/advantagescope-wpilib` | `$XDG_STATE_HOME/ascope/sessions` or `~/.local/state/ascope/sessions` |
| macOS | `ascope app start --app "/Applications/AdvantageScope (WPILib).app"` | `~/Library/Application Support/ascope/sessions` |

Windows also accepts `AdvantageScope.exe`, Linux accepts `advantagescope`, and macOS accepts the executable inside the app bundle. Extract the entire archive, including `resources/app.asar`. For a Linux AppImage, extract it first and point to the executable inside. Managed sessions check process identity using PowerShell and CIM on Windows, `/proc` on Linux, and `ps` on macOS.

You can leave DevTools closed. AdvantageScope may show its welcome screen alongside the main workspace window, called the **Hub**. ascope targets the Hub by default.

## From an event to a screenshot

With a log open, find a change in the autonomous result and inspect the robot pose at the same time. This example uses a log that spans at least 90 seconds. Substitute your own keys, time, field, and model.

```sh
ascope data list --match Auto/Result
ascope data series /RealOutputs/Auto/Result --from 0 --to 90
ascope time seek 30
ascope data get /RealOutputs/Auto/Result --at 30
ascope data list --match FusedPose
ascope tab add field3d --title "Auto review"
ascope view options
ascope view field --game FRC:Axes
ascope view bind /RealOutputs/Localization/FusedPose --as robot --model KitBot
ascope view show --json
ascope screenshot ./auto-30s.png
ascope layout save ./auto-review.json
```

The PNG captures the current window. The layout saves the view configuration so you can reuse it with another log. File writes fail if the destination exists unless you pass `--overwrite`. For custom models, start the session with `ascope app start --assets ./assets`, where `assets` contains the `Robot_...` directories. The running session keeps that asset path.

## Views and tabs

Use `ascope tab types` offline to list tab types and `ascope capabilities --json` to check the current window. A **binding** connects a log field to a role in a view. For example, a pose can supply the robot position on a 3D field.

| Tab | CLI type | What you can do |
| --- | --- | --- |
| Line Graph | `graph` | Plot two numeric axes and discrete values, set styles, ranges, units, and filters |
| 2D Field / 3D Field | `field2d`, `field3d` | Show robots, trajectories, heatmaps, cameras, and model components |
| Table / Console | `table`, `console` | Read a time interval, page through rows, jump to a time, filter messages, and export text |
| Statistics | `statistics` | Read metrics and histograms or compare values against a reference |
| Video | `video` | Select a local file, seek, step by frame, and sync with log time |
| Joysticks / Swerve | `joysticks`, `swerve` | Inspect six joystick slots or compare module velocities and headings |
| Mechanism / Points | `mechanism`, `points` | Display mechanism trees, structured points, or separate X and Y arrays |
| Metadata | `metadata` | Filter the single Metadata tab by name and source |
| Documentation | `documentation` | Read the documentation location from the fixed tab |

`view options` lists available roles, parent requirements, and choices for the app, assets, and field type. In Beta 2, use `view bind KEY --as discrete --set style=samples` to inspect logging gaps or `style=commandsV3` with a structured Scheduler field. Statistics bindings support `--set sampling=time` (default) or `--set sampling=samples`. Both field views support `view bind POSE --as camera` and vision parented to a camera. Select a rendered 3D tab and inspect `view options` for available custom camera indices. `view show` reports settings and bindings. `view read` returns the view's results. If `ready` is false, check the reason and any missing inputs. Refresh binding IDs after editing a configuration, relationship, or source.

### Read the moments around an event

Suppose autonomous ended at 62.031138 seconds. To check what changed first, put the robot's enabled state, autonomous result and battery voltage in one Table. Use the keys and times from your own log.

```sh
ascope tab add table --title "Auto review"
ascope view bind /DriverStation/Enabled --as column
ascope view bind /RealOutputs/Auto/Result --as column
ascope view bind /Drive/State/BatteryVolts --as column
ascope view read --from 62 --to 62.1 --json
```

The Table returns a row whenever a column changes. Other columns keep their last known value, or `null` before the first sample. The same time options on a Console return messages that match its current filter. Both endpoints are included. Use `--offset` and `--limit` to page through the matches. Add `--tab UUID` to read another tab without scrolling it or moving the cursor.

For one instant, use `data sample /DriverStation/Enabled /RealOutputs/Auto/Result --at 62.031138 --json`. If a Line Graph is zoomed elsewhere, `view read` reports `ready: false` and the visible range. To see the graph's converted or filtered values, select the graph, run `time range 62 62.1`, then `view read --at 62.031138`.

### Compare target and measured wheel velocities

Use `view options --key` to check that each field supports the requested role. The example shows targets in blue and measured velocities in red, then reads the driver input at the same cursor position.

```sh
ascope tab add swerve --title "Drive"
ascope view options --key /Drive/State/ModuleTargets --json
ascope view bind /Drive/State/ModuleTargets --as module-velocities --set "color=#0000ff"
ascope view bind /Drive/State/ModuleVelocities --as module-velocities --set "color=#ff0000"
ascope view bind /Drive/State/RawHeading --as rotation
ascope view set --set maxSpeed=5 --set sizeX=0.65 --set sizeY=0.65
ascope time seek 30
ascope view read --json
ascope tab add joysticks
ascope view set --set "slot0=Generic Joystick"
ascope view read --json
```

For [batch configuration](skills/ascope/references/views.md), preview a recipe with `ascope view apply recipe.json --dry-run --json`. Pass the returned `data.revision` to `--if-revision` when applying it. If someone edits the GUI in the meantime, read the new state before trying again.

Select a Video tab and run `video open --interactive` to request the native file picker. Choose the file and confirm readiness with `video status`. Unlock sync with `video sync unlock` before seeking independently. Use `video seek 5 --relative` to advance five seconds. Pause with `video pause` before stepping back a frame with `video step -1`.

## Working with data

### Time and samples

- Times default to seconds from the start of the source. Use `--absolute` for original timestamps. Opening historical logs resets the cursor to idle.
- `data get` returns the last recorded changed value at or before the requested time; its `sampleSec` is a change time. `data series` returns recorded changes within an inclusive interval by default. Add `--sampling samples` for repeated recorded values or reconstructed AdvantageKit loop timestamps. `valueChangedSec` identifies the last value change. Neither timestamp proves fresh hardware acquisition. Lists default to 50 items, with a maximum of 500 per page. Continue with `--offset`.
- While following live data, `data sample KEY1 KEY2 --json` uses one live time for every field. Check each `sampleSec` against `requestedSec` to find when the last value changed, not when the sensor last refreshed. A field without a value reports a `reason`. Explicit `--at` requests must fall within the stored time range.
- For a raw structure, call `data get` on the parent to start decoding, then look up its generated numeric children. A managed instance may briefly open a Table tab to load data.
- `NO_SAMPLE` means the request precedes the first known sample. `DATA_NOT_READY` means ascope could not confirm that the field was decoded. A field with no samples can take until the timeout to report this.

### Compare and export logs

`source open` replaces the current source. `source add` appends files to an existing historical source. AdvantageScope handles alignment, namespacing, and decoding. Check `source list` for the actual prefixes and loading states before using `/Log0` and `/Log1`.

```sh
ascope source open ./practice.wpilog ./match.wpilog
ascope source list --json
ascope data tree --prefix /Log0
ascope time segments
ascope time zoom enabled
ascope data sample /Log0/DriverStation/Enabled /Log1/DriverStation/Enabled --at 30
ascope data export ./comparison.csv --format csv-table --sampling fixed --period-ms 20 --prefix /Log0/DriverStation --prefix /Log1/DriverStation --timeout 60000
```

The CLI accepts WPILOG, WPILOGXZ, RLOG, HOOT, REVLOG, Road Runner LOG, CSV, and Driver Station logs. Available decoders, converters, and licenses depend on the app.

`data export` uses AdvantageScope's encoder over the full source time range. Choose `csv-table`, `csv-list`, `wpilog`, or `mcap`. All formats support `--sampling changes` (default) and `--sampling samples`. CSV tables also support `--sampling fixed --period-ms 20`. Beta 2 removed the old `akit` mode; `samples` includes both AdvantageKit loop cycles and non-AdvantageKit recorded samples. Add `--include-generated` to include generated fields. Allow extra time and memory for large logs. For filtered Console text, use `view export ./console.txt --filtered`.

### Observe a simulator

Start your simulator separately. `ascope source sim` connects to `127.0.0.1` in the current NT4 or NT4 AdvantageKit mode. Check the keys with `ascope data list`. In low-bandwidth mode, bind fields you want to keep watching to a table. After a timeout the app may keep searching. Use `ascope source disconnect` to stop the CLI connection.

### Observe a robot

Only connect to a robot you have permission to observe. `source connect` uses the app's preferences by default and replaces the active source. First preview the address, protocol, and subscription mode.

```sh
ascope source connect --address robot.local --mode nt4 --dry-run
```

After verifying the target and authorization, substitute the approved hostname and connect.

```sh
ascope source connect --address robot.local --mode nt4
ascope source status --json
ascope data list --match DriverStation
ascope source disconnect
```

With `--mode nt4-systemcore`, choose `--systemcore usb` or `--systemcore wifi` in place of `--address`. The app computes the platform-specific address. Temporary options leave saved preferences unchanged. Preview the last CLI connection with `source reconnect --dry-run` before reconnecting. Check that fields have actual samples after connecting.

The CLI observes data. It cannot start simulation, control Driver Station, publish NetworkTables values, tune the robot, download remote logs, stream network video, or control XR.

## Sessions and windows

ascope uses the local Chrome DevTools Protocol (CDP) to reach the same Hub across calls. The default session is `default`. Pass the same `--session NAME` on every command to isolate a task. Each managed instance keeps preferences, layouts, and temporary files separate from your regular app. Other local processes may be able to reach the debug port while it is open. Stop the managed instance when finished.

- **Attach to an existing app.** Use `--port N` instead of `--session` for a local app already running with debugging enabled. Attached mode cannot start or stop the app, write preference files, or create temporary tables automatically. Explicit source and view commands can still change the window.
- **Target a window.** Use `window list` to find a Hub and pass `--window ID`. `window list --all` also lists satellite windows. Use the UUID from `tab list` for `--tab`. `window popout --tab UUID` opens a satellite for the selected tab. Capture it with `screenshot file.png --window ID`.
- **Adjust the workspace.** Use `window set --window ID --set width=1100` for a managed window. Use native menus to add a Hub at runtime, change application zoom, or toggle full screen. Inspect assets and preferences with `assets status` and `prefs list`. Preview a change with `prefs set theme dark --dry-run`. Preference writes affect all windows in the managed instance.

### Save and restore layouts

- For one Hub, use `layout save review.json`, `layout inspect review.json`, then `layout load review.json --dry-run`. Omit `--dry-run` to replace the view. Layouts exclude source logs, cursor position, loaded media, and Console filters. Pending 3D cameras appear under `queuedCameras`.
- For multiple Hubs and satellites, use `layout save workspace.json --all-windows`. Restore the window count, positions, and satellite links with `app start --session review-new --layout workspace.json`. Choose a session name you have never used.
- To load in place with the same number of Hubs and no satellites, preview the targets in window ID order with `layout load workspace.json --all-windows --dry-run`. Loading in place preserves window positions.
- When upgrading from ascope 0.1.1, existing commands and single-Hub layouts for the same AdvantageScope version still work.

## JSON output and exit codes

Pass `--json` for one JSON object on stdout. Check `ok` before reading `data`. Here is the output of `ascope --version --json` for version 0.3.0.

```json
{"schemaVersion":1,"command":"version","ok":true,"data":"0.3.0"}
```

On failure, inspect `error.code`, `error.message`, `error.hint`, and `error.retryable`. The default timeout is 15,000 ms. Adjust it with `--timeout`. After a timeout or disconnect, inspect the current state before repeating a write. For `BUSY`, wait for the lock owner. After a forced exit, verify the PID in the reported lock file before removing a stale lock.

| Exit code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Unexpected error |
| 2 | Invalid arguments |
| 3 | Connection, process, or window error |
| 4 | Unsupported version or capability |
| 5 | Data, reference, or operation state error |
| 6 | Timeout |
| 7 | File or permission error |

## Updates

Automatic updates are **opt-in** for verified global npm installations. Use the npm executable paired with your Node.js installation. Its global prefix and command entry point must match the installed CLI.

| Command | Effect |
| --- | --- |
| `ascope update --check` | Check npm's `latest` version and compatibility without installing |
| `ascope update` | Try to upgrade now and sync the registered user Skill, preserving the automatic update setting |
| `ascope update --enable` | Enable automatic updates for this installation and try an update immediately |
| `ascope update --disable` | Disable automatic checks and keep the installed version |

When enabled, `ascope doctor` and `ascope doctor --json` check for updates before running diagnostics. Successful checks are cached for six hours. After a failed check, the CLI waits 15 minutes. Other desktop commands never trigger an upgrade. Active managed sessions and desktop operations defer replacement. Diagnostics continue even when an automatic check fails. Inspect `data.update.status` for values such as `updated`, `cached`, `deferred`, or `failed`. Verify the active version with `ascope --version`.

- Set `ASCOPE_AUTO_UPDATE=0` to skip automatic updates temporarily. CI, attached ports, offline mode, and remaining time budgets under three seconds also skip checks. Use `ASCOPE_OFFLINE=1` or `npm_config_offline=true` for offline operation.
- The updater installs only newer stable releases from the public npm registry that support your Node.js version, CLI protocol, and desktop version. Preparation has a time limit. Once replacement begins, the CLI waits for npm to finish, which can exceed the timeout.
- Only unchanged user Skills registered by this installation sync automatically. If `skill` is `modified`, `unmanaged`, or `missing`, compare the copy with `ascope skill path`. Back up customizations before moving an old copy and reinstalling. A failed Skill sync leaves the CLI upgrade in place. Run `ascope update` to retry even if the CLI is current.
- For older releases, run `npm install -g ascope` with the same Node installation first, then install the user Skill and optionally enable updates. The former `--project DIR` option was removed. ascope never scans, edits, or removes project copies. Preserve team customizations and check for duplicate Skills.
- After an interrupted upgrade, check `ascope --version`. If `BUSY` names `replace.lock` or `update.lock`, verify that both the recorded ascope process and its npm installer have exited before removing only that stale lock. Reinstalling leaves locks in place. If the entry point is broken, reinstall a known working version with the same npm prefix.
- To uninstall, you can disable updates first, then run `npm uninstall -g ascope`. Manage the user Skill and session data separately.

### Temporary, pinned, and offline installs

Try `npx ascope@latest doctor --json` for a one-off run. To pin a project version, run `npm install -D --save-exact ascope@latest` and use `npx ascope`. Project dependencies, npx caches, and source checkouts are excluded from automatic upgrades.

For an offline install, download `ascope-package` from a successful [CI run](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml). Extract the artifact and substitute the actual tarball name. Disable automatic updates for that global path to keep the offline version.

```sh
npm install -g --offline ./ascope-0.3.0.tgz
ascope update --disable
ascope --version
ascope doctor --json
```

To run the tarball once in a POSIX shell, use `npx --offline --yes --package="$PWD/ascope-0.3.0.tgz" ascope --version`. For a project-only install, run `npm install -D ./ascope-0.3.0.tgz` and use `./node_modules/.bin/ascope`.

## Contributing

Start with the [contributor guide](https://github.com/yuhao1118/ascope/blob/main/AGENTS.md), [architecture map](https://github.com/yuhao1118/ascope/blob/main/ARCHITECTURE.md), and [development docs](https://github.com/yuhao1118/ascope/blob/main/docs/README.md). In a source checkout, use the Node version in `.node-version`. Run the following commands from the repository root.

```sh
npm ci
npm run build
npm test
node dist/cli.js --help
npm run format:check
npm pack
```

To try your local build, replace `ascope` in the examples with `node dist/cli.js`. Rebuild after source edits.

ascope has no runtime npm dependencies. The build uses esbuild to bundle each renderer operation with its imports. The CLI passes user arguments by value over CDP. Use `npm run format` to format source and tests. CI builds and tests the CLI, installs the tarball offline, and compares the installed Skill with the bundled files. See the [publishing guide](https://github.com/yuhao1118/ascope/blob/main/docs/guidance/publishing.md) for the platform matrix and release steps.

`npm run test:desktop` requires a graphical desktop, `ASCOPE_APP`, and `ASCOPE_LOG`. Its assertions depend on specific keys and timestamps in the 452-field fixture `akit_26-12-02_00-49-41.wpilog`, which the package does not include. Set `ASCOPE_BIN` to test a packaged `dist/cli.js`. The suite uses a temporary home directory and retains screenshots and layouts for inspection.

## License

The ascope CLI and Skill use the [MIT license](https://github.com/yuhao1118/ascope/blob/main/LICENSE). AdvantageScope and any assets you provide retain their own licenses.
