# ascope 0.1.0 verification record

2026-12-16 · Full r1 approved · Independent repository on `feature/ascope`, initially empty. Implementation and local verification were complete, pending user acceptance. No commit, push, or release had occurred.

## Deliverables

- The [README](../../README.md) covered prerequisites, installation, access to 35 commands, isolation, and troubleshooting. TypeScript source lived in `src` with a compiled entry point at `dist/cli.js`. The standard [ascope Skill](../../skills/ascope/SKILL.md) included two reference files.
- The tested offline package `artifacts/ascope-0.1.0.tgz` contained 16 files totaling 26,106 bytes. It included only the compiled CLI, Skill, README, and manifest. It contained no runtime npm dependencies, app, models, test data, or session state.
- Local evidence in `artifacts` also included `auto-30s.png`, `auto-review.json`, and `field-5.1s.png`. Git ignored packages, screenshots, sample layouts, and build output. Rebuild with `npm ci && npm run build && npm pack`.

## Environment and results

macOS arm64, Node.js 22.23.2, AdvantageScope (WPILib) 27.0.0-alpha-6. Tests explicitly selected Node.js 22 over the system default of 20.19.4. The original WPILib app lacked a binary. The official archive in the same directory was extracted separately into a temporary directory and its signature verified. Existing installations stayed intact. Logs and local models were read-only. See [research](research.md) for versions, source, and entry points.

| Requirement | Actual check | Result |
| --- | --- | --- |
| FR-01/02 | Desktop restart and reuse, attached port, window IDs, and separate `qa` and `aux` sessions stopped independently. Protocol fixtures covered multiple Hubs, unrelated targets, invalid IDs, and identity conflicts. | Repeated startup reused the session. `qa` had 452 original fields and `aux` had none. Stopping `aux` left `qa` running. Attached stop was rejected. Processes and ports closed after tests. |
| FR-03 | `source open` with Chinese characters, quotes, repeated opens, and a switch to `akit_26-12-05_18-28-03_replayed.wpilog`. A loopback NT4 service published a synthetic topic. Ran `source sim`, `time follow`, and `data get`, stopped the service, and retried. | The replay exposed separate RealOutputs and ReplayOutputs pose keys. Loopback returned 7 and 11. After disconnection, state was `disconnected` and reads returned `SOURCE_NOT_READY` without stale values. Reconnection returned `TIMEOUT`. Switching to a log restored operation. |
| FR-04/05 | Desktop queries against `akit_26-12-02_00-49-41.wpilog` covered relative and absolute times, intervals, 2× playback, pause, visible range, and bounds. | No sample at 2 seconds, `SUCCESS` at 30, `CANCELLED` at 70. Both changes at 2208246.019627 and 2208281.974441 seconds matched RobotPy. No temporary tabs remained. Lazy decoding replaced field objects, so the wait loop reread them. Successful log changes cleared the old cursor. |
| FR-06/07 | Duplicate names, mid-list insertion, select, rename, close, table columns, dual numeric axes, discrete graphs, 2D and 3D robots, components, vision, Fuel, hide and show, and parent removal guards. | Readback passed. A known Pose2d validated vision binding. A separate 3D check used historical `sim.wpilog`, `1778-2025-demo`, and local 2026 Field assets. The frame at 5.1 seconds showed the robot, components, and three Fuel objects. The length query returned 3. |
| FR-08 | Save and load a same-version native single-Hub layout. Test wrong version, file conflicts, and PNG dimensions. | Selection and bindings were restored. Older layouts were rejected. Both evidence PNGs measured 2200×1300. |
| FR-09/10 | `npm ci --offline`, `npm run build`, `npm test`, `npm pack --dry-run`, `npm pack --pack-destination artifacts`, and `npm install --offline`. Installed to temporary project and global prefixes. Set `ASCOPE_BIN` to the installed entry point for `npm run test:desktop`. | 11 ordinary tests and one desktop end-to-end suite passed. Project and temporary HOME user Skills matched the package file by file. The skill-creator `quick_validate.py` check passed with temporary Python 3.12 and PyYAML. The user's global install stayed unchanged. |

## Coverage limits

- The real desktop app, existing logs, and an isolated loopback NT4 test service ran. No full robot-project SIM or REPLAY, real robot, or Driver Station was involved. The historical simulation fixture does not represent current-season hardware.
- Multiple-Hub ambiguity and PID conflicts used test doubles or simulated records. Concurrent user and CLI tab edits were not exhaustively tested. GPU and OS permission failures were not forced. Cross-version desktop compatibility, Windows, Linux, public npm distribution, and automatic triggering in a fresh agent session were unverified.
- Support was limited to the r1 app version, tabs, and same-version single-Hub layouts. The adapter used upstream private interfaces. Attached mode changed windows only through explicit actions. Ordinary instances without debugging were inaccessible. The desktop app managed its welcome prompt. Stale locks after forced shutdown require a PID check.
- Only the independent project changed. The original `frc-2027` worktree remained clean. The approved scope stayed unchanged.
