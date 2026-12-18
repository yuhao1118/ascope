# Technical design · r1

This design describes ascope 0.1.0. See the [current installation guide](../../README.md#coding-agents) for the user-level Skill.

## 1. Package and dependency structure

Ship one executable and one version-matched Skill in a single npm package. Use ESM, Node.js >=22.15, strict TypeScript, NodeNext, `tsc`, and `node --test`. Keep TypeScript and matching `@types/node` as development dependencies and commit `package-lock.json`. Node's built-in `parseArgs`, `fetch`, `WebSocket`, `child_process`, and `fs` allow zero runtime npm dependencies. No additional browser, Playwright, Chromium, or Python installation is required. Python is used only for local comparisons.

```text
ascope/
  package.json  package-lock.json  tsconfig.json  .node-version  .gitignore
  README.md
  src/
    cli.ts                   # Shebang, routing, help, and consistent exits
    commands/                # app / source / data / time / tab / view / layout / skill
    session/                 # App discovery, processes, directories, locks, and ownership
    cdp/                     # Hub discovery, transport, timeouts, and screenshots
    advantagescope/          # Capability probes, version adapters, and fixed renderer functions
    core/                    # Time, sampling, view models, results, and errors
  skills/ascope/
    SKILL.md                 # Triggers, preferred workflows, and recovery
    references/              # View recipes and data conventions
  test/                      # node:test, protocol doubles, synthetic fixtures, and desktop smoke tests
  specs/20261216-ascope/
  dist/                      # Generated and ignored
```

Use the same argument definitions for help and validation. Keep core functions pure and independent of Electron. CDP handles transport only. Concentrate `window.*` names, enums, native layout mappings, and version differences in the adapter. Return plain data so commands never hold page objects. Each invocation reconnects to the same Hub. The app owns logs, timeline, and layout, so no persistent daemon is needed.

## 2. Launch, connection, and shutdown (FR-01/02/09)

1. On macOS, resolve `--app` and `ASCOPE_APP` before searching system and user Applications and standard WPILib locations. Accept a bundle or binary. Verify the executable and `app.asar`. Fail immediately on an invalid explicit path. List multiple matches for selection. If only incomplete apps or archives exist, `doctor` should identify the path and explain isolated extraction. Leave installed copies alone. A temporary copy with a verified signature can serve local tests.
2. Keep managed sessions in `~/Library/Application Support/ascope/sessions/<name>/`. Default to `default` and allow only short names with letters, digits, underscores, and hyphens. Give each session an independent profile, `TMPDIR`, and run record. Start a detached process with an argument array and separate output. Fix the address to loopback and allocate a dynamic port. Wait for this launch's `DevToolsActivePort` and verify the port, browser identity, and Hub readiness. Reject arbitrary launch argument forwarding. Before startup, optional `--assets` sets `userAssetsFolder` only for that managed profile. Validate the directory and report the Hub's assets and load failures. Verify the upstream version's initial preference merge logic. Reuse must never silently switch apps or assets.
3. Atomically write the PID, process start identity, executable path, profile, and CDP identity with user-private permissions. Disconnect the socket after each command and keep the app running for reuse. Before stop, recheck the process and endpoint. Ask only the matching managed process to exit normally, then wait for exit and port closure. Never kill a process on stale records, PID reuse, or mismatched identity. Preserve the managed layout for next launch. On startup failure, clean up only processes confirmed to belong to this launch.
4. `--port` and explicit `--session` are mutually exclusive. Attach only via 127.0.0.1. Reject redirects, nonlocal WebSockets, non-Hub targets, and start/stop. Allow explicit app operations while attached but leave preference files alone. Require a file URL for AdvantageScope's `hub.html` plus the expected runtime objects. Select among windows by CDP target ID. Report the welcome screen separately.
5. After connecting, verify `appVersion`, `messagePort`, `log`, `tabs`, `selection`, and required methods. In r1 allow writes only on the verified version. Offer diagnostics, window discovery, and available read-only summaries on other versions, clearly indicating unsupported behavior. Recheck target and source before reading. Serialize mutations, including temporary decoding, by endpoint and Hub. Report `BUSY` for contention. Abort on a manual source change and report it. Never replay writes automatically after disconnection.
6. Use CDP `Runtime.callFunctionOn` with predefined functions that capture no external variables. Pass arguments by value. Use only fixed expressions to obtain page objects. Handle `exceptionDetails`, dropped connections, and timeouts. Never concatenate user strings into code or expose a script entry point. Other local processes could control the app through its local port. Document stopping the app when finished.

## 3. Sources, sampling, and time (FR-03/04/05)

- `open` normalizes an absolute path and checks for a readable regular local file, supported extension, and WPILOG header. Send `open-files` with `merge=false` through the Hub's existing handler. Check log replacement, load completion, filename, fields, and time range. Even reopening the same file must wait for a new object. Distinguish indexing from decoding all data. Leave unknown paths unspecified.
- `sim` requests `start-live(sim)` only in `nt4` or `nt4-akit` live mode. Wait for a source change and fresh live time. Distinguish `searching`, `connected`, `disconnected`, and `unknown`. If searching continues after timeout, suggest `source open` or managed `app stop` and preserve the actual connection state. Exclude tuning, publishing, and preference writes.
- Build the field catalog with `getFieldKeys`, `getFieldCount`, `getType`, `getStructuredType`, and `isGenerated`. Match literal substrings. Report both the original field count and current visible key count. Load a raw parent before discovering its children. Return only type and child guidance for Raw to avoid unbounded byte transfers.
- Reuse decoded samples first. When values are missing, a managed instance may create a temporary native Table with the target column, immediately restore the original tab selection, and poll actual samples and `getLoadingFields`. Use the same technique for low-bandwidth live subscriptions. In `finally`, remove only the temporary tab by UUID. If the user altered it, stop and report that fact. While attached, suggest explicit `tab add table` and `view bind … --as column` instead of automatic tab creation. Avoid permanent overrides of page methods. The whole operation has a deadline. The temporary tab may be briefly visible.
- Report `NO_SAMPLE` before the first known sample only once samples exist. If none arrive and decoding remains unconfirmed, return `DATA_NOT_READY`. For point queries require `timestamp <= T`. For closed intervals remove upstream's adjacent samples on both sides. Page and truncate inside the renderer before transfer. Include `offset`, `limit`, and `truncated` and support `--offset` for intervals. Reject arrays and strings above byte limits explicitly. Mark nonfinite numbers. Results describe changes retained by AdvantageScope and may omit original per-frame events.
- Use seconds throughout. Include `originSec`, `requestedSec`, `sampleSec`, and relative time. Pause before seeking, then set and read back the cursor. Play requires a finite positive speed and a position before the end. Range requires increasing times and reads back the actual interval. Follow requires live time. Refresh ranges after switching between historical and live sources. Use monotonic timeouts and wait for observable conditions.

## 4. Tabs, views, and evidence (FR-06/07/08)

- Resolve `controllerUUID` through `tabs.saveState`. Insert new tabs after the selected one. Verify select, rename, and close by UUID. Restrict supported types and protect Documentation, XR, and pages in unknown states. Without an ID, operate only on the current tab and report its actual ID.
- Apply minimal changes to a copy of `controller.saveState`, call `restoreState`, and read it back. Table holds a key list. Graph holds left and right numeric sources and discrete sources. Numeric entries default to `stepped` and discrete entries to `stripes`. 2D uses `field` and 3D uses `game`. Determine options from the tab and actual assets, including built-in fields. In 3D, place `component` and `vision` immediately after their `robot`. A `gamePiece` is independent and requires an available variant. Reject silent asset substitution.
- Generate binding IDs from tab UUID, binding structure digest, and position. Recheck the digest on every operation. Return `STALE_REF` after structural changes. Validate field types, options, and parents before binding. Compare semantic state afterward. On failure restore old state only if nobody else changed the target. Report the recovery result.
- Export layouts with upstream `version`, `hubs`, and `satellites`. Take single-window bounds from the Hub and state from its sidebar and tabs. Enforce a size limit and validate version, window count, tab types, UUIDs, bindings, and assets before restore. Accept only supported native structures. Reject older versions or unknown content before applying. Save the previous Hub state, verify the restored result, and attempt rollback on failure. Restore the view alone without opening files, moving desktop windows, or changing playback time.
- Use `Page.captureScreenshot`. Wait for visible frames and the target state. Verify PNG and destination. GPU model loading can lag, so inspect the image to verify the model appeared. Create layouts and screenshots exclusively by default. Overwrite only an explicitly specified destination.

## 5. Agent interface, installation, and versioning (FR-09/10)

Use short text by default. In JSON mode, emit exactly one object on stdout and send diagnostics to stderr. Set an adjustable default timeout of 15 seconds. The CLI opens no confirmation prompts. The following JSON illustrates the planned format.

```json
{"schemaVersion":1,"ok":true,"command":"data get","data":{"key":"/RealOutputs/Auto/Result","value":"SUCCESS","sampleSec":2208246.019627}}
```

Errors contain `schemaVersion, ok:false, command, error:{code,message,hint,retryable}`. Exit codes are 0 for success, 2 for arguments, 3 for app or window issues, 4 for version or capability, 5 for data or state, 6 for timeout, 7 for files or permissions, and 1 for unclassified exceptions. Prefer help, snapshots, and explicit next-command hints to whole-page dumps. Treat strings and log contents solely as data.

- Expose `bin.ascope` in `package.json` pointing to `dist/cli.js`. Include `dist`, `skills`, and essential documentation through `files`. Build in `prepack`. Document Node, installation, discovery, sessions, troubleshooting, and removal. The tarball pins the version and includes the matching Skill from the same source used by the repository.
- Run `npm ci && npm run build && npm pack` in the repository. From the delivery directory run `npm install -g ./ascope-0.1.0.tgz`, or install locally with `npm install -D ./ascope-0.1.0.tgz` and use `npm exec -- ascope doctor`. Use temporary prefixes only for verification. Public publishing requires separate authorization and confirmed package ownership. Keep the executable name `ascope`.
- For this initial release, `ascope skill install --project <dir>` copies into `.agents/skills/ascope` in the target project. `--user` copies into `~/.agents/skills/ascope`. Require exactly one. Repeating an identical install is idempotent. Refuse differing files and destination symlinks. Support offline use without `postinstall`. Other clients can use `skill path` or, with source available, run `npx skills add /path/to/ascope --skill ascope -a codex` in the target project.
- Keep the Skill entry point focused on use cases, version checks, discovery, action, readback, ID refresh, errors, and stop conditions. Put examples and complex bindings in references. Use the installed CLI's help for parameters. Recommend reinstalling a matching Skill on version mismatch. Diagnose a missing CLI, unavailable app, or stale port accurately.
