# Research record · r1 · 2026-12-16

## Exercise the app before defining the interface

These temporary trials preceded the spec. The ascope CLI did not yet exist. No Computer Use actions were involved.

The local macOS arm64 environment defaulted to Node.js 20.19.4. `fnm exec --using=22 node -v` returned v22.23.2. The app in `~/wpilib/2027_alpha7/advantagescope/` lacked its executable and resources. Extracting `advantagescope-wpilib-mac-arm64.tar.gz` from the same directory to an isolated temporary directory produced a copy that passed `codesign -v --deep --strict`. The original installation remained untouched.

The launch command used absolute paths in the variables.

```sh
TMPDIR="$TEMP_DIR/scratch/" "$APP/Contents/MacOS/AdvantageScope" \
  --user-data-dir="$TEMP_DIR/profile" --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=0 "$LOG"
```

| Trial and evidence | Design constraint |
| --- | --- |
| `DevToolsActivePort` appeared in the isolated profile. `lsof` showed only 127.0.0.1. Using Node's native WebSocket and `/json/list` revealed Welcome, Hub, and empty targets together. | Check the app URL, Hub capabilities, and version before selecting a page. Handle multiple Hubs explicitly. The first-run welcome page can coexist with a working Hub. |
| `akit_26-12-02_00-49-41.wpilog` initially had 452 keys spanning 2208219.943303 to 2208314.544336 seconds. Selecting two seconds after the start, playing for about 0.4 seconds, and pausing moved the cursor from 2208221.943303 to 2208222.347303 and the mode from 2 to 1. | Use relative seconds for commands, retain original timestamps, and read back both cursor and mode. |
| The inactive `/RealOutputs/Auto/Result` already had a key and String type, but `getRange` and `getLoadingFields` were empty. Adding the key to a Table returned `SUCCESS` at 2208246.019627 and `CANCELLED` at 2208281.974441. Closing the temporary table restored the original UUID order. | Indexing and decoding happen separately. An empty loading set cannot prove values exist. Native controls avoid simulated drags and method replacement. |
| A query at 2208221 seconds returned a future `SUCCESS`. A query at 2208250 returned both `SUCCESS` and `CANCELLED`. RobotPy `fields` and `values` independently confirmed the range, 452 fields, and both records. | Use the last sample at or before a point query and remove samples outside interval boundaries. |
| Activating a historical Pose2d added five derived keys while `getFieldCount` stayed at 452. Binding `/RealOutputs/Localization/FusedPose` through the 3D controller with FRC:Axes and KitBot returned one robot and one pose from `getCommand`. `Page.captureScreenshot` produced a 2200×1300 PNG showing the robot and XYZ = (3,3,0) m. | Report original and expanded counts separately. Combine screenshots with structured readback. Older logs and current code can use different pose keys. |
| In the same Hub, `open-files` switched to `akit_26-12-05_18-28-03_replayed.wpilog`. The log reference changed and 571 keys initially appeared, including RealOutputs and ReplayOutputs. Applying native sidebar and tab state via `restore-state` reproduced the serialized state. | Wait for a new index after replacing a file. The trial verified an in-memory view round trip. File import and export still needed verification. |
| A temporary RobotPy ntcore process served a unique test topic at 127.0.0.1:5810. After `start-live(sim)` the live clock was non-null. A Table read 63, 64, 65, and 66 from `NT:/AdvantageKit/RealOutputs/AscopeProbe`. Switching back to WPILOG cleared live time. | Default NT4 mode used an `NT:` prefix. Discover keys dynamically. The trial did not launch FRC SIM or REPLAY or connect to a robot. The service and temporary app exited and the debug port closed. |

Reproduction commands from the `frc-2027` root follow.

```sh
PY="$HOME/.wpilib/2027_alpha7/observations/bin/python"
LOG=logs/akit_26-12-02_00-49-41.wpilog
"$PY" -I scripts/wpilog_query.py fields "$LOG" --match Auto/Result
"$PY" -I scripts/wpilog_query.py values "$LOG" --field /RealOutputs/Auto/Result
```

## Primary implementations and design decisions

- A shallow clone of [Mechanical-Advantage/AdvantageScope v27.0.0-alpha-6](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3f064a69ae5342fce0b34daffc4d665c9bcc5c47) supplied commit `3f064a69ae5342fce0b34daffc4d665c9bcc5c47`. Upstream paths below refer to that commit. A static comparison with [beta-1](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3920f33e276081f9545869a6bffe69f095390daa) showed localization and Hub message changes. Beta-1 was never run.
- `src/main/electron/{main,ElectronConstants,StateTracker,assetLoader}.ts` defines `createHubWindow`, `STATE_FILENAME`, `AKIT_PATH_INPUT`, `getCurrentApplicationState`, and `getUserAssetsPath`. Startup can accept a file path. The native temporary-file handoff uses polling, shares a temp directory with other instances, and cannot precisely target a Hub. Use an isolated `TMPDIR` and CDP. Configure custom assets only in the managed profile. Keep the native layout envelope.
- `src/hub/hub.ts` defines `handleMainMessage`, `startHistorical`, `startLive`, and `saveState`. Dispatch predefined messages through the installed `messagePort.onmessage` handler. `sendMainMessage` sends in the opposite direction to the main process. Upstream sets the SIM address to loopback. Prefer existing selection and controller interfaces.
- In `src/hub/dataSources/{HistoricalDataSource,nt4/NT4Source}.ts`, `updateFieldRequest`, `periodic`, and `getKeyFromTopic` show how historical decoding and low-bandwidth subscriptions depend on active fields. `getRange` in `src/shared/log/{Log,LogField}.ts` includes adjacent samples and requires filtering for point queries.
- `src/hub/{SelectionImpl,Tabs,SourceList}.ts` provides `pause`, `setSelectedTime`, `addTab`, `close`, `saveState`, and `setState`. `src/hub/controllers/*Controller{,_Config}.ts` defines roles and choices. 2D and 3D use different state structures. Ordering determines which parent owns a child. Isolate version differences in the adapter.
- In local `frc-2027@2691d92cfc09527216a6723f39c1197c198af613`, review `docs/reference/logging.md`, `dashboards/advantagescope/{README.md,auto.json}`, and `scripts/wpilog_query.py`. Retain runtime field discovery, component relationships, and RobotPy checks. Old 4.1.0 layouts use settings such as `line`. The tested version uses `stepped`, `smooth`, and `points` for numeric graphs. The first release deliberately rejects cross-version loads without assuming every older file is unimportable. Robot team control code has no equivalent for this desktop tool, so a three-team algorithm comparison does not apply.
- [Electron switches](https://www.electronjs.org/docs/latest/api/command-line-switches#--remote-debugging-portport) and [Node WebSocket](https://nodejs.org/api/globals.html#class-websocket) support the transport. The trials above establish the dynamic port file, target behavior, and runtime object availability.
- The [vercel-labs/agent-browser README](https://github.com/vercel-labs/agent-browser/blob/d0f06133e8e30f699c6ac7d435e4dd04c899beea/README.md) uses snapshots, references, sessions, and a companion Skill. Adopt short commands, readback, and stale-reference diagnostics. The app holds state, so there is no need for its daemon, DOM references, or browser dependencies.
- The [Agent Skills specification](https://agentskills.io/specification) and [Codex Skills](https://developers.openai.com/codex/skills/) describe `SKILL.md` and progressive disclosure. The [vercel-labs/skills README](https://github.com/vercel-labs/skills/blob/589a5553fa12fdb489a2b551c3a289f4db7ad4c4/README.md) supports local paths and selecting a Skill and agent. Retain standard directories and optional installation paths. The primary offline path uses files from the matching package.
- Use `bin` and `files` in [npm package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/) to control executables and published content. Local `npm view ascope` returned E404 at the time. This did not establish publishing rights.
