# Verification plan · r1

These checks were planned for macOS arm64, Node.js 22.23.2, and WPILib AdvantageScope 27.0.0-alpha-6. Direct CDP research cannot replace CLI verification. Use independent sessions and temporary output directories. Read original logs in place without modifying them and record missing fixtures in the report.

## Requirements

| ID | Procedure | Expected result |
| --- | --- | --- |
| FR-01 | Run `doctor` with valid, missing-binary, and nonexistent paths. Start twice, open a named session, and stop each. Simulate PID reuse, corrupted records, and replaced ports. | Actionable path diagnostics. The default session is reused and others stay intact. Only loopback listens. Release processes and ports by ownership. Refuse to stop attached instances or stale identities. |
| FR-02 | List and snapshot with Welcome and Hub together. Use protocol fixtures for multiple Hubs, no Hub, unrelated pages, dropped WebSockets, and unknown versions. | Select matching Hubs only. Report ambiguity without an ID. Diagnose unknown versions before writes. |
| FR-03 | Open the same log twice. Switch to the research `_replayed` file and back. Test corruption and paths with spaces, Chinese characters, and quotes. Run `source sim` with a temporary loopback NT4 server and stop it. | Verify source replacement and the new range. Reject stale data. Observe actual live clock and field changes. Identify disconnects and search timeouts. No server writes. |
| FR-04 | Run the spec examples on the December 2 log with 452 original fields. Query Auto/Result at relative 2, 30, and 70 seconds and absolute 2208250. Query intervals 0–90, 0–10, and 30–40 seconds. | Expect `NO_SAMPLE`, `SUCCESS`, `CANCELLED`, and `SUCCESS`, then 2, 0, and 0 changes respectively. Verify both original timestamps within 1 microsecond. Read initially inactive fields. Expanding structures preserves the original count. |
| FR-04 | Test missing fields, null, false, zero, empty arrays, undecoded fields, truncation, oversized values, and a mid-load source change or disconnect. Read an inactive key while attached. | Never return a future sample or confuse empty and missing values. Clean temporary tabs after success and recoverable failure. Preserve selection and UUID order. Report uncertain cleanup. No automatic tabs in attached mode. |
| FR-05 | Seek to 30, play at `--speed 2`, poll `time status`, pause and reread after a delay, set `range 10 40`, then test out-of-bounds times, end playback, negative speed, and offline follow. | Cursor advances at the requested speed and holds after pause. Verify range and live follow. Invalid actions preserve state. |
| FR-06 | Add all four tab types, insert a duplicate name in the middle, then select, rename, and close by ID. Try an old ID and Documentation. | Readback matches the target regardless of position changes. Invalid operations fail explicitly. |
| FR-07 | Use a real app for table columns, left and right graph axes, discrete entries, 2D robot, and 3D Axes with KitBot. Repeat binds, hide, show, and remove. Test component, vision, and game-piece with suitable logs and models. | State and screenshot match source fields. Components and vision entries follow the correct parent. Reject missing models, wrong types, invalid variants, and stale IDs before writes. Use synthetic fixtures for missing assets and record unverified visuals. |
| FR-08 | Save a layout, change the selection and bindings, reload, and compare semantic state. Test 4.1.0, multiple Hubs, bad JSON, existing output, and a directory without write permission. Capture a 3D PNG. | Restore only the target Hub and leave source files unchanged. Compare layouts around failures. Report failed rollback. Verify readable, nonzero images showing the right model. |
| FR-09 | Assert exit codes for success, usage, connection, capability, data, timeout, and file errors. Test concurrent writes, keys with newlines and quotes, page exceptions, and disconnects. | Parse JSON once. No stray stdout, raw connection details on stderr, repeated writes, or execution of input data. |
| FR-10 | Inspect the tarball and run the offline install below. Test `--user` and `--project` under a temporary HOME, reinstalls, name conflicts, and symlinks. | The package supplies the CLI, Skill, help, and references. Exclude logs, upstream source, run records, and private settings. CLI installation has no implicit side effects. Skill installation preserves user content. |

## Planned commands

This historical plan targets ascope 0.1.0. For current installation instructions, see the [README](../../README.md#coding-agents).

Run from the repository root with Node.js 22. Set `ASCOPE_APP` and `ASCOPE_LOG` to the verified isolated installation and local fixture. Ordinary tests leave the GUI closed.

```sh
npm ci
npm run build
npm test
npm run test:desktop
npm pack --dry-run
DEST="$(mktemp -d)"
npm pack --pack-destination "$DEST"
npm install --offline --prefix "$DEST/client" "$DEST/ascope-0.1.0.tgz"
BIN="$DEST/client/node_modules/.bin/ascope"
"$BIN" --version
"$BIN" --help
"$BIN" skill path
"$BIN" skill install --project "$DEST/client"
"$BIN" doctor --app "$ASCOPE_APP" --json
```

Also verify the executable in a temporary global prefix. Validate the manifest with skill-creator's `quick_validate.py`. Run the [example](spec.md) and a connection failure recovery against the installed package. Check every Skill command against the relevant help and distinguish managed and attached instances. Confirm that temporary apps, ports, and test services are closed and the original robot repository is unchanged.

No robot operation, deployment, flashing, or enabling is required. Record Windows/Linux, other AdvantageScope versions, real FRC SIM/REPLAY execution, and public npm installation separately. Desktop fixtures alone cannot establish those results.
